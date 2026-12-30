<?php

use App\Models\User;
use App\Models\TipoNegocio;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

beforeEach(function () {
    foreach (['administrador', 'usuario', 'domiciliario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
});

function clienteCatalogo(): User
{
    $user = User::factory()->create();
    $user->assignRole('usuario');
    Sanctum::actingAs($user);

    return $user;
}

function crearNegocios(int $cantidad, bool $activo = true): void
{
    User::factory($cantidad)->create()->each(
        fn ($u, $i) => $u->negocio()->create([
            'nombre' => sprintf('Negocio %03d', $i),
            'activo' => $activo,
        ])
    );
}

test('el estado de un negocio trae si está abierto, sin el catálogo', function () {
    clienteCatalogo();
    $negocio = User::factory()->create()->negocio()->create(['nombre' => 'La Espiga', 'activo' => true]);
    $negocio->productos()->create(['nombre' => 'Pan', 'precio' => 2000]);

    $this->getJson("/api/negocios/{$negocio->id}/estado")
        ->assertOk()
        ->assertExactJson(['activo' => true, 'horario_hoy' => null, 'abre_texto' => null, 'estado_texto' => 'Abierto', 'acepta_transferencia' => false]);

    $negocio->forceFill(['activo' => false])->save();

    $this->getJson("/api/negocios/{$negocio->id}/estado")->assertJsonPath('activo', false);
});

test('el estado no muestra negocios vetados ni archivados', function (string $columna) {
    clienteCatalogo();
    $negocio = User::factory()->create()->negocio()->create(['nombre' => 'La Espiga', 'activo' => true]);
    $negocio->forceFill([$columna => now()])->save();

    $this->getJson("/api/negocios/{$negocio->id}/estado")->assertNotFound();
})->with(['vetado_at', 'archivado_at']);

test('sin cuenta se explora el catálogo pero no se pide', function () {
    $negocio = User::factory()->create()->negocio()->create(['nombre' => 'La Espiga', 'activo' => true]);
    $producto = $negocio->productos()->create(['nombre' => 'Pan', 'precio' => 2000]);

    $this->getJson('/api/negocios')->assertOk()->assertJsonPath('negocios.0.nombre', 'La Espiga');
    $this->getJson('/api/tipos-negocio')->assertOk();
    $this->getJson('/api/categorias-catalogo')->assertOk();
    $this->getJson("/api/negocios/{$negocio->id}")->assertOk()->assertJsonPath('productos.0.nombre', 'Pan');
    $this->getJson("/api/negocios/{$negocio->id}/estado")->assertOk()->assertJsonPath('activo', null);
    $this->getJson("/api/negocios/{$negocio->id}/resenas")->assertOk()->assertJsonPath('resumen.total', 0);
    $this->getJson('/api/ajustes')->assertOk()->assertJsonStructure(['tarifa_domicilio']);

    // El mapa, pedir, guardar el carrito, contar la visita o ver lo propio piden cuenta.
    $this->getJson('/api/negocios/mapa')->assertUnauthorized();
    $this->postJson('/api/pedidos', ['negocio_id' => $negocio->id, 'items' => [['producto_id' => $producto->id, 'cantidad' => 1]]])
        ->assertUnauthorized();
    $this->postJson("/api/negocios/{$negocio->id}/visita")->assertUnauthorized();
    $this->getJson("/api/negocios/{$negocio->id}/recetas-preferidas")->assertUnauthorized();
    $this->getJson('/api/negocios/mios')->assertUnauthorized();
});

test('sin cuenta el catálogo tiene su propio límite por IP', function () {
    for ($i = 0; $i < 300; $i++) {
        $this->getJson('/api/tipos-negocio')->assertOk();
    }
    $this->getJson('/api/tipos-negocio')->assertStatus(429);
});

test('el listado incluye todos los negocios, abiertos y cerrados', function () {
    clienteCatalogo();

    $dueno = User::factory()->create();
    $abierto = $dueno->negocio()->create(['nombre' => 'Abierto SA', 'activo' => true, 'categoria' => 'Restaurante']);
    $abierto->tiposNegocio()->attach(TipoNegocio::firstOrCreate(['slug' => 'restaurante'], ['nombre' => 'Restaurante'])->id);

    $otroDueno = User::factory()->create();
    $otroDueno->negocio()->create(['nombre' => 'Cerrado SA', 'activo' => false]);

    $resp = $this->getJson('/api/negocios')->assertOk();

    $negocios = collect($resp->json('negocios'));
    expect($negocios)->toHaveCount(2);

    expect($negocios->pluck('nombre')->all())->toBe(['Abierto SA', 'Cerrado SA']);
    expect($negocios->firstWhere('nombre', 'Abierto SA')['abierto'])->toBeTrue();
    expect($negocios->firstWhere('nombre', 'Abierto SA')['categoria'])->toBe('Restaurante');
    expect($negocios->firstWhere('nombre', 'Abierto SA')['categorias'])->toBe(['Restaurante']);
    expect($negocios->firstWhere('nombre', 'Cerrado SA')['abierto'])->toBeFalse();
});

test('lista los tipos de negocio disponibles para filtrar', function () {
    clienteCatalogo();

    $dueno = User::factory()->create();
    $negocio = $dueno->negocio()->create(['nombre' => 'Pan Dorado', 'activo' => true]);
    $panaderia = TipoNegocio::firstOrCreate(['slug' => 'panaderia'], ['nombre' => 'Panadería']);
    $negocio->tiposNegocio()->attach($panaderia->id);

    $this->getJson('/api/tipos-negocio')
        ->assertOk()
        ->assertJsonPath('categorias.0.nombre', 'Panadería');
});

test('se pueden filtrar negocios por tipo de negocio', function () {
    clienteCatalogo();

    $panaderia = TipoNegocio::firstOrCreate(['slug' => 'panaderia'], ['nombre' => 'Panadería']);
    $ferreteria = TipoNegocio::firstOrCreate(['slug' => 'ferreteria'], ['nombre' => 'Ferretería']);

    $duenoPan = User::factory()->create();
    $negocioPan = $duenoPan->negocio()->create(['nombre' => 'Pan Dorado', 'activo' => true]);
    $negocioPan->tiposNegocio()->attach($panaderia->id);

    $duenoFerre = User::factory()->create();
    $negocioFerre = $duenoFerre->negocio()->create(['nombre' => 'El Tornillo', 'activo' => true]);
    $negocioFerre->tiposNegocio()->attach($ferreteria->id);

    $resp = $this->getJson("/api/negocios?tipo_negocio_id={$panaderia->id}")
        ->assertOk();

    expect($resp->json('negocios'))->toHaveCount(1);
    expect($resp->json('negocios.0.nombre'))->toBe('Pan Dorado');
});

test('el listado se pagina de 50 en 50', function () {
    clienteCatalogo();

    crearNegocios(55);

    $pagina1 = $this->getJson('/api/negocios')->assertOk();
    expect($pagina1->json('negocios'))->toHaveCount(50);
    expect($pagina1->json('meta'))->toBe([
        'pagina' => 1,
        'ultima_pagina' => 2,
        'total' => 55,
    ]);

    $pagina2 = $this->getJson('/api/negocios?page=2')->assertOk();
    expect($pagina2->json('negocios'))->toHaveCount(5);
    expect($pagina2->json('meta.pagina'))->toBe(2);

    $ids = collect($pagina1->json('negocios'))
        ->merge($pagina2->json('negocios'))
        ->pluck('id');
    expect($ids->unique())->toHaveCount(55);
});

test('el catalogo de un negocio cerrado sigue visible con estado cerrado', function () {
    clienteCatalogo();

    $dueno = User::factory()->create();
    $negocio = $dueno->negocio()->create(['nombre' => 'Tienda Cerrada', 'activo' => false]);
    $negocio->productos()->create(['nombre' => 'Arepa', 'precio' => 2000]);

    $resp = $this->getJson("/api/negocios/{$negocio->id}")->assertOk();

    expect($resp->json('negocio.nombre'))->toBe('Tienda Cerrada');
    expect($resp->json('negocio.activo'))->toBeFalse();
    expect($resp->json('productos.0.nombre'))->toBe('Arepa');
});
