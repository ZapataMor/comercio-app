<?php

use App\Models\User;
use App\Support\Telefono\EnviadorCodigos;
use App\Support\Telefono\EnviadorLog;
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

it('con el login cerrado solo entra el celular permitido, por WhatsApp', function () {
    app()->instance(EnviadorCodigos::class, new EnviadorLog);
    config(['vitrina.login_web' => false, 'vitrina.login_web_permitidos' => '3156126318']);
    $admin = adminLoginCerrado();
    $admin->forceFill(['telefono' => '3156126318', 'telefono_verificado_at' => now(), 'pin' => '2468'])->save();
    User::factory()->create()->forceFill(['telefono' => '3001112233', 'telefono_verificado_at' => now(), 'pin' => '2468'])->save();

    // El público sigue viendo «cerrado», con el enlace del administrador.
    $this->get('/login')->assertStatus(503)->assertSee('Soy el administrador');

    // Otro celular, aunque tenga cuenta y clave, no pasa del primer paso.
    $this->get('/login?administrador')->assertOk()->assertSee('solo entra el administrador')
        ->assertDontSee('Código QR')->assertDontSee('usuario y contraseña');
    $this->post('/login/celular', ['telefono' => '3001112233', 'pin' => '2468'])
        ->assertRedirect('/login')->assertSessionHasErrors(['telefono' => 'Por ahora solo el administrador puede entrar.']);
    expect(session('login_celular'))->toBeNull();

    // El administrador: celular + clave + código, y entra a su panel.
    $this->post('/login/celular', ['telefono' => '315 612 6318', 'pin' => '2468'])->assertRedirect('/login')->assertSessionHas('ok');
    $codigo = session('login_celular')['codigo_prueba'];
    $this->get('/login')->assertOk()->assertSee($codigo);
    $this->post('/login/celular/codigo', ['codigo' => $codigo])->assertRedirect();
    $this->assertAuthenticatedAs($admin);

    // QR y usuario/contraseña siguen cerrados.
    $this->getJson('/login/codigo')->assertStatus(503);
});

it('con el login cerrado y sin celulares permitidos no aparece el enlace', function () {
    config(['vitrina.login_web' => false, 'vitrina.login_web_permitidos' => '']);

    $this->get('/login')->assertStatus(503)->assertDontSee('Soy el administrador');
    $this->get('/login?administrador')->assertStatus(503);
});
