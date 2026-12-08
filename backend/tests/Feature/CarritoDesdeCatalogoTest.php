<?php

use App\Models\User;
use App\Support\PrecioCarrito;
use Illuminate\Support\Facades\Notification;
use Spatie\Permission\Models\Role;

// El carrito se llena desde el catálogo público (rutas sin auth:sanctum) y el
// pedido se manda con la sesión. Se usa un token de verdad y no
// Sanctum::actingAs: actingAs cambia el guard por defecto y escondía que en el
// catálogo $request->user() es null (todos los pedidos fallaban desde el 4 dic).

beforeEach(function () {
    Role::findOrCreate('usuario', 'web');
    Notification::fake();

    $this->negocio = User::factory()->create()->negocio()->create(['nombre' => 'Luna', 'activo' => true]);
    $this->producto = $this->negocio->productos()->create(['nombre' => 'Nachos', 'precio' => 22000]);
    $this->otro = $this->negocio->productos()->create(['nombre' => 'Mojito', 'precio' => 16000]);

    $this->cliente = User::factory()->create();
    $this->cliente->assignRole('usuario');
    $this->token = $this->cliente->createToken('app')->plainTextToken;
    $this->direccion = $this->cliente->clienteDirecciones()->create([
        'direccion' => 'Calle 1 #2-3', 'barrio' => 'Santa Isabel', 'lat' => 11.379, 'lng' => -72.24,
        'fotos' => ['frente' => 'f.jpg', 'izquierda' => 'i.jpg', 'derecha' => 'd.jpg'],
    ]);
});

function pedirDesdeCatalogo(array $items)
{
    return test()->withToken(test()->token)->postJson('/api/pedidos', [
        'negocio_id' => test()->negocio->id,
        'items' => $items,
        'metodo_pago' => 'efectivo',
        'direccion_id' => test()->direccion->id,
        'direccion_entrega' => 'Calle 1 #2-3',
        'telefono_contacto' => '3001234567',
    ]);
}

/** Cotizaciones tal como las entrega el catálogo público con la sesión puesta. */
function cotizacionesDelCatalogo(): array
{
    $productos = test()->withToken(test()->token)->getJson('/api/negocios/'.test()->negocio->id)
        ->assertOk()->json('productos');

    return collect($productos)->mapWithKeys(fn ($p) => [$p['id'] => $p['precio_token']])->all();
}

test('lo que se agrega desde el catálogo público se puede pedir', function () {
    $tokens = cotizacionesDelCatalogo();
    expect(PrecioCarrito::reserva($tokens[$this->producto->id])['usuario_id'])->toBe($this->cliente->id);

    pedirDesdeCatalogo([['producto_id' => $this->producto->id, 'cantidad' => 1, 'precio_token' => $tokens[$this->producto->id]]])
        ->assertCreated();
});

test('una cotización sin cuenta (explorando antes de entrar) también sirve', function () {
    $token = PrecioCarrito::cotizar($this->producto, null)['precio_token'];

    pedirDesdeCatalogo([['producto_id' => $this->producto->id, 'cantidad' => 1, 'precio_token' => $token]])
        ->assertCreated();
});

test('la cotización de otro cliente no sirve y se dice en qué producto', function () {
    $ajeno = PrecioCarrito::cotizar($this->producto, User::factory()->create()->id)['precio_token'];

    pedirDesdeCatalogo([['producto_id' => $this->producto->id, 'cantidad' => 1, 'precio_token' => $ajeno]])
        ->assertStatus(422)
        ->assertJsonPath('codigo', 'productos_con_problema')
        ->assertJsonPath('productos.0.producto_id', $this->producto->id)
        ->assertJsonPath('productos.0.motivo', PrecioCarrito::MOTIVO_INVALIDO);
});

test('si hay productos agotados o quitados, dice cuáles y por qué, todos de una vez', function () {
    $this->producto->update(['disponible' => false]);
    $this->otro->delete();

    pedirDesdeCatalogo([
        ['producto_id' => $this->producto->id, 'cantidad' => 1],
        ['producto_id' => $this->otro->id, 'cantidad' => 2],
    ])
        ->assertStatus(422)
        ->assertJsonPath('message', '2 productos no se pueden pedir ahora. Revisa tu carrito: te mostramos por qué.')
        ->assertJsonPath('productos.0.nombre', 'Nachos')
        ->assertJsonPath('productos.0.motivo', 'Luna lo marcó como agotado.')
        ->assertJsonPath('productos.1.nombre', 'Mojito')
        ->assertJsonPath('productos.1.motivo', 'Luna lo quitó de su catálogo.');

    expect($this->negocio->pedidos()->count())->toBe(0);
});

test('un producto de otra tienda no se cuela en el pedido', function () {
    $ajeno = User::factory()->create()->negocio()->create(['nombre' => 'Otra', 'activo' => true])
        ->productos()->create(['nombre' => 'Pan', 'precio' => 1000]);

    pedirDesdeCatalogo([['producto_id' => $ajeno->id, 'cantidad' => 1]])
        ->assertStatus(422)
        ->assertJsonPath('productos.0.motivo', 'Ya no está en el catálogo de Luna.')
        ->assertJsonPath('productos.0.nombre', 'Producto');
});
