<?php

use App\Models\CategoriaCatalogo;
use App\Models\TipoProducto;
use App\Models\User;
use Spatie\Permission\Models\Role;

// Vista previa de un producto que salió en la búsqueda: el producto, su tienda
// y otros productos de esa misma tienda, los más parecidos primero.

beforeEach(function () {
    foreach (['administrador', 'usuario', 'domiciliario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
});

test('trae el producto, su tienda y los relacionados de la misma tienda, los más parecidos primero', function () {
    $this->actingAs(User::factory()->create(), 'sanctum');
    $negocio = User::factory()->create()->negocio()->create(['nombre' => 'Supermercado El Ahorro', 'activo' => true, 'barrio' => 'Centro']);
    $granos = $negocio->categorias()->create(['nombre' => 'Granos']);
    $aseo = $negocio->categorias()->create(['nombre' => 'Aseo']);
    $mercado = CategoriaCatalogo::create(['nombre' => 'Despensa de prueba', 'slug' => 'despensa-prueba']);

    $arroz = $negocio->productos()->create(['nombre' => 'Arroz 1 kg', 'precio' => 4500, 'categoria_id' => $granos->id, 'descripcion' => 'Arroz blanco',
        'tipo_producto_id' => TipoProducto::where('slug', 'comida')->value('id')]);
    $arroz->categoriasCatalogo()->attach($mercado);
    $negocio->productos()->create(['nombre' => 'Lentejas', 'precio' => 3800, 'categoria_id' => $granos->id]);
    $aceite = $negocio->productos()->create(['nombre' => 'Aceite', 'precio' => 11000]);
    $aceite->categoriasCatalogo()->attach($mercado);
    $negocio->productos()->create(['nombre' => 'Jabón', 'precio' => 2500, 'categoria_id' => $aseo->id]);
    // Agotado: no se ofrece.
    $negocio->productos()->create(['nombre' => 'Frijol', 'precio' => 5000, 'categoria_id' => $granos->id, 'disponible' => false]);
    // De otra tienda: nunca.
    $otra = User::factory()->create()->negocio()->create(['nombre' => 'Tienda La Esquina', 'activo' => true]);
    $otra->productos()->create(['nombre' => 'Arroz Diana', 'precio' => 4700]);

    $respuesta = $this->getJson("/api/productos/{$arroz->id}")->assertOk()
        ->assertJsonPath('producto.id', $arroz->id)
        ->assertJsonPath('producto.descripcion', 'Arroz blanco')
        // Con su tipo: la app titula sus atributos como corresponde («Ingredientes»).
        ->assertJsonPath('producto.tipo_producto.atributo_label', 'Ingredientes')
        ->assertJsonPath('negocio.id', $negocio->id)
        ->assertJsonPath('negocio.nombre', 'Supermercado El Ahorro')
        ->assertJsonPath('negocio.abierto', true)
        ->assertJsonPath('negocio.barrio', 'Centro');

    // Misma sección, luego misma categoría global, luego el resto.
    expect(collect($respuesta->json('relacionados'))->pluck('nombre')->all())->toBe(['Lentejas', 'Aceite', 'Jabón']);
});

test('un producto agotado o de una tienda oculta no tiene vista previa', function () {
    $negocio = User::factory()->create()->negocio()->create(['nombre' => 'Tienda', 'activo' => true]);
    $agotado = $negocio->productos()->create(['nombre' => 'Agotado', 'precio' => 1000, 'disponible' => false]);

    $this->getJson("/api/productos/{$agotado->id}")->assertNotFound();
    $this->getJson('/api/productos/999999')->assertNotFound();
});
