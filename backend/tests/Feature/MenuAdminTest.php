<?php

use App\Models\User;
use Spatie\Permission\Models\Role;

// El menú del panel web (App\Support\MenuAdmin): siete entradas y, en la abierta, sus pestañas.

beforeEach(fn () => Role::findOrCreate('administrador', 'web'));

it('el menú del panel agrupa las páginas y muestra las pestañas de la abierta', function () {
    $admin = User::factory()->create();
    $admin->assignRole('administrador');

    $html = $this->actingAs($admin, 'web')->get('/admin/emergencias')->assertOk()->getContent();
    expect(substr_count($html, 'class="admin-nav"'))->toBe(1);
    // Transporte queda abierto, con sus tres pestañas y Emergencias marcada.
    expect($html)->toContain('aria-label="Secciones de Transporte"')
        ->toMatch('#<a href="[^"]*/admin/emergencias"[^>]*class="selected"[^>]*aria-current="page"#')
        ->toContain('Tarifas y sitios')->not->toContain('Secciones de Negocios');
    // Los detalles quedan en su grupo.
    $this->get('/admin/configuracion')->assertSee('Secciones de Pedidos y domicilios', false)->assertSee('Tarifa y barrios');
    $this->get('/admin')->assertDontSee('admin-pestanas', false);
});
