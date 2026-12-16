<?php

use App\Models\Ajuste;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\Producto;
use App\Models\TipoProducto;
use App\Models\User;
use App\Notifications\EstadoPedidoActualizado;
use App\Notifications\PedidoDisponibleParaDomiciliario;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

// Domicilios por tienda y por producto, y pedidos para recoger en la tienda:
// el cliente pasa por él y dicta su código; no hay domiciliario.

beforeEach(function () {
    foreach (['administrador', 'usuario', 'domiciliario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
    config(['firebase.projects.app.credentials' => 'fake.json']);
    Notification::fake();
    Ajuste::guardar(Ajuste::TARIFA_DOMICILIO, 5000);
});

function recogerUsuario(string $rol = 'usuario'): User
{
    $user = User::factory()->create(['telefono' => '3001234567']);
    $user->assignRole($rol);

    return $user;
}

/** @return array{0: User, 1: Negocio, 2: Producto} */
function recogerTienda(array $negocio = [], array $producto = []): array
{
    $dueno = recogerUsuario();
    $tienda = $dueno->negocio()->create(['nombre' => 'Tienda', 'activo' => true, 'direccion' => 'Calle 10 #5-20', ...$negocio]);
    $item = $tienda->productos()->create([
        'nombre' => 'Arepa', 'precio' => 3000, 'tipo_venta' => 'cantidad', 'unidad_medida' => 'unidad', 'disponible' => true, ...$producto,
    ]);

    return [$dueno, $tienda, $item];
}

function recogerPedir(User $cliente, Negocio $tienda, Producto $producto, string $tipo)
{
    Sanctum::actingAs($cliente);

    return test()->postJson('/api/pedidos', [
        'negocio_id' => $tienda->id,
        'items' => [['producto_id' => $producto->id, 'cantidad' => 2]],
        'metodo_pago' => 'efectivo',
        'tipo_entrega' => $tipo,
        ...($tipo === 'domicilio' ? direccionPedidoPrueba($cliente) : []),
        'telefono_contacto' => '3001234567',
    ]);
}

test('la tienda y el producto guardan si hacen domicilios', function () {
    $dueno = recogerUsuario();
    Sanctum::actingAs($dueno);
    $tienda = $dueno->negocio()->create(['nombre' => 'Tienda', 'activo' => true]);
    expect($tienda->fresh()->hace_domicilios)->toBeTrue();

    $this->putJson("/api/negocios/{$tienda->id}", ['hace_domicilios' => false])->assertOk();
    expect($tienda->fresh()->hace_domicilios)->toBeFalse();

    $comida = TipoProducto::where('slug', 'comida')->firstOrFail();
    $this->postJson("/api/negocios/{$tienda->id}/productos", [
        'nombre' => 'Torta', 'precio' => 20000, 'tipo_producto_id' => $comida->id, 'domicilio' => false, 'minutos_preparacion' => 30,
    ])->assertCreated()->assertJsonPath('producto.domicilio', false);
    expect(Producto::where('nombre', 'Torta')->first()->domicilio)->toBeFalse();
    $this->getJson("/api/negocios/{$tienda->id}")->assertOk()->assertJsonPath('negocio.hace_domicilios', false);
});

test('una tienda sin domicilios solo recibe pedidos para recoger', function () {
    [, $tienda, $producto] = recogerTienda(['hace_domicilios' => false]);
    $cliente = recogerUsuario();

    recogerPedir($cliente, $tienda, $producto, 'domicilio')->assertJsonValidationErrors('tipo_entrega');
    $id = recogerPedir($cliente, $tienda, $producto, 'recoger')->assertCreated()->json('id');

    $pedido = Pedido::find($id);
    expect($pedido->tipo_entrega)->toBe('recoger')
        ->and((float) $pedido->costo_domicilio)->toBe(0.0)
        ->and((float) $pedido->total)->toBe(6000.0)
        ->and($pedido->direccion_entrega)->toContain('Calle 10 #5-20');
});

test('un producto sin domicilio no se puede pedir a domicilio y el carrito dice por qué', function () {
    [, $tienda, $producto] = recogerTienda([], ['domicilio' => false]);
    $cliente = recogerUsuario();

    recogerPedir($cliente, $tienda, $producto, 'domicilio')
        ->assertStatus(422)
        ->assertJsonPath('codigo', 'productos_con_problema')
        ->assertJsonPath('productos.0.motivo', 'No tiene domicilio: pídelo para recoger en la tienda o quítalo del carrito.');
    recogerPedir($cliente, $tienda, $producto, 'recoger')->assertCreated();
});

test('para recoger: listo sin domiciliarios, el cliente ve su código y la tienda lo entrega con él', function () {
    [$dueno, $tienda, $producto] = recogerTienda();
    $cliente = recogerUsuario();
    $repartidor = recogerUsuario('domiciliario');
    $repartidor->forceFill(['en_turno' => true])->save();
    $id = recogerPedir($cliente, $tienda, $producto, 'recoger')->assertCreated()->json('id');

    Sanctum::actingAs($dueno);
    $this->putJson("/api/negocios/{$tienda->id}/pedidos/{$id}/aceptar")->assertOk();
    $this->putJson("/api/negocios/{$tienda->id}/pedidos/{$id}/listo")->assertOk()
        ->assertJsonMissingPath('domiciliarios_en_turno');
    Notification::assertNotSentTo($repartidor, PedidoDisponibleParaDomiciliario::class);
    $this->getJson("/api/negocios/{$tienda->id}/pedidos/{$id}")->assertJsonPath('tipo_entrega', 'recoger');

    // El domiciliario no lo ve ni lo puede tomar.
    Sanctum::actingAs($repartidor);
    expect(collect($this->getJson('/api/domiciliario/disponibles')->json('pedidos'))->pluck('id'))->not->toContain($id);

    Sanctum::actingAs($cliente);
    $detalle = $this->getJson("/api/pedidos/{$id}")->assertOk()
        ->assertJsonPath('tipo_entrega', 'recoger')
        ->assertJsonPath('estados', ['pendiente', 'aceptado', 'listo', 'entregado'])
        ->assertJsonPath('estado_index', 2)
        ->assertJsonPath('negocio_direccion', 'Calle 10 #5-20');
    $codigo = $detalle->json('codigo_entrega');
    expect($codigo)->toBeString()->not->toBeEmpty();
    Notification::assertSentTo($cliente, EstadoPedidoActualizado::class, fn ($n) => $n->pedido->estado === 'listo'
        && $n->toFcm($cliente)->notification->body === "Ya puedes pasar por él. Tu código es {$codigo}: dáselo en la tienda al recibirlo.");

    Sanctum::actingAs($dueno);
    $this->putJson("/api/negocios/{$tienda->id}/pedidos/{$id}/entregar-en-tienda", ['codigo' => $codigo === '0000' ? '1111' : '0000'])
        ->assertJsonValidationErrors('codigo');
    $this->putJson("/api/negocios/{$tienda->id}/pedidos/{$id}/entregar-en-tienda", ['codigo' => $codigo])
        ->assertOk();
    expect(Pedido::find($id)->estado)->toBe('entregado')
        ->and(Pedido::find($id)->entregado_at)->not->toBeNull();
});

test('un pedido a domicilio no se puede entregar en la tienda', function () {
    [$dueno, $tienda, $producto] = recogerTienda();
    $id = recogerPedir(recogerUsuario(), $tienda, $producto, 'domicilio')->assertCreated()->json('id');

    Sanctum::actingAs($dueno);
    $this->putJson("/api/negocios/{$tienda->id}/pedidos/{$id}/aceptar")->assertOk();
    $this->putJson("/api/negocios/{$tienda->id}/pedidos/{$id}/listo")->assertOk()->assertJsonPath('domiciliarios_en_turno', 0);
    $this->putJson("/api/negocios/{$tienda->id}/pedidos/{$id}/entregar-en-tienda", ['codigo' => '1234'])->assertStatus(409);
});
