<?php

use App\Gestion\AccesosWeb;
use App\Gestion\Gestion;
use App\Models\AccesoWeb;
use App\Models\TipoProducto;
use App\Models\User;
use App\Support\RecetasPreferidas;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

// Sabores por porciones: una banana split de 3 bolas se reparte entre los
// sabores que el negocio tiene hoy, repitiendo los que el cliente quiera.

beforeEach(function () {
    Role::findOrCreate('usuario', 'web');
    Notification::fake();
    $this->dueno = User::factory()->create();
    $this->dueno->assignRole('usuario');
    $this->negocio = $this->dueno->negocio()->create(['nombre' => 'Heladería', 'activo' => true]);
    $this->lista = $this->negocio->listasSabores()->create(['nombre' => 'Sabores de helado', 'sabores' => [
        ['nombre' => 'Vainilla', 'disponible' => true], ['nombre' => 'Chocolate', 'disponible' => true], ['nombre' => 'Mora', 'disponible' => false],
    ]]);
    $this->split = $this->negocio->productos()->create([
        'nombre' => 'Banana split', 'precio' => 14000,
        'tipo_producto_id' => TipoProducto::where('slug', TipoProducto::SLUG_COMIDA)->value('id'),
        'extras' => [['nombre' => 'Bola adicional', 'precio' => 3500, 'con_sabor' => true], ['nombre' => 'Salsa', 'precio' => 0]],
        'lista_sabores_id' => $this->lista->id, 'porciones_sabor' => 3, 'unidad_sabor' => 'bola',
    ]);
    $this->cliente = User::factory()->create();
    $this->cliente->assignRole('usuario');
    $this->pedir = function (array $item) {
        Sanctum::actingAs($this->cliente);

        return $this->postJson('/api/pedidos', [
            'negocio_id' => $this->negocio->id,
            'items' => [['producto_id' => $this->split->id, 'cantidad' => 1, ...$item]],
            'metodo_pago' => 'efectivo',
            ...direccionPedidoPrueba($this->cliente, 'Calle 1 #10-20'),
            'telefono_contacto' => '3001234567',
        ]);
    };
});

function sabores(array $cuantos): array
{
    return collect($cuantos)->map(fn ($n, $s) => ['nombre' => $s, 'cantidad' => $n])->values()->all();
}

test('se reparten las porciones y se puede repetir sabor', function (array $elegidos, string $detalle) {
    ($this->pedir)(['sabores' => sabores($elegidos)])->assertCreated();
    $item = $this->negocio->pedidos()->first()->items()->first();
    expect($item->detalle())->toBe($detalle)->and((float) $item->precio)->toBe(14000.0);
})->with([
    [['Chocolate' => 1, 'Vainilla' => 2], 'Sabores: 2 vainilla, 1 chocolate'],
    [['Vainilla' => 3], 'Sabores: 3 vainilla'],
]);

test('no se pide si faltan, sobran o se acabaron los sabores', function (array $elegidos, string $motivo) {
    ($this->pedir)(['sabores' => sabores($elegidos)])->assertUnprocessable()
        ->assertJsonPath('codigo', 'productos_con_problema')
        ->assertJsonPath('productos.0.motivo', fn ($m) => str_contains($m, $motivo));
    expect($this->negocio->pedidos()->count())->toBe(0);
})->with([
    [[], 'Falta elegir los sabores'],
    [['Vainilla' => 2], 'lleva 3 sabores y elegiste 2'],
    [['Vainilla' => 4], 'lleva 3 sabores y elegiste 4'],
    [['Vainilla' => 2, 'Mora' => 1], 'Se acabó el sabor Mora'],
    [['Vainilla' => 2, 'Pistacho' => 1], 'Se acabó el sabor Pistacho'],
]);

