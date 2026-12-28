<?php

use App\Models\ServicioGeneral;
use App\Models\User;
use Spatie\Permission\Models\Role;

// Servicios generales de la sección Servicios de la app: «Servicios más
// pedidos» (cuadrícula) y «Más servicios» (por grupo). Los maneja el admin.

function adminServicios(): User
{
    Role::findOrCreate('administrador', 'web');

    return User::factory()->create()->assignRole('administrador');
}

it('arranca con los más pedidos en Maicao y el resto por grupo, sin cuenta', function () {
    $r = $this->getJson('/api/servicios-generales')->assertOk();

    expect($r->json('destacados'))->toHaveCount(ServicioGeneral::MAX_DESTACADOS)
        ->and($r->json('destacados.0'))->toMatchArray(['nombre' => 'Técnico de aires', 'icono' => 'aire', 'buscar' => 'aire'])
        ->and(collect($r->json('grupos'))->pluck('nombre')->all())->toBe(array_values(ServicioGeneral::GRUPOS))
        ->and(collect($r->json('grupos'))->flatMap(fn ($g) => collect($g['servicios'])->pluck('nombre')))
        ->toContain('Latonería y pintura', 'Arreglo de bicicletas', 'Plomería');
});

it('no muestra los ocultos y busca por el nombre si no hay palabra', function () {
    ServicioGeneral::query()->delete();
    ServicioGeneral::create(['nombre' => 'Tapicería', 'icono' => 'herramientas', 'grupo' => 'hogar', 'destacado' => true]);
    ServicioGeneral::create(['nombre' => 'Joyería', 'icono' => 'estrella', 'grupo' => 'otros', 'activo' => false]);

    $r = $this->getJson('/api/servicios-generales')->assertOk();

    expect($r->json('destacados'))->toBe([['id' => ServicioGeneral::where('nombre', 'Tapicería')->value('id'), 'nombre' => 'Tapicería', 'icono' => 'herramientas', 'buscar' => 'Tapicería']])
        ->and($r->json('grupos'))->toHaveCount(1);
});

it('solo el administrador los agrega, edita y quita, con máximo siete en la cuadrícula', function () {
    $datos = ['nombre' => 'Tapicería', 'icono' => 'herramientas', 'grupo' => 'hogar', 'buscar' => 'tapiceria', 'orden' => 3];
    $this->actingAs(User::factory()->create(), 'web')->get('/admin/servicios')->assertForbidden();

    $admin = adminServicios();
    $this->actingAs($admin, 'web')->get('/admin/servicios')->assertOk()->assertSee('Técnico de aires')->assertSee('Más servicios');
    $this->post('/admin/servicios', ['icono' => 'cohete'] + $datos)->assertSessionHasErrors('icono');
    // Ya hay siete en «más pedidos».
    $this->post('/admin/servicios', ['destacado' => 1] + $datos)->assertSessionHasErrors('destacado');
    $this->flushSession();
    $this->actingAs($admin, 'web')->post('/admin/servicios', $datos)->assertRedirect('/admin/servicios')->assertSessionHas('ok');

    $servicio = ServicioGeneral::where('nombre', 'Tapicería')->sole();
    expect($servicio->destacado)->toBeFalse()->and($servicio->activo)->toBeTrue();
    $this->get("/admin/servicios?editar={$servicio->id}")->assertSee('Editar «Tapicería»', false);

    // Al quitar uno de la cuadrícula queda lugar para otro.
    ServicioGeneral::where('nombre', 'Barbería')->update(['destacado' => false]);
    $this->put("/admin/servicios/{$servicio->id}", ['destacado' => 1, 'activo' => 1] + $datos)->assertSessionHas('ok');
    expect($servicio->fresh()->destacado)->toBeTrue();
    $this->assertDatabaseHas('admin_acciones', ['admin_id' => $admin->id, 'accion' => 'admin.servicios.guardar']);
    expect(collect($this->getJson('/api/servicios-generales')->json('destacados'))->pluck('nombre'))->toContain('Tapicería');

    $this->delete("/admin/servicios/{$servicio->id}")->assertSessionHas('ok');
    expect(ServicioGeneral::where('nombre', 'Tapicería')->exists())->toBeFalse();
});

