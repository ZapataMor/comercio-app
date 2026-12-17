<?php

use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\User;
use App\Notifications\EstadoPedidoActualizado;
use App\Notifications\PreparacionAtrasada;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

// El comerciante dice al aceptar en cuántos minutos tendrá listo el pedido.
// Si se pasa, el equipo recibe un aviso para confirmar que lo sigue preparando
// y cuántos minutos más necesita; se le cuenta al cliente.

beforeEach(function () {
    foreach (['administrador', 'usuario', 'domiciliario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
    config(['firebase.projects.app.credentials' => 'fake.json']);
    Notification::fake();
});

function atrasoUsuario(): User
{
    $user = User::factory()->create();
    $user->assignRole('usuario');

    return $user;
}

function atrasoPedido(array $datos = []): Pedido
{
    $negocio = atrasoUsuario()->negocio()->create(['nombre' => 'Arepas', 'activo' => true, 'tiempo_preparacion' => 20]);

    return $negocio->pedidos()->create($datos + [
        'user_id' => atrasoUsuario()->id,
        'estado' => 'pendiente',
        'metodo_pago' => 'efectivo',
        'tipo_entrega' => 'domicilio',
        'subtotal' => 10000,
        'costo_domicilio' => 4000,
        'total' => 14000,
        'direccion_entrega' => 'Calle 1 #2-3',
        'telefono_contacto' => '3001234567',
        'minutos_preparacion' => 25,
    ]);
}

function atrasoRuta(Pedido $pedido, string $accion = ''): string
{
    return rtrim("/api/negocios/{$pedido->negocio_id}/pedidos/{$pedido->id}/{$accion}", '/');
}

function atrasoComoDueno(Pedido $pedido): User
{
    $dueno = Negocio::find($pedido->negocio_id)->user;
    Sanctum::actingAs($dueno);

    return $dueno;
}

/** Minutos (con decimales) que le faltan al pedido para la hora prometida. */
function atrasoMinutosParaListo(Pedido $pedido): float
{
    return now()->diffInSeconds($pedido->listoPrometidoAt(), false) / 60;
}

test('al aceptar el comerciante dice en cuántos minutos lo tendrá listo', function () {
    $pedido = atrasoPedido();
    atrasoComoDueno($pedido);

    // Antes de aceptar ve lo que suelen tardar sus productos, como sugerencia.
    expect($this->getJson('/api/negocios/mios/por-aceptar')->assertOk()->json('pedidos.0.minutos_preparacion'))->toBe(25);

    $this->putJson(atrasoRuta($pedido, 'aceptar'), ['minutos_preparacion' => 0])->assertUnprocessable()
        ->assertJsonValidationErrors('minutos_preparacion');
    $this->putJson(atrasoRuta($pedido, 'aceptar'), ['minutos_preparacion' => 241])->assertUnprocessable();

    $this->putJson(atrasoRuta($pedido, 'aceptar'), ['minutos_preparacion' => 15])->assertOk();
    $pedido->refresh();
    expect($pedido->estado)->toBe('aceptado')->and($pedido->minutos_preparacion)->toBe(15);

    $json = $this->getJson(atrasoRuta($pedido))->assertOk()->json();
    expect($json['minutos_preparacion'])->toBe(15)
        ->and($json['preparacion_atrasada'])->toBeFalse()
        ->and($json['listo_prometido_at'])->toBe($pedido->aceptado_at->copy()->addMinutes(15)->toIso8601String());

    // El cliente ve para cuándo estará listo.
    Sanctum::actingAs($pedido->cliente);
    expect($this->getJson("/api/pedidos/{$pedido->id}")->assertOk()->json('listo_prometido_at'))->not->toBeNull();
});

test('una app vieja que no manda los minutos acepta con lo que suelen tardar sus productos', function () {
    $pedido = atrasoPedido();
    atrasoComoDueno($pedido);

    $this->putJson(atrasoRuta($pedido, 'aceptar'))->assertOk();
    expect($pedido->fresh()->minutos_preparacion)->toBe(25);
});

test('si se pasa del tiempo, el equipo recibe un aviso una sola vez', function () {
    $pedido = atrasoPedido(['estado' => 'aceptado', 'aceptado_at' => now(), 'minutos_preparacion' => 15]);
    $dueno = atrasoComoDueno($pedido);

    $this->travel(14)->minutes();
    $this->artisan('pedidos:avisar-atrasos')->assertSuccessful();
    Notification::assertNotSentTo($dueno, PreparacionAtrasada::class);

    $this->travel(61)->seconds();
    $this->artisan('pedidos:avisar-atrasos')->assertSuccessful();
    Notification::assertSentTo($dueno, PreparacionAtrasada::class, function (PreparacionAtrasada $n) use ($dueno) {
        $msg = $n->toFcm($dueno)->toArray();

        return $msg['data']['tipo'] === 'preparacion_atrasada'
            && str_contains($msg['notification']['body'], '15 min');
    });
    expect($this->getJson(atrasoRuta($pedido))->json('preparacion_atrasada'))->toBeTrue();

    // No se repite mientras no responda.
    $this->artisan('pedidos:avisar-atrasos')->assertSuccessful();
    Notification::assertSentToTimes($dueno, PreparacionAtrasada::class, 1);
});

test('pedir más tiempo suma los minutos, le avisa al cliente y el aviso vuelve a correr', function () {
    $pedido = atrasoPedido(['estado' => 'aceptado', 'aceptado_at' => now(), 'minutos_preparacion' => 15]);
    $dueno = atrasoComoDueno($pedido);
    $this->travel(16)->minutes();
    $this->artisan('pedidos:avisar-atrasos')->assertSuccessful();

    $this->putJson(atrasoRuta($pedido, 'mas-tiempo'), ['minutos' => 0])->assertUnprocessable();
    $this->putJson(atrasoRuta($pedido, 'mas-tiempo'), ['minutos' => 61])->assertUnprocessable();
    $this->putJson(atrasoRuta($pedido, 'mas-tiempo'), ['minutos' => 10])->assertOk();

    // Iba tarde: el plazo se corre ese atraso (redondeado al minuto de arriba)
    // más los 10 que pidió, contados desde ahora.
    $pedido->refresh();
    expect(atrasoMinutosParaListo($pedido))->toBeGreaterThanOrEqual(10)->toBeLessThanOrEqual(11)
        ->and($pedido->prorrogas)->toBe(1)
        ->and($pedido->atraso_avisado_at)->toBeNull()
        ->and($pedido->preparacionAtrasada())->toBeFalse();
    Notification::assertSentTo($pedido->cliente, EstadoPedidoActualizado::class, function (EstadoPedidoActualizado $n) {
        return $n->texto !== null && str_contains($n->texto[1], '10 min más');
    });

    Sanctum::actingAs($pedido->cliente);
    expect($this->getJson("/api/pedidos/{$pedido->id}")->json('minutos_extra'))->toBe($pedido->minutos_extra);

    // Pasan los minutos que pidió: el aviso vuelve a salir.
    $this->travel(11)->minutes();
    $this->artisan('pedidos:avisar-atrasos')->assertSuccessful();
    Notification::assertSentToTimes($dueno, PreparacionAtrasada::class, 2);
});

test('si confirma tarde, los minutos que pide cuentan desde ese momento', function () {
    $pedido = atrasoPedido(['estado' => 'aceptado', 'aceptado_at' => now(), 'minutos_preparacion' => 15]);
    atrasoComoDueno($pedido);
    // Se pasó del plazo y confirma 20 minutos después.
    $this->travel(35)->minutes();

    $this->putJson(atrasoRuta($pedido, 'mas-tiempo'), ['minutos' => 10])->assertOk();

    $pedido->refresh();
    expect(atrasoMinutosParaListo($pedido))->toBeGreaterThanOrEqual(10)->toBeLessThanOrEqual(11)
        ->and($pedido->preparacionAtrasada())->toBeFalse();
    // Antes de los 10 minutos no vuelve a avisar.
    $this->travel(9)->minutes();
    expect($pedido->fresh()->preparacionAtrasada())->toBeFalse();
});

test('si pide más tiempo antes de que se cumpla, se suma a lo que había dicho', function () {
    $pedido = atrasoPedido(['estado' => 'aceptado', 'aceptado_at' => now(), 'minutos_preparacion' => 15]);
    atrasoComoDueno($pedido);
    $this->travel(5)->minutes();

    $this->putJson(atrasoRuta($pedido, 'mas-tiempo'), ['minutos' => 10])->assertOk();

    $pedido->refresh();
    expect($pedido->minutos_extra)->toBe(10)
        ->and($pedido->listoPrometidoAt()->equalTo($pedido->aceptado_at->copy()->addMinutes(25)))->toBeTrue();
});

test('por transferencia el tiempo corre desde que confirma el pago', function () {
    $pedido = atrasoPedido([
        'estado' => 'aceptado', 'aceptado_at' => now(), 'minutos_preparacion' => 15,
        'metodo_pago' => 'transferencia', 'pago_estado' => 'por_pagar',
    ]);
    $dueno = atrasoComoDueno($pedido);

    $this->travel(30)->minutes();
    $this->artisan('pedidos:avisar-atrasos')->assertSuccessful();
    Notification::assertNotSentTo($dueno, PreparacionAtrasada::class);
    $this->putJson(atrasoRuta($pedido, 'mas-tiempo'), ['minutos' => 5])->assertConflict();

    $pedido->update(['pago_estado' => 'confirmado', 'pago_confirmado_at' => now()]);
    $this->travel(16)->minutes();
    $this->artisan('pedidos:avisar-atrasos')->assertSuccessful();
    Notification::assertSentTo($dueno, PreparacionAtrasada::class);
});

test('un pedido ya listo no recibe el aviso ni pide más tiempo', function () {
    $pedido = atrasoPedido(['estado' => 'listo', 'aceptado_at' => now(), 'listo_at' => now(), 'minutos_preparacion' => 5]);
    $dueno = atrasoComoDueno($pedido);

    $this->travel(20)->minutes();
    $this->artisan('pedidos:avisar-atrasos')->assertSuccessful();
    Notification::assertNotSentTo($dueno, PreparacionAtrasada::class);
    $this->putJson(atrasoRuta($pedido, 'mas-tiempo'), ['minutos' => 5])->assertConflict();
});