test('una bola adicional suma un sabor por elegir y su precio', function () {
    $extra = ['extras' => [['nombre' => 'Bola adicional', 'cantidad' => 1], ['nombre' => 'Salsa', 'cantidad' => 2]]];
    ($this->pedir)([...$extra, 'sabores' => sabores(['Vainilla' => 3])])->assertUnprocessable();
    ($this->pedir)([...$extra, 'sabores' => sabores(['Vainilla' => 3, 'Chocolate' => 1])])->assertCreated();
    $item = $this->negocio->pedidos()->first()->items()->first();
    expect((float) $item->precio)->toBe(17500.0)
        ->and($item->detalle())->toBe('Sabores: 3 vainilla, 1 chocolate · Extras: bola adicional, salsa x2');
});

test('los sabores sirven en cualquier tipo de producto', function () {
    $this->split->update(['tipo_producto_id' => TipoProducto::where('slug', 'otro')->value('id'), 'porciones_sabor' => 1]);
    ($this->pedir)(['sabores' => sabores(['Chocolate' => 1])])->assertCreated();
    expect($this->negocio->pedidos()->first()->items()->first()->detalle())->toBe('Sabor: chocolate');
});

test('sin sabores disponibles no se puede pedir, y sin lista se pide normal', function () {
    $this->lista->update(['sabores' => [['nombre' => 'Mora', 'disponible' => false]]]);
    ($this->pedir)(['sabores' => sabores(['Mora' => 3])])->assertUnprocessable()
        ->assertJsonPath('productos.0.motivo', 'No quedan sabores de "Banana split" por ahora.');
    $this->lista->delete();
    ($this->pedir)([])->assertCreated();
    expect($this->negocio->pedidos()->first()->items()->first()->opciones)->toBeNull();
});

test('el comerciante crea la lista, la usa en un producto y marca un sabor agotado', function () {
    Sanctum::actingAs($this->dueno);
    $base = "/api/negocios/{$this->negocio->id}";
    $id = $this->postJson("{$base}/sabores", ['nombre' => 'Jugos', 'sabores' => [['nombre' => ' Mango '], ['nombre' => 'mango'], ['nombre' => ''], ['nombre' => 'Lulo']]])
        ->assertCreated()
        ->assertJsonPath('lista.sabores', [['nombre' => 'Mango', 'disponible' => true], ['nombre' => 'Lulo', 'disponible' => true]])
        ->json('lista.id');
    $this->postJson("{$base}/sabores", ['nombre' => 'Jugos', 'sabores' => [['nombre' => 'Mora']]])->assertUnprocessable();
    $this->postJson("{$base}/sabores", ['nombre' => 'Vacía', 'sabores' => [['nombre' => ' ']]])->assertUnprocessable();

    $this->putJson("{$base}/productos/{$this->split->id}", ['lista_sabores_id' => $id, 'porciones_sabor' => 2, 'unidad_sabor' => 'sabor'])->assertOk()
        ->assertJsonPath('producto.sabores.lista', 'Jugos')->assertJsonPath('producto.sabores.porciones', 2);
    $this->putJson("{$base}/sabores/{$id}/disponible", ['nombre' => 'Lulo', 'disponible' => false])->assertOk()
        ->assertJsonPath('lista.sabores.1.disponible', false)->assertJsonPath('lista.productos', 1);
    $this->getJson("/api/negocios/{$this->negocio->id}")->assertOk()
        ->assertJsonPath('productos.0.sabores.opciones.1', ['nombre' => 'Lulo', 'disponible' => false]);

    $this->putJson("{$base}/productos/{$this->split->id}", ['lista_sabores_id' => null])->assertOk()->assertJsonPath('producto.sabores', null);
    $this->deleteJson("{$base}/sabores/{$id}")->assertOk();
    $this->getJson("{$base}/sabores")->assertOk()->assertJsonCount(1, 'listas');
});

test('una versión anterior de la app no borra los sabores ni el extra con sabor', function () {
    Sanctum::actingAs($this->dueno);
    $this->putJson("/api/negocios/{$this->negocio->id}/productos/{$this->split->id}", [
        'nombre' => 'Banana split grande', 'extras' => [['nombre' => 'Bola adicional', 'precio' => 4000], ['nombre' => 'Salsa', 'precio' => 0]],
    ])->assertOk()->assertJsonPath('producto.sabores.porciones', 3)
        ->assertJsonPath('producto.extras', [['nombre' => 'Bola adicional', 'precio' => 4000, 'con_sabor' => true], ['nombre' => 'Salsa', 'precio' => 0]]);
});