it('lista en cada sección los servicios que los negocios pusieron ahí, se llame como se llame el negocio', function () {
    $aires = ServicioGeneral::where('nombre', 'Técnico de aires')->sole();
    $electricistas = ServicioGeneral::where('nombre', 'Electricistas')->sole();
    $plomeria = ServicioGeneral::where('nombre', 'Plomería')->sole();
    $dueno = User::factory()->create();
    $negocio = $dueno->negocio()->create(['nombre' => 'Electric Carlos']);
    $ruta = "/api/negocios/{$negocio->id}/servicios";

    // Con fotos la app manda un formulario: la lista va como texto JSON.
    $this->actingAs($dueno, 'sanctum')->post($ruta, [
        'nombre' => 'Mantenimiento de minisplit', 'descripcion' => 'Limpieza y gas', 'secciones' => json_encode([$aires->id, $electricistas->id]),
    ], ['Accept' => 'application/json'])->assertCreated()->assertJsonCount(2, 'servicio.secciones')
        ->assertJsonPath('servicio.secciones.0', ['id' => $electricistas->id, 'nombre' => 'Electricistas']);
    $id = $negocio->servicios()->value('id');

    foreach ([$aires, $electricistas] as $seccion) {
        $this->getJson("/api/servicios-generales/{$seccion->id}/servicios")->assertOk()
            ->assertJsonPath('seccion.nombre', $seccion->nombre)
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('servicios.0.id', $id)
            ->assertJsonPath('servicios.0.negocio.nombre', 'Electric Carlos');
    }
    $this->getJson("/api/servicios-generales/{$plomeria->id}/servicios")->assertOk()->assertJsonCount(0, 'servicios');

    // Una versión anterior de la app no manda las secciones: no se pierden.
    $datos = ['nombre' => 'Mantenimiento de minisplit', 'descripcion' => 'Limpieza'];
    $this->putJson("$ruta/$id", $datos)->assertOk()->assertJsonCount(2, 'servicio.secciones');
    $this->getJson($ruta)->assertOk()->assertJsonCount(2, 'servicios.0.secciones');
    $this->putJson("$ruta/$id", $datos + ['secciones' => [$plomeria->id]])->assertOk()->assertJsonCount(1, 'servicio.secciones');
    $this->putJson("$ruta/$id", $datos + ['secciones' => [999999]])->assertUnprocessable();
    $this->putJson("$ruta/$id", $datos + ['secciones' => ServicioGeneral::limit(6)->pluck('id')->all()])->assertUnprocessable()->assertJsonValidationErrors('secciones');
    $this->getJson("/api/servicios-generales/{$aires->id}/servicios")->assertJsonCount(0, 'servicios');

    // Pausado, o de un negocio que ya no se muestra, no sale.
    $this->putJson("$ruta/$id", $datos + ['disponible' => false])->assertOk();
    $this->getJson("/api/servicios-generales/{$plomeria->id}/servicios")->assertJsonCount(0, 'servicios');
    $this->putJson("$ruta/$id", $datos + ['disponible' => true])->assertOk();
    $negocio->forceFill(['archivado_at' => now()])->save();
    $this->getJson("/api/servicios-generales/{$plomeria->id}/servicios")->assertJsonCount(0, 'servicios');
});

it('suma a la sección los servicios sin sección que traen su palabra, y primero van los abiertos', function () {
    $this->actingAs(User::factory()->create(), 'sanctum');
    $aires = ServicioGeneral::where('nombre', 'Técnico de aires')->sole();
    $barberia = ServicioGeneral::where('nombre', 'Barbería')->sole();
    $dueno = User::factory()->create();
    $cerrado = $dueno->negocio()->create(['nombre' => 'Frío Total', 'activo' => false]);
    $abierto = $dueno->negocio()->create(['nombre' => 'Clima Norte', 'activo' => true]);
    $cerrado->servicios()->create(['nombre' => 'Arreglo de split', 'descripcion' => 'x'])->secciones()->attach($aires);
    $abierto->servicios()->create(['nombre' => 'Instalación de aire acondicionado', 'descripcion' => 'x']);
    // Solo la nombra en la descripción: no es un servicio de aires.
    $abierto->servicios()->create(['nombre' => 'Lavado de sala', 'descripcion' => 'Con aire a presión']);
    // Ya tiene su sección: la palabra «aire» no lo lleva a otra.
    $abierto->servicios()->create(['nombre' => 'Corte al aire libre', 'descripcion' => 'x'])->secciones()->attach($barberia);

    $r = $this->getJson("/api/servicios-generales/{$aires->id}/servicios")->assertOk();
    expect(collect($r->json('servicios'))->pluck('nombre')->all())->toBe(['Instalación de aire acondicionado', 'Arreglo de split']);

    // El tipo del negocio también cuenta: un corte de una barbería.
    $peluqueria = $dueno->negocio()->create(['nombre' => 'El Patrón', 'activo' => true]);
    $peluqueria->tiposNegocio()->attach(App\Models\TipoNegocio::firstOrCreate(['slug' => 'barberia'], ['nombre' => 'Barbería']));
    $peluqueria->servicios()->create(['nombre' => 'Corte y cejas', 'descripcion' => 'x']);
    expect(collect($this->getJson("/api/servicios-generales/{$barberia->id}/servicios")->json('servicios'))->pluck('nombre')->all())
        ->toBe(['Corte al aire libre', 'Corte y cejas']);

    $barberia->update(['activo' => false]);
    $this->getJson("/api/servicios-generales/{$barberia->id}/servicios")->assertNotFound();
});
