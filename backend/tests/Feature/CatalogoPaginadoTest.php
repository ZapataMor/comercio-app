<?php

use App\Models\Negocio;
use App\Models\User;
use Spatie\Permission\Models\Role;

// La tienda llega por páginas de 30, ordenada por sección y nombre, y el
// carrito pide solo sus productos.

beforeEach(function () {
    foreach (['administrador', 'usuario', 'domiciliario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
});

/** Tienda con 25 bebidas, 20 comidas y 10 sin sección (55 productos). */
function tiendaGrande(): Negocio
{
    $negocio = User::factory()->create()->negocio()->create(['nombre' => 'Supermercado Grande', 'activo' => true]);
    $bebidas = $negocio->categorias()->create(['nombre' => 'Bebidas']);
    $comidas = $negocio->categorias()->create(['nombre' => 'Comidas']);
    foreach (range(1, 25) as $i) {
        $negocio->productos()->create(['nombre' => sprintf('Bebida %02d', $i), 'precio' => 2000, 'categoria_id' => $bebidas->id]);
    }
    foreach (range(1, 20) as $i) {
        $negocio->productos()->create(['nombre' => sprintf('Comida %02d', $i), 'precio' => 5000, 'categoria_id' => $comidas->id]);
    }
    foreach (range(1, 10) as $i) {
        $negocio->productos()->create(['nombre' => sprintf('Otro %02d', $i), 'precio' => 1000]);
    }
    // Agotado: no cuenta.
    $negocio->productos()->create(['nombre' => 'Agotado', 'precio' => 1000, 'disponible' => false]);

    return $negocio;
}

test('la tienda llega de a 30, por sección y con el total de cada sección', function () {
    $negocio = tiendaGrande();

    $primera = $this->getJson("/api/negocios/{$negocio->id}?por_pagina=30")->assertOk()
        ->assertJsonCount(30, 'productos')
        ->assertJsonPath('productos_paginacion', ['pagina' => 1, 'ultima_pagina' => 2, 'por_pagina' => 30, 'total' => 55])
        ->assertJsonPath('secciones', [
            ['id' => $negocio->categorias()->where('nombre', 'Bebidas')->value('id'), 'nombre' => 'Bebidas', 'cantidad' => 25],
            ['id' => $negocio->categorias()->where('nombre', 'Comidas')->value('id'), 'nombre' => 'Comidas', 'cantidad' => 20],
            ['id' => null, 'nombre' => null, 'cantidad' => 10],
        ]);
    expect($primera->json('productos.0.nombre'))->toBe('Bebida 01');
    expect($primera->json('productos.25.nombre'))->toBe('Comida 01');

    $segunda = $this->getJson("/api/negocios/{$negocio->id}?por_pagina=30&pagina=2")->assertOk()
        ->assertJsonCount(25, 'productos')
        ->assertJsonPath('productos_paginacion.pagina', 2);
    // Las «Sin categoría» van al final.
    expect($segunda->json('productos.24.nombre'))->toBe('Otro 10');
    expect(collect([...$primera->json('productos'), ...$segunda->json('productos')])->pluck('id')->unique())->toHaveCount(55);

    // Refrescar lo que ya se ve: las dos páginas juntas.
    $this->getJson("/api/negocios/{$negocio->id}?por_pagina=30&paginas=2")
        ->assertJsonCount(55, 'productos')->assertJsonPath('productos_paginacion.pagina', 2);
});

test('desde la búsqueda llega hasta la página del producto buscado', function () {
    $negocio = tiendaGrande();
    $buscado = $negocio->productos()->where('nombre', 'Otro 05')->first();

    $this->getJson("/api/negocios/{$negocio->id}?por_pagina=30&producto_id={$buscado->id}")
        ->assertJsonCount(55, 'productos')
        ->assertJsonPath('productos_paginacion.pagina', 2);
});

test('el carrito pide solo sus productos y sin opciones llegan todos como antes', function () {
    $negocio = tiendaGrande();
    $ids = $negocio->productos()->where('disponible', true)->take(3)->pluck('id');
    $agotado = $negocio->productos()->where('disponible', false)->value('id');

    $this->getJson("/api/negocios/{$negocio->id}?ids=".$ids->push($agotado)->join(','))
        ->assertOk()->assertJsonCount(3, 'productos')->assertJsonPath('productos_paginacion', null);
    $this->getJson("/api/negocios/{$negocio->id}?ids=0")->assertOk()->assertJsonCount(0, 'productos')
        ->assertJsonPath('negocio.nombre', 'Supermercado Grande');

    // Versiones anteriores de la app: la tienda entera.
    $this->getJson("/api/negocios/{$negocio->id}")->assertOk()->assertJsonCount(55, 'productos');
});
