<?php

use App\Models\DeviceToken;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\User;
use App\Notifications\EstadoPedidoActualizado;
use App\Notifications\NuevoPedidoParaComercio;
use App\Notifications\PedidoDisponibleParaDomiciliario;
use App\Notifications\PedidoYaNoDisponible;
use App\Support\CancelarPedido;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

// Antes de cada test: crear los 4 roles (la BD se reinicia en cada test).
beforeEach(function () {
    foreach (['administrador', 'usuario', 'domiciliario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
});

/** Crea un usuario con un rol dado. */
function usuarioCon(string $rol): User
{
    $user = User::factory()->create();
    $user->assignRole($rol);

    return $user;
}

/** Crea un negocio abierto con su dueño (propietario por membresía). */
function negocioAbierto(): Negocio
{
    return usuarioCon('usuario')->negocio()->create([
        'nombre' => 'Negocio Test',
        'activo' => true,
    ]);
}

/** Crea un pedido en el estado pedido, para el negocio y cliente dados. */
function pedidoEnEstado(Negocio $negocio, User $cliente, string $estado, ?User $domiciliario = null): Pedido
{
    return $negocio->pedidos()->create([
        'user_id' => $cliente->id,
        'domiciliario_id' => $domiciliario?->id,
        'estado' => $estado,
        'metodo_pago' => 'efectivo',
        'total' => 5000,
        'direccion_entrega' => 'Calle 1 #2-3',
        'telefono_contacto' => '3001234567',
    ]);
}

// ===========================================================================
// Registro de tokens de dispositivo
// ===========================================================================

test('registrar un device token requiere autenticación', function () {
    $this->postJson('/api/device-tokens', ['token' => 'abc'])->assertStatus(401);
});

test('un usuario registra su device token', function () {
    $user = usuarioCon('usuario');
    Sanctum::actingAs($user);

    $this->postJson('/api/device-tokens', ['token' => 'token-fcm-123'])
        ->assertOk();

    $this->assertDatabaseHas('device_tokens', [
        'user_id' => $user->id,
        'token' => 'token-fcm-123',
        'plataforma' => 'android',
    ]);
});

test('registrar el mismo token dos veces no lo duplica', function () {
    $user = usuarioCon('usuario');
    Sanctum::actingAs($user);

    $this->postJson('/api/device-tokens', ['token' => 'token-repetido'])->assertOk();
    $this->postJson('/api/device-tokens', ['token' => 'token-repetido'])->assertOk();

    expect(DeviceToken::where('token', 'token-repetido')->count())->toBe(1);
});

test('un token existente se reasigna al usuario que vuelve a iniciar sesión', function () {
    // El aparato lo usó antes el usuario A.
    $a = usuarioCon('usuario');
    $a->deviceTokens()->create(['token' => 'aparato-compartido']);

    // Ahora inicia sesión el usuario B en el mismo aparato.
    $b = usuarioCon('usuario');
    Sanctum::actingAs($b);
    $this->postJson('/api/device-tokens', ['token' => 'aparato-compartido'])->assertOk();

    // El token queda apuntando a B, y sigue habiendo uno solo.
    expect(DeviceToken::where('token', 'aparato-compartido')->count())->toBe(1);
    $this->assertDatabaseHas('device_tokens', [
        'token' => 'aparato-compartido',
        'user_id' => $b->id,
    ]);
});

test('dar de baja un token lo elimina', function () {
    $user = usuarioCon('usuario');
    $user->deviceTokens()->create(['token' => 'a-borrar']);
    Sanctum::actingAs($user);

    $this->deleteJson('/api/device-tokens', ['token' => 'a-borrar'])->assertOk();

    $this->assertDatabaseMissing('device_tokens', ['token' => 'a-borrar']);
});

test('un usuario no puede dar de baja el token de otro', function () {
    $otro = usuarioCon('usuario');
    $otro->deviceTokens()->create(['token' => 'ajeno']);

    Sanctum::actingAs(usuarioCon('usuario'));
    $this->deleteJson('/api/device-tokens', ['token' => 'ajeno'])->assertOk();

    // El token del otro sigue intacto.
    $this->assertDatabaseHas('device_tokens', ['token' => 'ajeno', 'user_id' => $otro->id]);
});

test('las notificaciones fcm usan canal android de alta prioridad', function () {
    $negocio = negocioAbierto();
    $cliente = usuarioCon('usuario');
    $pedido = pedidoEnEstado($negocio, $cliente, 'en_camino');

    $mensajes = [
        (new EstadoPedidoActualizado($pedido))->toFcm($cliente)->toArray(),
    ];

    foreach ($mensajes as $mensaje) {
        expect($mensaje['android']['priority'])->toBe('high')
            ->and($mensaje['android']['notification']['channel_id'])->toBe('pedidos')
            ->and($mensaje['android']['notification']['notification_priority'])->toBe('PRIORITY_HIGH')
            ->and($mensaje['android']['notification']['default_sound'])->toBeTrue()
            ->and($mensaje['android']['notification']['default_vibrate_timings'])->toBeTrue();
    }
});

test('el pedido disponible es un mensaje de datos: la app le pone los botones', function () {
    $negocio = negocioAbierto();
    $pedido = pedidoEnEstado($negocio, usuarioCon('usuario'), 'listo');

    $mensaje = (new PedidoDisponibleParaDomiciliario($pedido))->toFcm(usuarioCon('domiciliario'))->toArray();

    expect($mensaje)->not->toHaveKey('notification')
        ->and($mensaje['android']['priority'])->toBe('high')
        ->and($mensaje['data']['tipo'])->toBe('pedido_disponible')
        ->and($mensaje['data']['pedido_id'])->toBe((string) $pedido->id)
        ->and($mensaje['data']['titulo'])->toBeString()
        ->and($mensaje['data']['cuerpo'])->toContain($negocio->nombre);
});

test('la oferta retirada es un mensaje silencioso', function () {
    $pedido = pedidoEnEstado(negocioAbierto(), usuarioCon('usuario'), 'listo');

    $mensaje = (new PedidoYaNoDisponible($pedido))->toFcm(usuarioCon('domiciliario'))->toArray();

    expect($mensaje)->not->toHaveKey('notification')
        ->and($mensaje['android']['priority'])->toBe('high')
        ->and($mensaje['data'])->toBe(['tipo' => 'pedido_no_disponible', 'pedido_id' => (string) $pedido->id]);
});

test('al tomar un pedido se retira la oferta de los demás domiciliarios', function () {
    Notification::fake();

    $pedido = pedidoEnEstado(negocioAbierto(), usuarioCon('usuario'), 'listo');
    $yo = usuarioCon('domiciliario');
    $yo->forceFill(['en_turno' => true])->save();
    $otro = usuarioCon('domiciliario');
    $fueraDeTurno = usuarioCon('domiciliario');

    Sanctum::actingAs($yo);
    $this->putJson("/api/domiciliario/pedidos/{$pedido->id}/tomar", ['minutos_recogida' => 5])->assertOk();

    Notification::assertSentTo($otro, PedidoYaNoDisponible::class);
    Notification::assertSentTo($fueraDeTurno, PedidoYaNoDisponible::class);
    Notification::assertNotSentTo($yo, PedidoYaNoDisponible::class);
});

test('si otro ganó el pedido no se vuelve a retirar la oferta', function () {
    Notification::fake();

    $pedido = pedidoEnEstado(negocioAbierto(), usuarioCon('usuario'), 'tomado');
    $otro = usuarioCon('domiciliario');

    Sanctum::actingAs(usuarioCon('domiciliario'));
    $this->putJson("/api/domiciliario/pedidos/{$pedido->id}/tomar", ['minutos_recogida' => 5])->assertStatus(409);

    Notification::assertNotSentTo($otro, PedidoYaNoDisponible::class);
});

test('cancelar un pedido listo retira la oferta; uno sin ofrecer no avisa', function () {
    Notification::fake();

    $negocio = negocioAbierto();
    $domiciliario = usuarioCon('domiciliario');
    $listo = pedidoEnEstado($negocio, usuarioCon('usuario'), 'listo');
    $aceptado = pedidoEnEstado($negocio, usuarioCon('usuario'), 'aceptado');

    CancelarPedido::ejecutar($aceptado, CancelarPedido::POR_NEGOCIO, null);
    Notification::assertNotSentTo($domiciliario, PedidoYaNoDisponible::class);

    CancelarPedido::ejecutar($listo, CancelarPedido::POR_CLIENTE, null);
    Notification::assertSentTo($domiciliario, PedidoYaNoDisponible::class);
});

// ===========================================================================
// Disparo de notificaciones en el flujo de pedidos
// ===========================================================================

test('crear un pedido notifica al comercio', function () {
    Notification::fake();

    $negocio = negocioAbierto();
    $producto = $negocio->productos()->create([
        'nombre' => 'Empanada', 'precio' => 2500, 'disponible' => true,
    ]);

    $cliente = usuarioCon('usuario');
    Sanctum::actingAs($cliente);

    $this->postJson('/api/pedidos', [
        'negocio_id' => $negocio->id,
        'items' => [['producto_id' => $producto->id, 'cantidad' => 2]],
        'metodo_pago' => 'efectivo',
        ...direccionPedidoPrueba(),
        'telefono_contacto' => '3001234567',
    ])->assertStatus(201);

    Notification::assertSentTo($negocio->user, NuevoPedidoParaComercio::class);
});

test('marcar un pedido listo notifica a los domiciliarios en turno y al cliente', function () {
    Notification::fake();

    $negocio = negocioAbierto();
    $cliente = usuarioCon('usuario');
    $enTurno = usuarioCon('domiciliario');
    $enTurno->forceFill(['en_turno' => true])->save();
    $fueraDeTurno = usuarioCon('domiciliario');
    $pedido = pedidoEnEstado($negocio, $cliente, 'aceptado');

    Sanctum::actingAs($negocio->user);
    $this->putJson("/api/negocios/{$negocio->id}/pedidos/{$pedido->id}/listo")
        ->assertOk()
        ->assertJsonPath('domiciliarios_en_turno', 1);

    Notification::assertSentTo($enTurno, PedidoDisponibleParaDomiciliario::class);
    Notification::assertNotSentTo($fueraDeTurno, PedidoDisponibleParaDomiciliario::class);
    Notification::assertSentTo($cliente, EstadoPedidoActualizado::class);
});

test('el domiciliario entra y sale de turno', function () {
    $domiciliario = usuarioCon('domiciliario');
    Sanctum::actingAs($domiciliario);

    $this->getJson('/api/domiciliario/disponibles')->assertJsonPath('en_turno', false);
    $this->putJson('/api/domiciliario/turno', ['en_turno' => true])->assertOk()->assertJsonPath('en_turno', true);
    // El turno se guarda sobre una copia bloqueada del usuario; la siguiente
    // petición real lo vuelve a leer de la base, y aquí se simula eso.
    Sanctum::actingAs($domiciliario->fresh());
    $this->getJson('/api/domiciliario/disponibles')->assertJsonPath('en_turno', true);
    expect($domiciliario->fresh()->en_turno)->toBeTrue();
});

test('tomar un pedido notifica al cliente', function () {
    Notification::fake();

    $negocio = negocioAbierto();
    $cliente = usuarioCon('usuario');
    $domiciliario = usuarioCon('domiciliario');
    $domiciliario->forceFill(['en_turno' => true])->save();
    $pedido = pedidoEnEstado($negocio, $cliente, 'listo');

    Sanctum::actingAs($domiciliario);
    $this->putJson("/api/domiciliario/pedidos/{$pedido->id}/tomar", ['minutos_recogida' => 15])
        ->assertOk();

    Notification::assertSentTo($cliente, EstadoPedidoActualizado::class);
});

test('avanzar el pedido a entregado notifica al cliente', function () {
    Notification::fake();

    $negocio = negocioAbierto();
    $cliente = usuarioCon('usuario');
    $domiciliario = usuarioCon('domiciliario');
    // Pedido ya en camino, tomado por este domiciliario.
    $pedido = pedidoEnEstado($negocio, $cliente, 'en_camino', $domiciliario);
    $pedido->update(['codigo_confirmacion' => '4821']);

    Sanctum::actingAs($domiciliario);
    $this->putJson("/api/domiciliario/pedidos/{$pedido->id}/entregado", ['codigo' => '4821'])->assertOk();

    Notification::assertSentTo($cliente, EstadoPedidoActualizado::class,
        fn (EstadoPedidoActualizado $n) => $n->pedido->estado === 'entregado');
});

test('el push de recogido le trae el código de entrega al cliente', function () {
    $pedido = pedidoEnEstado(negocioAbierto(), usuarioCon('usuario'), 'recogido');
    $pedido->update(['codigo_confirmacion' => '4821']);

    $mensaje = (new EstadoPedidoActualizado($pedido))->toFcm($pedido->cliente)->toArray();

    expect($mensaje['notification']['body'])->toContain('4821');
});

test('los push salen en cola para no frenar el pedido', function () {
    $pedido = pedidoEnEstado(negocioAbierto(), usuarioCon('usuario'), 'pendiente');

    expect(new NuevoPedidoParaComercio($pedido))->toBeInstanceOf(ShouldQueue::class)
        ->and(new PedidoDisponibleParaDomiciliario($pedido))->toBeInstanceOf(ShouldQueue::class)
        ->and(new EstadoPedidoActualizado($pedido))->toBeInstanceOf(ShouldQueue::class);
});
