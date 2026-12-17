<?php

use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\Producto;
use App\Models\User;
use App\Notifications\PedidoDisponibleParaDomiciliario;
use App\Notifications\PedidoYaAtendido;
use Illuminate\Support\Facades\Notification;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

// Reparto por cercanía: los domiciliarios a 300 m del negocio ven el pedido
// primero; a los 3 minutos se abre a los demás en turno. Y de paso, lo que se
// arregló con él en la revisión del módulo de productos.

beforeEach(function () {
    foreach (['administrador', 'usuario', 'domiciliario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
});

function repartoUsuario(string $rol = 'usuario', array $datos = []): User
{
    $user = User::factory()->create($datos);
    $user->assignRole($rol);

    return $user;
}

/** Negocio abierto en el centro de Maicao. */
function repartoNegocio(): Negocio
{
    $negocio = repartoUsuario()->negocio()->create(['nombre' => 'Arepas Reparto', 'activo' => true]);
    $negocio->forceFill(['lat' => 11.3779, 'lng' => -72.2395])->save();

    return $negocio;
}

/** Domiciliario en turno con el GPS al día en el punto dado. */
function repartoDomiciliario(float $lat, float $lng = -72.2395, bool $enTurno = true): User
{
    $domi = repartoUsuario('domiciliario');
    $domi->forceFill(['en_turno' => $enTurno, 'ubicacion_lat' => $lat, 'ubicacion_lng' => $lng, 'ubicacion_at' => now()])->save();

    return $domi;
}

function repartoPedido(Negocio $negocio, string $estado = 'aceptado'): Pedido
{
    return $negocio->pedidos()->create([
        'user_id' => repartoUsuario()->id,
        'estado' => $estado,
        'metodo_pago' => 'efectivo',
        'total' => 5000,
        'direccion_entrega' => 'Calle 1 #2-3 - Barrio Centro',
        'telefono_contacto' => '3001234567',
    ]);
}

function marcarListoReparto(Negocio $negocio, Pedido $pedido)
{
    Sanctum::actingAs($negocio->user);

    return test()->putJson("/api/negocios/{$negocio->id}/pedidos/{$pedido->id}/listo")->assertOk();
}

test('primero solo les llega a los domiciliarios cerca del negocio', function () {
    Notification::fake();
    $negocio = repartoNegocio();
    $cerca = repartoDomiciliario(11.3790);   // ~120 m
    $lejos = repartoDomiciliario(11.3900);   // ~1,3 km
    $pedido = repartoPedido($negocio);

    marcarListoReparto($negocio, $pedido)
        ->assertJsonPath('domiciliarios_en_turno', 1)
        ->assertJsonPath('message', fn ($m) => str_contains($m, 'cerca de tu negocio'));

    Notification::assertSentTo($cerca, PedidoDisponibleParaDomiciliario::class);
    Notification::assertNotSentTo($lejos, PedidoDisponibleParaDomiciliario::class);
    expect($pedido->fresh()->oferta_abierta_at)->toBeNull();

    // El lejano no lo ve ni lo puede tomar todavía.
    Sanctum::actingAs($lejos);
    $this->getJson('/api/domiciliario/disponibles')->assertJsonCount(0, 'pedidos');
    $this->putJson("/api/domiciliario/pedidos/{$pedido->id}/tomar", ['minutos_recogida' => 5])
        ->assertStatus(409)->assertJsonPath('message', fn ($m) => str_contains($m, 'más cerca del negocio'));

    // El cercano sí.
    Sanctum::actingAs($cerca);
    $this->getJson('/api/domiciliario/disponibles')->assertJsonPath('pedidos.0.id', $pedido->id);
    $this->putJson("/api/domiciliario/pedidos/{$pedido->id}/tomar", ['minutos_recogida' => 5])->assertOk();
});

test('a los 3 minutos sin que lo tomen se abre a los demás en turno', function () {
    Notification::fake();
    $negocio = repartoNegocio();
    $cerca = repartoDomiciliario(11.3790);
    $lejos = repartoDomiciliario(11.3900);
    $fuera = repartoDomiciliario(11.3900, enTurno: false);
    $pedido = repartoPedido($negocio);
    marcarListoReparto($negocio, $pedido);

    // Antes de los 3 minutos no cambia nada.
    $this->travel(2)->minutes();
    $this->artisan('pedidos:vencer-ofertas')->assertSuccessful();
    Notification::assertNotSentTo($lejos, PedidoDisponibleParaDomiciliario::class);

    $this->travel(90)->seconds();
    $this->artisan('pedidos:vencer-ofertas')->assertSuccessful();
    expect($pedido->fresh()->oferta_abierta_at)->not->toBeNull();
    Notification::assertSentTo($lejos, PedidoDisponibleParaDomiciliario::class);
    Notification::assertNotSentTo($fuera, PedidoDisponibleParaDomiciliario::class);
    // Al cercano no se le repite el aviso.
    Notification::assertSentToTimes($cerca, PedidoDisponibleParaDomiciliario::class, 1);

    Sanctum::actingAs($lejos);
    $this->getJson('/api/domiciliario/disponibles')->assertJsonPath('pedidos.0.id', $pedido->id);
    $this->putJson("/api/domiciliario/pedidos/{$pedido->id}/tomar", ['minutos_recogida' => 10])->assertOk();
});

test('si no hay nadie cerca, les llega a todos de una vez', function () {
    Notification::fake();
    $negocio = repartoNegocio();
    $lejos = repartoDomiciliario(11.3900);
    $sinGps = repartoUsuario('domiciliario');
    $sinGps->forceFill(['en_turno' => true])->save();
    $pedido = repartoPedido($negocio);

    marcarListoReparto($negocio, $pedido)->assertJsonPath('domiciliarios_en_turno', 2);

    Notification::assertSentTo([$lejos, $sinGps], PedidoDisponibleParaDomiciliario::class);
    expect($pedido->fresh()->oferta_abierta_at)->not->toBeNull();
});

test('fuera de turno no se ven ni se toman pedidos', function () {
    $negocio = repartoNegocio();
    $pedido = repartoPedido($negocio, 'listo');
    $domi = repartoDomiciliario(11.3790, enTurno: false);

    Sanctum::actingAs($domi);
    $this->getJson('/api/domiciliario/disponibles')->assertOk()->assertJsonCount(0, 'pedidos')->assertJsonPath('en_turno', false);
    $this->putJson("/api/domiciliario/pedidos/{$pedido->id}/tomar", ['minutos_recogida' => 5])
        ->assertStatus(409)->assertJsonPath('message', fn ($m) => str_contains($m, 'Entra en turno'));
    expect($pedido->fresh()->domiciliario_id)->toBeNull();
});

test('quien entra en turno recibe las ofertas vigentes que ya puede ver', function () {
    Notification::fake();
    $negocio = repartoNegocio();
    repartoDomiciliario(11.3790);
    $pedido = repartoPedido($negocio);
    marcarListoReparto($negocio, $pedido); // Solo para los cercanos.

    $cercaNuevo = repartoDomiciliario(11.3785, enTurno: false);
    $lejosNuevo = repartoDomiciliario(11.3900, enTurno: false);

    Sanctum::actingAs($cercaNuevo);
    $this->putJson('/api/domiciliario/turno', ['en_turno' => true])->assertOk();
    Notification::assertSentTo($cercaNuevo, PedidoDisponibleParaDomiciliario::class);

    Sanctum::actingAs($lejosNuevo);
    $this->putJson('/api/domiciliario/turno', ['en_turno' => true])->assertOk();
    Notification::assertNotSentTo($lejosNuevo, PedidoDisponibleParaDomiciliario::class);

    // Ya abierto a todos, al que entra le llega aunque esté lejos.
    $this->travel(4)->minutes();
    $this->artisan('pedidos:vencer-ofertas')->assertSuccessful();
    $tarde = repartoDomiciliario(11.3900, enTurno: false);
    Sanctum::actingAs($tarde);
    $this->putJson('/api/domiciliario/turno', ['en_turno' => true])->assertOk();
    Notification::assertSentTo($tarde, PedidoDisponibleParaDomiciliario::class);

    // Si ya lo tomaron o venció, no le llega a nadie más.
    $pedido->forceFill(['oferta_vencida_at' => now()])->save();
    $otro = repartoDomiciliario(11.3790, enTurno: false);
    Sanctum::actingAs($otro);
    $this->putJson('/api/domiciliario/turno', ['en_turno' => true])->assertOk();
    Notification::assertNotSentTo($otro, PedidoDisponibleParaDomiciliario::class);
});

test('el aviso de pedido atendido solo les llega a quienes atienden pedidos', function () {
    Notification::fake();
    $negocio = repartoNegocio();
    $cajero = repartoUsuario();
    $bodeguero = repartoUsuario();
    $negocio->miembros()->attach($cajero->id, ['rol' => Negocio::ROL_TRABAJADOR, 'activo' => true, 'gestionar_pedidos' => true]);
    $negocio->miembros()->attach($bodeguero->id, ['rol' => Negocio::ROL_TRABAJADOR, 'activo' => true, 'modificar_inventario' => true, 'gestionar_pedidos' => false]);
    $pedido = repartoPedido($negocio, 'pendiente');

    Sanctum::actingAs($cajero);
    $this->putJson("/api/negocios/{$negocio->id}/pedidos/{$pedido->id}/aceptar", ['minutos_preparacion' => 15])->assertOk();

    Notification::assertSentTo([$negocio->user, $cajero], PedidoYaAtendido::class);
    Notification::assertNotSentTo($bodeguero, PedidoYaAtendido::class);
});

test('un administrador da o quita la administración a otros, pero no al dueño ni a sí mismo', function () {
    $negocio = repartoNegocio();
    $admin = repartoUsuario();
    $otro = repartoUsuario();
    $negocio->miembros()->attach($admin->id, ['rol' => Negocio::ROL_TRABAJADOR, 'activo' => true, 'administrador' => true]);
    $negocio->miembros()->attach($otro->id, ['rol' => Negocio::ROL_TRABAJADOR, 'activo' => true]);
    $todo = ['modificar_inventario' => true, 'gestionar_pedidos' => true, 'cambiar_estado' => true, 'administrador' => true];
    $nada = array_map(fn () => false, $todo);

    Sanctum::actingAs($admin);
    $this->putJson("/api/negocios/{$negocio->id}/miembros/{$otro->id}/permisos", ['permisos' => $todo])->assertOk();
    expect($negocio->administra($otro))->toBeTrue();
    $this->putJson("/api/negocios/{$negocio->id}/miembros/{$otro->id}/permisos", ['permisos' => $nada])->assertOk();
    expect($negocio->administra($otro))->toBeFalse();

    $this->putJson("/api/negocios/{$negocio->id}/miembros/{$negocio->user_id}/permisos", ['permisos' => $nada])->assertStatus(422);
    $this->putJson("/api/negocios/{$negocio->id}/miembros/{$admin->id}/permisos", ['permisos' => $nada])
        ->assertStatus(422)->assertJsonPath('message', fn ($m) => str_contains($m, 'tus propios permisos'));
    expect($negocio->administra($negocio->user))->toBeTrue();
    expect($negocio->administra($admin))->toBeTrue();
});

test('un precio por encima del tope responde con un mensaje claro, no con un error 500', function () {
    $negocio = repartoNegocio();
    Sanctum::actingAs($negocio->user);

    $this->postJson("/api/negocios/{$negocio->id}/productos", ['nombre' => 'Moto', 'precio' => 150000000, 'minutos_preparacion' => 5])
        ->assertStatus(422)
        ->assertJsonPath('errors.precio.0', 'El precio no puede pasar de $99.999.999. Revisa que no le sobren ceros.');

    // Lo que no pasa por el formulario también se frena.
    expect(fn () => $negocio->productos()->create(['nombre' => 'Moto', 'precio' => 150000000]))
        ->toThrow(ValidationException::class);
    expect(Producto::count())->toBe(0);
});
