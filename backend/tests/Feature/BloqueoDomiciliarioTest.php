<?php

use App\Models\BloqueoDomiciliario;
use App\Models\Pedido;
use App\Models\User;
use App\Notifications\PedidoDisponibleParaDomiciliario;
use App\Support\OfrecerPedido;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

// Un cliente bloquea a un domiciliario: para él ese cliente deja de existir
// (ver App\Models\BloqueoDomiciliario).

beforeEach(function () {
    foreach (['administrador', 'usuario', 'domiciliario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
    config(['firebase.projects.app.credentials' => 'fake.json']);
    Notification::fake();
});

function bloqUsuario(string $rol = 'usuario', array $datos = []): User
{
    $user = User::factory()->create($datos);
    $user->assignRole($rol);

    return $user;
}

function bloqPedido(User $cliente, string $estado, ?User $domiciliario = null, array $extra = []): Pedido
{
    $negocio = bloqUsuario()->negocio()->create(['nombre' => 'Tienda', 'activo' => true]);

    return $negocio->pedidos()->create(array_merge([
        'user_id' => $cliente->id,
        'domiciliario_id' => $domiciliario?->id,
        'estado' => $estado,
        'metodo_pago' => 'efectivo',
        'subtotal' => 10000,
        'costo_domicilio' => 4000,
        'total' => 14000,
        'direccion_entrega' => 'Calle 1 #2-3',
        'telefono_contacto' => '3001234567',
        'minutos_preparacion' => 20,
        'entregado_at' => $estado === 'entregado' ? now() : null,
        'dinero_estado' => $estado === 'entregado' ? 'recibido' : null,
        'domicilio_recibido' => true,
    ], $extra));
}

test('el cliente bloquea al domiciliario desde un pedido suyo y lo ve en su lista', function () {
    $cliente = bloqUsuario();
    $moto = bloqUsuario('domiciliario', ['name' => 'Carlos']);
    $pedido = bloqPedido($cliente, 'entregado', $moto);

    Sanctum::actingAs($cliente);
    $this->getJson("/api/pedidos/{$pedido->id}")->assertJsonPath('domiciliario_bloqueado', false);
    $this->postJson("/api/pedidos/{$pedido->id}/bloquear-domiciliario")->assertOk();
    $this->postJson("/api/pedidos/{$pedido->id}/bloquear-domiciliario")->assertOk(); // no duplica
    $this->getJson("/api/pedidos/{$pedido->id}")->assertJsonPath('domiciliario_bloqueado', true);

    $bloqueos = $this->getJson('/api/bloqueos')->assertOk()->assertJsonCount(1, 'bloqueos');
    expect($bloqueos->json('bloqueos.0'))->not->toHaveKey('domiciliario_id');
    expect($bloqueos->json('bloqueos.0.nombre'))->toContain('Carlos');

    $this->deleteJson('/api/bloqueos/'.$bloqueos->json('bloqueos.0.id'))->assertOk();
    expect(BloqueoDomiciliario::count())->toBe(0);
});

test('solo se bloquea desde pedidos propios con domiciliario, y solo se quitan bloqueos propios', function () {
    $cliente = bloqUsuario();
    $otro = bloqUsuario();
    $moto = bloqUsuario('domiciliario');
    $ajeno = bloqPedido($otro, 'entregado', $moto);
    $sinMoto = bloqPedido($cliente, 'pendiente');

    Sanctum::actingAs($cliente);
    $this->postJson("/api/pedidos/{$ajeno->id}/bloquear-domiciliario")->assertNotFound();
    $this->postJson("/api/pedidos/{$sinMoto->id}/bloquear-domiciliario")->assertStatus(422);

    $bloqueo = BloqueoDomiciliario::create(['user_id' => $otro->id, 'domiciliario_id' => $moto->id]);
    $this->deleteJson("/api/bloqueos/{$bloqueo->id}")->assertNotFound();
    expect(BloqueoDomiciliario::count())->toBe(1);
});

test('al domiciliario bloqueado no le llega la oferta ni ve el pedido nuevo de ese cliente, ni lo puede tomar', function () {
    $cliente = bloqUsuario();
    $bloqueado = bloqUsuario('domiciliario', ['en_turno' => true]);
    $otro = bloqUsuario('domiciliario', ['en_turno' => true]);
    BloqueoDomiciliario::create(['user_id' => $cliente->id, 'domiciliario_id' => $bloqueado->id]);
    $pedido = bloqPedido($cliente, 'listo');
    $deOtroCliente = bloqPedido(bloqUsuario(), 'listo');

    OfrecerPedido::aDomiciliarios($pedido);
    Notification::assertSentTo($otro, PedidoDisponibleParaDomiciliario::class);
    Notification::assertNotSentTo($bloqueado, PedidoDisponibleParaDomiciliario::class);

    Sanctum::actingAs($bloqueado);
    $ids = collect($this->getJson('/api/domiciliario/disponibles')->assertOk()->json('pedidos'))->pluck('id');
    expect($ids->all())->toBe([$deOtroCliente->id]);

    $this->putJson("/api/domiciliario/pedidos/{$pedido->id}/tomar", ['minutos_recogida' => 5])->assertStatus(409);
    expect($pedido->fresh()->domiciliario_id)->toBeNull();

    Sanctum::actingAs($otro);
    $this->putJson("/api/domiciliario/pedidos/{$pedido->id}/tomar", ['minutos_recogida' => 5])->assertOk();
});

test('el domiciliario bloqueado deja de ver los pedidos que le llevó a ese cliente', function () {
    $cliente = bloqUsuario(datos: ['name' => 'Ana']);
    $moto = bloqUsuario('domiciliario');
    bloqPedido($cliente, 'entregado', $moto);
    $deOtro = bloqPedido(bloqUsuario(), 'entregado', $moto);
    // Entregado pero el negocio aún no confirma el efectivo: sigue en «entregas».
    $debe = bloqPedido($cliente, 'entregado', $moto, ['dinero_estado' => null]);

    Sanctum::actingAs($moto);
    $this->getJson('/api/domiciliario/historial')->assertJsonPath('total', 3);

    BloqueoDomiciliario::create(['user_id' => $cliente->id, 'domiciliario_id' => $moto->id]);

    $historial = $this->getJson('/api/domiciliario/historial')->assertOk()->assertJsonPath('total', 1);
    expect($historial->json('pedidos.0.id'))->toBe($deOtro->id);

    // Lo que aún arregla con el negocio no desaparece, pero ya no dice quién es el cliente.
    $entregas = collect($this->getJson('/api/domiciliario/entregas')->assertOk()->json('pedidos'));
    expect($entregas->firstWhere('id', $debe->id)['cliente'])->toBeNull();
});

test('el pedido que lleva cuando lo bloquean sigue igual hasta entregarlo', function () {
    $cliente = bloqUsuario(datos: ['name' => 'Ana']);
    $moto = bloqUsuario('domiciliario');
    $enCamino = bloqPedido($cliente, 'en_camino', $moto, ['codigo_confirmacion' => '1234']);

    Sanctum::actingAs($cliente);
    $this->postJson("/api/pedidos/{$enCamino->id}/bloquear-domiciliario")
        ->assertOk()->assertJsonPath('message', 'Lo bloqueaste. Este pedido sigue su curso, pero no volverá a llevarte otro.');

    Sanctum::actingAs($moto);
    $entrega = $this->getJson('/api/domiciliario/entregas')->assertOk()->json('pedidos.0');
    expect($entrega['id'])->toBe($enCamino->id)
        ->and($entrega['cliente']['name'])->toContain('Ana')
        ->and($entrega['direccion_entrega'])->toBe('Calle 1 #2-3');
});
