<?php

use App\Models\Negocio;
use App\Models\User;
use App\Notifications\NegocioAprobado;
use App\Notifications\NegocioPorAprobar;
use App\Notifications\NegocioRechazado;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

// Cada negocio que crea un usuario queda en revisión hasta que el
// administrador lo aprueba (ver App\Support\AprobacionNegocios).

beforeEach(function () {
    foreach (['administrador', 'usuario', 'domiciliario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
    config(['firebase.projects.app.credentials' => 'fake.json']);
    Notification::fake();
});

function aprobUsuario(string $rol = 'usuario'): User
{
    $user = User::factory()->create();
    $user->assignRole($rol);

    return $user;
}

/** Crea el negocio desde la app, como lo haría el dueño. */
function aprobCrearNegocio(User $dueno, string $nombre = 'Donde Pepe'): Negocio
{
    Sanctum::actingAs($dueno);
    test()->postJson('/api/negocios', [
        'nombre' => $nombre,
        'direccion' => 'Calle 1 #10-20',
        'categorias' => ['Restaurante'],
        'barrio' => 'Centro',
    ])->assertStatus(201)->assertJsonPath('negocio.aprobacion.estado', 'pendiente');

    return Negocio::where('nombre', $nombre)->firstOrFail();
}

test('el negocio que crea un usuario queda en revisión y avisa a los administradores', function () {
    $admin = aprobUsuario('administrador');
    $dueno = aprobUsuario();

    $negocio = aprobCrearNegocio($dueno);

    expect($negocio->aprobado_at)->toBeNull();
    Notification::assertSentTo($admin, NegocioPorAprobar::class);
    Notification::assertNotSentTo($dueno, NegocioPorAprobar::class);
});

test('un negocio en revisión no lo ve el público ni recibe pedidos, pero el dueño sí lo administra', function () {
    $dueno = aprobUsuario();
    $negocio = aprobCrearNegocio($dueno);
    $producto = $negocio->productos()->create(['nombre' => 'Arepa', 'precio' => 5000, 'disponible' => true]);

    // El dueño sube sus productos y ve su negocio con el estado.
    $this->getJson('/api/negocios/mios')
        ->assertOk()
        ->assertJsonPath('negocios.0.aprobacion.estado', 'pendiente');

    // El público (y el mismo dueño como cliente) no lo encuentra.
    $cliente = aprobUsuario();
    Sanctum::actingAs($cliente);
    $this->getJson('/api/negocios')->assertOk()->assertJsonMissing(['nombre' => 'Donde Pepe']);
    $this->getJson("/api/negocios/{$negocio->id}")->assertNotFound();
    $this->getJson('/api/productos?q=Arepa')->assertOk()->assertJsonMissing(['nombre' => 'Arepa']);

    $this->postJson('/api/pedidos', [
        'negocio_id' => $negocio->id,
        'items' => [['producto_id' => $producto->id, 'cantidad' => 1]],
        'metodo_pago' => 'efectivo',
        'direccion_entrega' => 'Calle 2 #3-4',
        'telefono_contacto' => '3001234567',
    ])->assertStatus(422);
});

test('el administrador ve los negocios por aprobar y al aprobarlo sale al público', function () {
    $admin = aprobUsuario('administrador');
    $dueno = aprobUsuario();
    $negocio = aprobCrearNegocio($dueno);

    Sanctum::actingAs($admin);
    $this->getJson('/api/admin/stats')->assertOk()->assertJsonPath('negocios_por_aprobar', 1);
    $this->getJson('/api/admin/negocios?aprobacion=pendiente')
        ->assertOk()
        ->assertJsonPath('por_aprobar', 1)
        ->assertJsonPath('negocios.0.id', $negocio->id)
        ->assertJsonPath('negocios.0.aprobacion', 'pendiente');

    $this->putJson("/api/admin/negocios/{$negocio->id}/aprobar")->assertOk();
    $this->putJson("/api/admin/negocios/{$negocio->id}/aprobar")->assertStatus(409);

    expect($negocio->fresh()->aprobado_por)->toBe($admin->id);
    Notification::assertSentTo($dueno, NegocioAprobado::class);
    $this->getJson('/api/admin/negocios?aprobacion=pendiente')->assertJsonPath('por_aprobar', 0);

    Sanctum::actingAs(aprobUsuario());
    $this->getJson("/api/negocios/{$negocio->id}")->assertOk();
});

test('al rechazarlo el dueño recibe el motivo, corrige y pide otra revisión', function () {
    $admin = aprobUsuario('administrador');
    $dueno = aprobUsuario();
    $negocio = aprobCrearNegocio($dueno);

    Sanctum::actingAs($admin);
    $this->putJson("/api/admin/negocios/{$negocio->id}/rechazar", ['motivo' => ''])
        ->assertStatus(422)->assertJsonValidationErrors('motivo');
    $this->putJson("/api/admin/negocios/{$negocio->id}/rechazar", ['motivo' => 'Sube fotos reales de los productos.'])
        ->assertOk();
    Notification::assertSentTo($dueno, NegocioRechazado::class);

    Sanctum::actingAs($dueno);
    $this->getJson('/api/negocios/mios')
        ->assertJsonPath('negocios.0.aprobacion.estado', 'rechazado')
        ->assertJsonPath('negocios.0.aprobacion.motivo', 'Sube fotos reales de los productos.');

    Notification::fake();
    $this->postJson("/api/negocios/{$negocio->id}/revision")->assertOk();
    $this->postJson("/api/negocios/{$negocio->id}/revision")->assertStatus(409);
    Notification::assertSentTo($admin, NegocioPorAprobar::class);
    expect($negocio->fresh()->estadoAprobacion())->toBe('pendiente');
});

test('solo el administrador aprueba, y solo quien administra el negocio pide revisión', function () {
    $dueno = aprobUsuario();
    $negocio = aprobCrearNegocio($dueno);
    $negocio->forceFill(['rechazado_at' => now(), 'rechazo_motivo' => 'Falta la dirección'])->save();

    Sanctum::actingAs(aprobUsuario());
    $this->putJson("/api/admin/negocios/{$negocio->id}/aprobar")->assertForbidden();
    $this->postJson("/api/negocios/{$negocio->id}/revision")->assertForbidden();

    expect($negocio->fresh()->aprobado_at)->toBeNull();
});

test('un negocio ya publicado no se puede rechazar', function () {
    Sanctum::actingAs(aprobUsuario('administrador'));
    $negocio = aprobUsuario()->negocio()->create(['nombre' => 'Viejo']);

    $this->putJson("/api/admin/negocios/{$negocio->id}/rechazar", ['motivo' => 'No me gusta el nombre'])
        ->assertStatus(409);
});

test('en el panel web el administrador ve los negocios por revisar, los aprueba o pide corrección', function () {
    $admin = aprobUsuario('administrador');
    $nuevo = aprobCrearNegocio(aprobUsuario(), 'Panadería Nueva');
    $otro = aprobCrearNegocio(aprobUsuario(), 'Ferretería Nueva');

    $this->actingAs($admin, 'web');
    auth()->shouldUse('web');
    $this->get('/admin')->assertOk()->assertSee('2 negocios nuevos esperan');
    $this->get('/admin/negocios')->assertOk()->assertSee('Por revisar (2)')->assertSee('Panadería Nueva');
    $this->get('/admin/negocios/'.$nuevo->id)->assertOk()->assertSee('En revisión.');

    $this->from('/admin/negocios')->post('/admin/acciones/aprobar-negocio/'.$nuevo->id)
        ->assertRedirect('/admin/negocios')->assertSessionHas('ok');
    expect($nuevo->fresh()->aprobado_at)->not->toBeNull();

    // Doble clic u otro administrador: avisa en vez de romper la página.
    $this->from('/admin/negocios')->post('/admin/acciones/aprobar-negocio/'.$nuevo->id)
        ->assertRedirect('/admin/negocios')->assertSessionHas('error');

    $this->from('/admin/negocios')->post('/admin/acciones/rechazar-negocio/'.$otro->id, ['motivo' => 'Falta la foto del local.'])
        ->assertSessionHas('ok');
    expect($otro->fresh()->rechazo_motivo)->toBe('Falta la foto del local.');
    $this->get('/admin/negocios')->assertSee('Por revisar (0)')->assertSee('Esperando corrección');
});
