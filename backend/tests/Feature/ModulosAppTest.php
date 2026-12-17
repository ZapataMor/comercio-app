<?php

use App\Models\User;
use App\Support\ModulosApp;
use Spatie\Permission\Models\Role;

function adminModulos(): User
{
    Role::findOrCreate('administrador', 'web');

    return User::factory()->create()->assignRole('administrador');
}

it('todos los módulos nacen encendidos y la app los lee en /api/ajustes', function () {
    $this->getJson('/api/ajustes')->assertOk()->assertJsonPath('modulos', [
        'productos' => true, 'servicios' => true, 'propiedades' => true,
        'empleos' => true, 'transporte' => true, 'actividades' => true,
    ]);
});

it('el administrador apaga módulos desde el panel y la app deja de verlos', function () {
    $cliente = User::factory()->create();
    $this->actingAs($cliente, 'web')->get('/admin/modulos')->assertForbidden();

    $this->actingAs(adminModulos(), 'web')->get('/admin/modulos')->assertOk()->assertSee('Transporte')->assertSee('Actividades');
    $this->put('/admin/modulos', ['activos' => ['productos', 'servicios', 'empleos']])->assertSessionHas('ok');

    expect(ModulosApp::activo('transporte'))->toBeFalse()->and(ModulosApp::activo('productos'))->toBeTrue();
    $this->getJson('/api/ajustes')
        ->assertJsonPath('modulos.transporte', false)
        ->assertJsonPath('modulos.propiedades', false)
        ->assertJsonPath('modulos.empleos', true);
    // Queda en el registro de acciones, en palabras.
    $this->get('/admin/auditoria')->assertOk()->assertSee('apagado');
});

it('no deja apagar todos los módulos ni inventar uno', function () {
    $this->actingAs(adminModulos(), 'web');
    $this->put('/admin/modulos', [])->assertSessionHasErrors('activos');
    $this->put('/admin/modulos', ['activos' => ['casino']])->assertSessionHasErrors('activos.0');
    expect(array_filter(ModulosApp::estado()))->toHaveCount(6);
});
