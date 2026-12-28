<?php

use App\Models\Actividad;
use App\Models\Empleo;
use App\Models\Negocio;
use App\Models\Propiedad;
use App\Models\ServicioGeneral;
use App\Models\User;

// Sin iniciar sesión se ven fotos, nombres y descripciones, pero no precios, si
// está abierto, horarios, ubicación ni contacto (middleware InformacionLimitada).

/** Una tienda, una casa, una actividad y una vacante con datos fáciles de reconocer. */
function vitrinaLimitada(): Negocio
{
    $dueno = User::factory()->create();
    $negocio = $dueno->negocio()->create([
        'nombre' => 'La Espiga', 'descripcion' => 'Pan fresco', 'activo' => true, 'telefono' => '3009998877',
        'direccion' => 'Calle Secreta 12', 'barrio' => 'Barrio Secreto',
    ]);
    $negocio->forceFill(['imagen' => 'negocios/espiga.jpg', 'lat' => 11.3812345, 'lng' => -72.2412345])->save();
    $negocio->productos()->create(['nombre' => 'Pan', 'descripcion' => 'Recién hecho', 'precio' => 98765])
        ->forceFill(['imagen' => 'productos/pan.jpg', 'extras' => [['nombre' => 'Queso', 'precio' => 98765]]])->save();
    $servicio = $negocio->servicios()->create(['nombre' => 'Instalación de aire', 'descripcion' => 'A domicilio', 'precio' => 98765]);
    $servicio->secciones()->attach(ServicioGeneral::where('nombre', 'Técnico de aires')->sole());
    $contacto = ['contacto_nombre' => 'Persona Secreta', 'contacto_telefono' => '3009998877'];
    $lugar = ['barrio' => 'Barrio Secreto', 'lat' => 11.3812345, 'lng' => -72.2412345];
    $casa = $dueno->propiedades()->make($contacto + $lugar + [
        'tipo' => 'alquiler', 'titulo' => 'Apartamento', 'descripcion' => 'Bonito', 'precio' => 98765, 'direccion' => 'Calle Secreta 12',
    ]);
    $casa->galeria = ['/storage/propiedades/a.jpg'];
    $casa->save();
    $dueno->actividades()->create($contacto + $lugar + [
        'tipo' => 'trote', 'titulo' => 'Trote al amanecer', 'descripcion' => 'Suave', 'dias' => [1, 2, 3, 4, 5, 6, 7], 'hora' => '05:30',
        'lugar' => 'Calle Secreta 12', 'precio' => 98765,
    ]);
    $dueno->empleos()->create($contacto + [
        'area' => 'ventas', 'titulo' => 'Vendedor de mostrador', 'empresa' => 'La Espiga', 'descripcion' => 'Atender', 'jornada' => 'completo',
        'salario' => 98765, 'periodo_pago' => 'mes', 'lugar' => 'Calle Secreta 12', 'barrio' => 'Barrio Secreto', 'vacantes' => 1,
    ]);

    return $negocio;
}

/** Todas las lecturas del catálogo que se ven sin cuenta. */
function rutasLimitadas(Negocio $negocio): array
{
    return [
        '/api/escaparate',
        '/api/negocios',
        '/api/negocios?vista=tarjetas',
        "/api/negocios/{$negocio->id}",
        "/api/negocios/{$negocio->id}?seccion=productos&por_pagina=30",
        "/api/negocios/{$negocio->id}?seccion=servicios&por_pagina=30",
        "/api/negocios/{$negocio->id}/estado",
        '/api/productos?buscar=pan',
        '/api/productos/'.$negocio->productos()->value('id'),
        '/api/servicios-generales/'.ServicioGeneral::where('nombre', 'Técnico de aires')->value('id').'/servicios',
        '/api/propiedades',
        '/api/propiedades/'.Propiedad::value('id'),
        '/api/actividades',
        '/api/actividades/'.Actividad::value('id'),
        '/api/empleos',
        '/api/empleos/'.Empleo::value('id'),
    ];
}

