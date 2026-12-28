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

it('con un módulo apagado la API no deja verlo ni empezar algo nuevo', function () {
    ModulosApp::guardar(['productos', 'servicios']);
    $u = User::factory()->create();

    foreach (['/api/propiedades', '/api/empleos', '/api/actividades', '/api/viajes/destinos'] as $ruta) {
        $this->getJson($ruta)->assertForbidden()->assertJsonPath('codigo', 'modulo_apagado');
    }
    $this->actingAs($u, 'sanctum');
    $this->getJson('/api/propiedades/mapa')->assertForbidden()->assertJsonPath('codigo', 'modulo_apagado');
    $this->postJson('/api/propiedades', [])->assertForbidden()->assertJsonPath('modulo', 'propiedades');
    $this->postJson('/api/empleos', [])->assertForbidden()->assertJsonPath('modulo', 'empleos');
    $this->postJson('/api/actividades', [])->assertForbidden()->assertJsonPath('modulo', 'actividades');
    $this->postJson('/api/viajes', [])->assertForbidden()->assertJsonPath('message', 'Transporte no está disponible por ahora en Vitrina.');
    $this->postJson('/api/viajes/cotizar', [])->assertForbidden();
    // Lo propio sigue a la mano (para editarlo o borrarlo).
    $this->getJson('/api/propiedades/mias')->assertOk();
    $this->getJson('/api/empleos/postulaciones')->assertOk();
    // Lo encendido no cambia.
    $this->getJson('/api/negocios')->assertOk();
});

it('apagar Productos o Servicios frena los pedidos, las consultas y las citas nuevas', function () {
    ModulosApp::guardar(['propiedades']);
    $u = User::factory()->create();
    $negocio = User::factory()->create()->negocio()->create(['nombre' => 'Barbería Tito']);
    $this->actingAs($u, 'sanctum');

    $this->getJson('/api/productos?q=pan')->assertForbidden();
    $this->postJson('/api/pedidos', [])->assertForbidden()->assertJsonPath('modulo', 'productos');
    $this->postJson('/api/solicitudes', [])->assertForbidden();
    $this->postJson("/api/negocios/{$negocio->id}/solicitudes-cita", [])->assertForbidden()->assertJsonPath('modulo', 'servicios');
    // Los pedidos que ya tenía se siguen viendo.
    $this->getJson('/api/pedidos')->assertOk();
});
