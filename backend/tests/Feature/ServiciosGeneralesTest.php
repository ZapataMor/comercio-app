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