it('sin sesión ninguna lectura del catálogo trae precios, ubicación, contacto ni si está abierto', function () {
    $negocio = vitrinaLimitada();

    foreach (rutasLimitadas($negocio) as $ruta) {
        $cuerpo = $this->getJson($ruta)->assertOk()->getContent();
        foreach (['98765', '98.765', 'Secret', '3009998877', '11.38', '72.24', '"Abierto"', '"abierto":true', '"activo":true'] as $dato) {
            expect(str_contains($cuerpo, $dato))->toBeFalse("{$ruta} muestra {$dato}");
        }
        expect($cuerpo)->toContain('"limitado":true');
    }
});

it('sin sesión se siguen viendo las fotos, los nombres y las descripciones', function () {
    $negocio = vitrinaLimitada();

    $this->getJson("/api/negocios/{$negocio->id}")->assertOk()
        ->assertJsonPath('negocio.nombre', 'La Espiga')
        ->assertJsonPath('negocio.descripcion', 'Pan fresco')
        ->assertJsonPath('negocio.imagen', '/storage/negocios/espiga.jpg')
        ->assertJsonPath('negocio.activo', null)
        ->assertJsonPath('negocio.limitado', true)
        ->assertJsonPath('productos.0.nombre', 'Pan')
        ->assertJsonPath('productos.0.imagen', '/storage/productos/pan.jpg')
        ->assertJsonPath('productos.0.precio', null)
        ->assertJsonPath('productos.0.limitado', true)
        ->assertJsonPath('servicios.0.nombre', 'Instalación de aire');
    $this->getJson('/api/propiedades')->assertJsonPath('propiedades.0.titulo', 'Apartamento')
        ->assertJsonPath('propiedades.0.foto', '/storage/propiedades/a.jpg');
});

it('con la sesión iniciada llega todo, como siempre', function () {
    $negocio = vitrinaLimitada();
    $this->actingAs(User::factory()->create(), 'sanctum');

    foreach (rutasLimitadas($negocio) as $ruta) {
        expect($this->getJson($ruta)->assertOk()->getContent())->not->toContain('"limitado"');
    }
    $this->getJson("/api/negocios/{$negocio->id}")
        ->assertJsonPath('negocio.activo', true)
        ->assertJsonPath('negocio.direccion', 'Calle Secreta 12')
        ->assertJsonPath('productos.0.precio', 98765);
    $this->getJson('/api/negocios/mapa')->assertOk()->assertJsonPath('negocios.0.id', $negocio->id);
});

it('los mapas piden iniciar sesión', function () {
    vitrinaLimitada();

    $this->getJson('/api/negocios/mapa')->assertUnauthorized();
    $this->getJson('/api/propiedades/mapa')->assertUnauthorized();
    $this->getJson('/api/propiedades/'.Propiedad::value('id').'/cercanos')->assertUnauthorized();
});

it('sin sesión ni los filtros, ni el orden, ni la búsqueda revelan lo oculto', function () {
    vitrinaLimitada();
    $cerrado = User::factory()->create()->negocio()->create(['nombre' => 'Almacén Cerrado', 'activo' => false]);
    $cerrado->productos()->create(['nombre' => 'Agua', 'precio' => 1000]);

    // «Solo abiertos» y «hasta $X» no filtran, y los abiertos no van de primeros.
    $this->getJson('/api/negocios?abierto=1')->assertJsonPath('negocios.*.nombre', ['Almacén Cerrado', 'La Espiga']);
    $this->getJson('/api/productos?todos=1&abierto=1')->assertJsonPath('productos.*.nombre', ['Agua', 'Pan']);
    $this->getJson('/api/propiedades?precio_max=1')->assertJsonCount(1, 'propiedades');
    // Buscar por barrio o calle diría dónde queda: solo cuenta el título.
    foreach (['propiedades' => 'apartamento', 'actividades' => 'trote', 'empleos' => 'vendedor'] as $catalogo => $titulo) {
        $this->getJson("/api/{$catalogo}?buscar=secreto")->assertJsonCount(0, $catalogo);
        $this->getJson("/api/{$catalogo}?buscar={$titulo}")->assertJsonCount(1, $catalogo);
    }
});
