<?php

use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\User;
use App\Notifications\EstadoPedidoActualizado;
use App\Notifications\PedidoDisponibleParaDomiciliario;
use App\Notifications\PedidoYaNoDisponible;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

// La oferta de un domicilio listo dura 10 minutos: si nadie lo toma, se retira
// de los teléfonos de los domiciliarios y el negocio decide si vuelve a avisar
// o le cuenta al cliente que no hay domiciliario.

beforeEach(function () {
    foreach (['administrador', 'usuario', 'domiciliario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
    config(['firebase.projects.app.credentials' => 'fake.json']);
    Notification::fake();
});

function ofertaUsuario(string $rol = 'usuario', array $datos = []): User
{
    $user = User::factory()->create($datos);
    $user->assignRole($rol);

    return $user;
}

/** Negocio con un pedido aceptado a domicilio, listo para marcarlo listo. */
function ofertaPedidoAceptado(): Pedido
{
    $negocio = ofertaUsuario()->negocio()->create(['nombre' => 'Tienda', 'activo' => true, 'tiempo_preparacion' => 20]);

    return $negocio->pedidos()->create([
        'user_id' => ofertaUsuario()->id,
        'estado' => 'aceptado',
        'aceptado_at' => now(),
        'metodo_pago' => 'efectivo',
        'tipo_entrega' => 'domicilio',
        'subtotal' => 10000,
        'costo_domicilio' => 4000,
        'total' => 14000,
        'direccion_entrega' => 'Calle 1 #2-3',
        'telefono_contacto' => '3001234567',
        'minutos_preparacion' => 20,
    ]);
}

function ofertaRuta(Pedido $pedido, string $accion): string
{
    return rtrim("/api/negocios/{$pedido->negocio_id}/pedidos/{$pedido->id}/{$accion}", '/');
}

function ofertaMarcarListo(Pedido $pedido): void
{
    Sanctum::actingAs(Negocio::find($pedido->negocio_id)->user);
    test()->putJson(ofertaRuta($pedido, 'listo'))->assertOk();
}

test('si nadie toma el domicilio en 10 minutos se retira y se le avisa al negocio', function () {
    $domi = ofertaUsuario('domiciliario', ['en_turno' => true]);
    $pedido = ofertaPedidoAceptado();
    ofertaMarcarListo($pedido);
    Notification::assertSentTo($domi, PedidoDisponibleParaDomiciliario::class);
    expect($pedido->fresh()->ofrecido_at)->not->toBeNull();

    // A los 9 minutos sigue ofrecido y el negocio ve cuánto le queda.
    $this->travel(9)->minutes();
    $this->artisan('pedidos:vencer-ofertas')->assertSuccessful();
    expect($pedido->fresh()->oferta_vencida_at)->toBeNull();
    $segundos = $this->getJson(ofertaRuta($pedido, ''))->assertOk()->json('segundos_oferta');
    expect($segundos)->toBeGreaterThan(0)->toBeLessThanOrEqual(60);

    $this->travel(61)->seconds();
    $this->artisan('pedidos:vencer-ofertas')->assertSuccessful();

    $pedido->refresh();
    expect($pedido->oferta_vencida_at)->not->toBeNull()->and($pedido->estado)->toBe('listo');
    Notification::assertSentTo($domi, PedidoYaNoDisponible::class);
    Notification::assertSentTo($pedido->negocio->user, EstadoPedidoActualizado::class,
        fn (EstadoPedidoActualizado $n) => str_starts_with($n->texto[0] ?? '', 'Nadie tomó el pedido'));
    $this->getJson(ofertaRuta($pedido, ''))->assertJsonPath('oferta_vencida', true)
        ->assertJsonPath('segundos_oferta', null);

    // Ya no aparece ni se puede tomar.
    Sanctum::actingAs($domi);
    $this->getJson('/api/domiciliario/disponibles')->assertJsonCount(0, 'pedidos');
    $this->putJson("/api/domiciliario/pedidos/{$pedido->id}/tomar", ['minutos_recogida' => 5])->assertStatus(409);

    // Correr el comando otra vez no vuelve a avisar.
    $this->artisan('pedidos:vencer-ofertas')->expectsOutputToContain('vencidas: 0');
});

test('un domicilio que alguien tomó a tiempo no vence', function () {
    $domi = ofertaUsuario('domiciliario', ['en_turno' => true]);
    $pedido = ofertaPedidoAceptado();
    ofertaMarcarListo($pedido);

    Sanctum::actingAs($domi);
    $this->putJson("/api/domiciliario/pedidos/{$pedido->id}/tomar", ['minutos_recogida' => 5])->assertOk();
    $this->travel(11)->minutes();
    $this->artisan('pedidos:vencer-ofertas')->assertSuccessful();

    expect($pedido->fresh())->oferta_vencida_at->toBeNull()->estado->toBe('tomado');
});

test('aunque no haya domiciliarios en turno, a los 10 minutos se le avisa al negocio', function () {
    $pedido = ofertaPedidoAceptado();
    ofertaMarcarListo($pedido);

    $this->travel(10)->minutes();
    $this->artisan('pedidos:vencer-ofertas')->assertSuccessful();

    expect($pedido->fresh()->oferta_vencida_at)->not->toBeNull();
    Notification::assertSentTo($pedido->negocio->user, EstadoPedidoActualizado::class);
});

test('el negocio puede volver a avisar a los domiciliarios y la oferta corre de nuevo', function () {
    $domi = ofertaUsuario('domiciliario', ['en_turno' => true]);
    $pedido = ofertaPedidoAceptado();
    $dueno = $pedido->negocio->user;

    // Antes de vencer no se puede volver a ofrecer.
    ofertaMarcarListo($pedido);
    $this->putJson(ofertaRuta($pedido, 'volver-a-ofrecer'))->assertStatus(409);

    $this->travel(10)->minutes();
    $this->artisan('pedidos:vencer-ofertas');
    Notification::fake();

    Sanctum::actingAs($dueno);
    $this->putJson(ofertaRuta($pedido, 'volver-a-ofrecer'))->assertOk()->assertJsonPath('domiciliarios_en_turno', 1);
    Notification::assertSentTo($domi, PedidoDisponibleParaDomiciliario::class);
    expect($pedido->fresh()->oferta_vencida_at)->toBeNull();

    Sanctum::actingAs($domi);
    $this->getJson('/api/domiciliario/disponibles')->assertJsonPath('pedidos.0.id', $pedido->id);

    // Y vuelve a vencer a los 10 minutos de este nuevo aviso.
    $this->travel(9)->minutes();
    $this->artisan('pedidos:vencer-ofertas');
    expect($pedido->fresh()->oferta_vencida_at)->toBeNull();
    $this->travel(1)->minutes();
    $this->artisan('pedidos:vencer-ofertas');
    expect($pedido->fresh()->oferta_vencida_at)->not->toBeNull();
});

test('el negocio puede avisarle al cliente que no hay domiciliario', function () {
    $pedido = ofertaPedidoAceptado();
    $cliente = $pedido->cliente;
    ofertaMarcarListo($pedido);
    $this->putJson(ofertaRuta($pedido, 'sin-domiciliario'))->assertStatus(409);

    $this->travel(10)->minutes();
    $this->artisan('pedidos:vencer-ofertas');

    Sanctum::actingAs($pedido->negocio->user);
    $this->putJson(ofertaRuta($pedido, 'sin-domiciliario'))->assertOk();
    Notification::assertSentTo($cliente, EstadoPedidoActualizado::class,
        fn (EstadoPedidoActualizado $n) => ($n->texto[0] ?? '') === 'No hay domiciliario disponible');
    $this->getJson(ofertaRuta($pedido, ''))->assertJsonPath('sin_domiciliario_avisado', true);

    // El cliente lo ve en su pedido y puede cancelarlo.
    Sanctum::actingAs($cliente);
    $this->getJson("/api/pedidos/{$pedido->id}")->assertOk()->assertJsonPath('sin_domiciliario', true);
    $this->postJson("/api/pedidos/{$pedido->id}/cancelar", ['motivo' => 'Se demora mucho'])->assertOk();
    expect($pedido->fresh()->estado)->toBe('cancelado');
});

test('otro negocio no puede volver a ofrecer ni avisar por un pedido ajeno', function () {
    $pedido = ofertaPedidoAceptado();
    ofertaMarcarListo($pedido);
    $this->travel(10)->minutes();
    $this->artisan('pedidos:vencer-ofertas');

    $ajeno = ofertaUsuario()->negocio()->create(['nombre' => 'Otra', 'activo' => true]);
    Sanctum::actingAs($ajeno->user);
    $this->putJson("/api/negocios/{$ajeno->id}/pedidos/{$pedido->id}/volver-a-ofrecer")->assertStatus(409);
    $this->putJson(ofertaRuta($pedido, 'sin-domiciliario'))->assertStatus(403);
});
