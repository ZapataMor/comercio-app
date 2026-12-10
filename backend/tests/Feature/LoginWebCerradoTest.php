<?php

use App\Models\User;
use Spatie\Permission\Models\Role;

// Interruptor VITRINA_LOGIN_WEB: con el login web cerrado nadie nuevo entra
// a los paneles por /login, pero el login no se borra y vuelve al encenderlo.

function adminLoginCerrado(): User
{
    Role::findOrCreate('administrador', 'web');

    return User::factory()->create(['username' => 'jefe', 'password' => 'secreta123'])->assignRole('administrador');
}

it('con el login cerrado /login avisa y no deja entrar ni al administrador', function () {
    config(['vitrina.login_web' => false]);
    adminLoginCerrado();

    $this->get('/login')->assertStatus(503)->assertSee('El inicio de sesión está cerrado por ahora');
    $this->getJson('/login/codigo')->assertStatus(503);
    $this->getJson('/login/estado')->assertStatus(503);
    $this->post('/login/celular', ['telefono' => '3001234567', 'pin' => '1920'])->assertRedirect('/login');
    $this->post('/login', ['username' => 'jefe', 'password' => 'secreta123'])->assertRedirect('/login');
    $this->assertGuest();

    $this->get('/')->assertOk()->assertDontSee('Iniciar sesión')->assertDontSee('Pagar mi membresía');
    $this->get('/planes')->assertOk()->assertDontSee('Inicia sesión para pagar');
});

it('con el login abierto todo sigue igual', function () {
    adminLoginCerrado();

    $this->get('/login')->assertOk();
    $this->get('/')->assertSee('Iniciar sesión');
    $this->post('/login', ['username' => 'jefe', 'password' => 'secreta123']);
    $this->assertAuthenticated();
});