test('las listas de otro negocio no se ven ni se usan', function () {
    $otro = User::factory()->create();
    $otro->assignRole('usuario');
    $ajeno = $otro->negocio()->create(['nombre' => 'Otra', 'activo' => true]);
    Sanctum::actingAs($otro);
    $this->getJson("/api/negocios/{$this->negocio->id}/sabores")->assertForbidden();
    $this->putJson("/api/negocios/{$ajeno->id}/sabores/{$this->lista->id}", ['nombre' => 'Mía'])->assertNotFound();
    $this->postJson("/api/negocios/{$ajeno->id}/productos", [
        'nombre' => 'Cono', 'precio' => 4000, 'minutos_preparacion' => 5, 'lista_sabores_id' => $this->lista->id, 'tipo_producto_id' => $this->split->tipo_producto_id,
    ])->assertUnprocessable()->assertJsonValidationErrors('lista_sabores_id');
});

test('la receta preferida con sabores se ofrece solo mientras se pueda pedir igual', function () {
    foreach ([1, 2] as $_) {
        ($this->pedir)(['sabores' => sabores(['Vainilla' => 2, 'Chocolate' => 1])])->assertCreated();
    }
    $this->negocio->pedidos()->update(['estado' => 'entregado']);
    expect(RecetasPreferidas::de($this->cliente, $this->negocio)->first()['opciones']['sabores'])->toEqual(sabores(['Vainilla' => 2, 'Chocolate' => 1]));
    $this->lista->update(['sabores' => [['nombre' => 'Vainilla', 'disponible' => true], ['nombre' => 'Chocolate', 'disponible' => false]]]);
    expect(RecetasPreferidas::de($this->cliente, $this->negocio))->toHaveCount(0);
});

test('en el panel web se crea la lista con el producto, se edita y se elimina', function () {
    Gestion::activar($this->negocio);
    $this->get('/login')->assertOk();
    AccesosWeb::aprobar(AccesoWeb::latest('id')->first()->codigo, $this->dueno);
    $this->getJson('/login/estado')->assertJsonPath('estado', 'listo');
    $datos = ['nombre' => 'Malteada', 'precio' => '9.000', 'venta' => 'cantidad', 'tipo_producto_id' => $this->split->tipo_producto_id, 'minutos_preparacion' => 5,
        'disponible' => 1, 'sabores_presente' => 1, 'con_sabores' => 1, 'porciones_sabor' => 1, 'unidad_sabor' => 'sabor', 'lista_sabores' => 'nueva'];
    $this->post('/negocio/catalogo/productos', [...$datos, 'lista_nueva_nombre' => ''])->assertSessionHasErrors('nombre');
    $this->post('/negocio/catalogo/productos', [...$datos, 'lista_nueva_nombre' => 'Malteadas', 'sabores_lista' => ['Oreo', 'Fresa'], 'hay_lista' => ['Oreo']])->assertSessionHasNoErrors();
    $malteada = $this->negocio->productos()->where('nombre', 'Malteada')->firstOrFail();
    expect($malteada->listaSabores->sabores)->toEqual([['nombre' => 'Oreo', 'disponible' => true], ['nombre' => 'Fresa', 'disponible' => false]]);

    $this->get('/negocio/catalogo')->assertOk()->assertSee('Malteadas')->assertSee('Fresa (se acabó)');
    $this->put("/negocio/catalogo/sabores/{$malteada->lista_sabores_id}", ['nombre' => 'Malteadas', 'sabores_lista' => ['Oreo', 'Fresa'], 'hay_lista' => ['Oreo', 'Fresa']])->assertSessionHasNoErrors();
    expect($malteada->listaSabores()->first()->disponibles())->toBe(['Oreo', 'Fresa']);
    $this->delete("/negocio/catalogo/sabores/{$malteada->lista_sabores_id}")->assertSessionHasNoErrors();
    expect($malteada->fresh()->pideSabores())->toBeFalse();
});
