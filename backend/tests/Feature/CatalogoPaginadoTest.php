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

test('una tienda mixta pagina solo la sección solicitada, también al buscar un servicio', function () {
    $negocio = tiendaGrande();
    foreach (range(1, 23) as $i) {
        $ultimo = $negocio->servicios()->create(['nombre' => sprintf('Servicio %02d', $i), 'descripcion' => 'Descripción']);
    }
    $negocio->servicios()->create(['nombre' => 'Agotado', 'descripcion' => 'No visible', 'disponible' => false]);
    $url = "/api/negocios/{$negocio->id}?por_pagina=10";

    $this->getJson($url.'&seccion=productos')->assertOk()
        ->assertJsonCount(10, 'productos')->assertJsonCount(0, 'servicios')
        ->assertJsonPath('productos_paginacion.total', 55);

    $this->getJson($url.'&seccion=servicios&pagina=2')->assertOk()
        ->assertJsonCount(0, 'productos')->assertJsonPath('secciones', null)
        ->assertJsonCount(10, 'servicios')->assertJsonPath('servicios.0.nombre', 'Servicio 11')
        ->assertJsonPath('servicios_paginacion', ['pagina' => 2, 'ultima_pagina' => 3, 'por_pagina' => 10, 'total' => 23]);

    $this->getJson($url."&seccion=servicios&servicio_id={$ultimo->id}")->assertOk()
        ->assertJsonCount(23, 'servicios')->assertJsonPath('servicios_paginacion.pagina', 3);

    // El cliente anterior sigue recibiendo ambos catálogos.
    $this->getJson($url)->assertOk()->assertJsonCount(10, 'productos')->assertJsonCount(23, 'servicios');
});

test('las tarjetas de explorar mantienen filtros y visibilidad con los datos de la cabecera y sin conteos', function () {
    $this->actingAs(User::factory()->create(), 'sanctum');
    $negocio = tiendaGrande();
    $negocio->forceFill(['activo' => false, 'imagen' => 'negocios/foto.webp'])->save();
    $url = '/api/negocios?vista=tarjetas&seccion=productos';
    $this->getJson($url)->assertOk()->assertJsonCount(1, 'negocios')
        ->assertJsonPath('negocios.0.id', $negocio->id)
        ->assertJsonPath('negocios.0.imagen', '/storage/negocios/foto.webp')
        ->assertJsonPath('negocios.0.abierto', false)
        ->assertJsonPath('negocios.0.estado_texto', 'Cerrado')
        ->assertJsonMissingPath('negocios.0.reputacion')
        ->assertJsonMissingPath('negocios.0.productos')
        ->assertJsonMissingPath('negocios.0.servicios')
        ->assertJsonStructure(['negocios' => [['nombre', 'abre_texto', 'resenas', 'descripcion', 'categorias', 'direccion', 'barrio', 'horario_hoy', 'tiempo_preparacion', 'hace_domicilios']], 'meta' => ['pagina', 'ultima_pagina', 'total']]);
    $this->getJson($url.'&abierto=1')->assertOk()->assertJsonCount(0, 'negocios');
    $negocio->forceFill(['vetado_at' => now()])->save();
    $this->getJson($url)->assertOk()->assertJsonCount(0, 'negocios');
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
