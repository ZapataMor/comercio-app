<?php

use App\Models\LugarReferencia;
use App\Models\Propiedad;
use App\Models\TipoNegocio;
use App\Models\User;
use App\Support\LugaresCercanos;
use Spatie\Permission\Models\Role;

// «¿Qué hay cerca?» en el mapa de propiedades: lugares que pone el
// administrador (D1, ARA, gasolineras…) y negocios de Vitrina a menos de 5 cuadras.

function casaCercanos(array $cambios = []): Propiedad
{
    $propiedad = User::factory()->create()->propiedades()->make($cambios + [
        'tipo' => 'venta', 'titulo' => 'Casa en el centro', 'descripcion' => 'Casa amplia.', 'precio' => 200000000,
        'direccion' => 'Calle 12 # 10-20', 'barrio' => 'Centro', 'lat' => 11.3826, 'lng' => -72.2432,
        'contacto_nombre' => 'Ana', 'contacto_telefono' => '3001234567',
    ]);
    $propiedad->galeria = ['/storage/propiedades/demo.jpg'];
    $propiedad->save();

    return $propiedad;
}

function adminLugares(): User
{
    Role::findOrCreate('administrador', 'web');

    return User::factory()->create()->assignRole('administrador');
}

it('trae los lugares y negocios a menos de 5 cuadras, del más cercano al más lejano', function () {
    $this->actingAs(User::factory()->create(), 'sanctum');
    $casa = casaCercanos();
    // 0,001° de latitud ≈ 111 m.
    LugarReferencia::create(['nombre' => 'Gasolinera Terpel', 'categoria' => 'gasolinera', 'lat' => 11.3866, 'lng' => -72.2432]);
    LugarReferencia::create(['nombre' => 'D1 Calle 12', 'categoria' => 'supermercado', 'lat' => 11.3835, 'lng' => -72.2432]);
    LugarReferencia::create(['nombre' => 'Olímpica lejos', 'categoria' => 'supermercado', 'lat' => 11.3926, 'lng' => -72.2432]);
    LugarReferencia::create(['nombre' => 'ARA oculto', 'categoria' => 'supermercado', 'lat' => 11.3827, 'lng' => -72.2432, 'activo' => false]);

    $negocio = User::factory()->create()->negocio()->create(['nombre' => 'Barbería El Corte', 'activo' => true]);
    $negocio->forceFill(['lat' => 11.3806, 'lng' => -72.2432, 'aprobado_at' => now()])->save();
    $negocio->tiposNegocio()->attach(TipoNegocio::firstOrCreate(['slug' => 'barberia'], ['nombre' => 'Barbería'])->id);
    $vetado = User::factory()->create()->negocio()->create(['nombre' => 'Vetado', 'activo' => true]);
    $vetado->forceFill(['lat' => 11.3826, 'lng' => -72.2433, 'aprobado_at' => now(), 'vetado_at' => now()])->save();

    $res = $this->getJson("/api/propiedades/{$casa->id}/cercanos")->assertOk()
        ->assertJsonPath('metros_cuadra', 100)
        ->assertJsonPath('max_cuadras', 5);

    expect(collect($res->json('lugares'))->pluck('nombre')->all())->toBe(['D1 Calle 12', 'Barbería El Corte', 'Gasolinera Terpel']);
    $res->assertJsonPath('lugares.0.origen', 'referencia')
        ->assertJsonPath('lugares.0.categoria_texto', 'Supermercado')
        ->assertJsonPath('lugares.1.origen', 'negocio')
        ->assertJsonPath('lugares.1.id', $negocio->id)
        ->assertJsonPath('lugares.1.categoria', 'peluqueria')
        ->assertJsonPath('lugares.1.detalle', 'Barbería');
    expect($res->json('lugares.0.distancia_m'))->toBeBetween(95, 105)
        ->and($res->json('lugares.2.distancia_m'))->toBeBetween(440, 450);
});

it('pone cada negocio en su categoría por el nombre de su tipo', function () {
    expect(LugaresCercanos::grupoDeNegocio(['Supermercado', 'Minimercado']))->toBe('supermercado')
        ->and(LugaresCercanos::grupoDeNegocio(['Droguería']))->toBe('salud')
        ->and(LugaresCercanos::grupoDeNegocio(['Repuestos', 'Taller de motos']))->toBe('llanteria')
        ->and(LugaresCercanos::grupoDeNegocio(['Barbería']))->toBe('peluqueria')
        ->and(LugaresCercanos::grupoDeNegocio(['Bar']))->toBe('comida')
        ->and(LugaresCercanos::grupoDeNegocio(['Ropa']))->toBe('otro');
});

it('una propiedad oculta no muestra sus alrededores', function () {
    $this->actingAs(User::factory()->create(), 'sanctum');
    $casa = casaCercanos(['disponible' => false]);

    $this->getJson("/api/propiedades/{$casa->id}/cercanos")->assertNotFound();
});

it('solo el administrador agrega, edita y quita lugares desde el panel', function () {
    $datos = ['nombre' => 'D1 Calle 15', 'categoria' => 'supermercado', 'direccion' => 'Calle 15 # 12-30', 'lat' => 11.38, 'lng' => -72.24];
    $this->actingAs(User::factory()->create(), 'web')->get('/admin/lugares')->assertForbidden();

    $admin = adminLugares();
    $this->actingAs($admin, 'web')->get('/admin/lugares')->assertOk()->assertSee('Todavía no hay lugares');
    $this->post('/admin/lugares', ['lat' => 4.6] + $datos)->assertSessionHasErrors('lat');
    $this->post('/admin/lugares', ['categoria' => 'casino'] + $datos)->assertSessionHasErrors('categoria');
    $this->flushSession();
    $this->actingAs($admin, 'web')->post('/admin/lugares', $datos)->assertRedirect('/admin/lugares')->assertSessionHas('ok');

    $lugar = LugarReferencia::sole();
    expect($lugar->nombre)->toBe('D1 Calle 15')->and($lugar->activo)->toBeTrue();
    $this->get('/admin/lugares')->assertSee('D1 Calle 15');
    $this->get("/admin/lugares?editar={$lugar->id}")->assertSee('Editar «D1 Calle 15»', false);

    $this->put("/admin/lugares/{$lugar->id}", ['nombre' => 'D1 La 15', 'activo' => 0] + $datos)->assertSessionHas('ok');
    expect($lugar->fresh())->nombre->toBe('D1 La 15')->activo->toBeFalse();
    $this->assertDatabaseHas('admin_acciones', ['admin_id' => $admin->id, 'accion' => 'admin.lugares.guardar']);

    $this->delete("/admin/lugares/{$lugar->id}")->assertSessionHas('ok');
    expect(LugarReferencia::count())->toBe(0);
});
