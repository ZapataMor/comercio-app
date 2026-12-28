<?php

use App\Models\Pedido;
use App\Models\RegistroDomiciliario;
use App\Models\User;
use App\Notifications\AvisoDomiciliario;
use App\Support\EliminarCuenta;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

// Para ser domiciliario se manda la placa, las fotos del vehículo, la cara y
// la cédula, y el administrador lo aprueba a mano en la web.

beforeEach(function () {
    foreach (['administrador', 'usuario', 'domiciliario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
    config(['firebase.projects.app.credentials' => 'fake.json']);
    Notification::fake();
    Storage::fake('local');
});

function personaRegistro(string $tipo = 'usuario', array $datos = []): User
{
    $user = User::factory()->create($datos + ['name' => 'Ana', 'apellidos' => 'Pérez', 'telefono' => '3001234567']);
    $user->syncRoles(User::rolesDelTipo($tipo));

    return $user;
}

function datosDomiciliario(array $cambios = []): array
{
    $fotos = [];
    foreach (array_keys(RegistroDomiciliario::FOTOS) as $foto) {
        $fotos['foto_'.$foto] = UploadedFile::fake()->image($foto.'.jpg', 600, 400);
    }

    return $cambios + ['placa' => 'abc-12d'] + $fotos;
}

function enviarRegistro(User $user): RegistroDomiciliario
{
    Sanctum::actingAs($user);
    test()->postJson('/api/perfil/domiciliario', datosDomiciliario())->assertOk();

    return $user->registroDomiciliario()->firstOrFail();
}

test('pide la placa y las siete fotos', function () {
    Sanctum::actingAs(personaRegistro());
    $campos = array_map(fn ($f) => 'foto_'.$f, array_keys(RegistroDomiciliario::FOTOS));

    $this->postJson('/api/perfil/domiciliario')->assertStatus(422)->assertJsonValidationErrors(['placa', ...$campos]);
    foreach ($campos as $campo) {
        $datos = datosDomiciliario();
        unset($datos[$campo]);
        $this->postJson('/api/perfil/domiciliario', $datos)->assertStatus(422)->assertJsonValidationErrors([$campo]);
    }
    $this->postJson('/api/perfil/domiciliario', datosDomiciliario(['placa' => 'AB1']))->assertJsonValidationErrors(['placa']);
    expect(RegistroDomiciliario::count())->toBe(0)->and(Storage::disk('local')->allFiles())->toBe([]);
});

test('sigue siendo cliente hasta que el administrador lo aprueba en la web', function () {
    $admin = personaRegistro('administrador');
    $ana = personaRegistro();
    $registro = enviarRegistro($ana);

    expect($registro)->placa->toBe('ABC12D')->estado()->toBe('pendiente');
    expect($ana->fresh()->hasRole('domiciliario'))->toBeFalse();
    $this->getJson('/api/domiciliario/disponibles')->assertForbidden();
    $this->getJson('/api/perfil/domiciliario')->assertJsonPath('registro.estado', 'pendiente')->assertJsonPath('user.registro_domiciliario', 'pendiente');
    Notification::assertSentTo($admin, AvisoDomiciliario::class, fn ($n) => $n->tipo === 'domiciliario_por_aprobar');

    $this->actingAs($admin, 'web')->get('/admin/domiciliarios')->assertOk()
        ->assertSee('Ana Pérez')->assertSee('ABC12D')->assertSee('Cédula por detrás')->assertSee('Vehículo por un lado');
    $this->post("/admin/acciones/aprobar-domiciliario/{$registro->id}")->assertSessionHas('ok');

    expect($ana->fresh()->hasAllRoles(['usuario', 'domiciliario']))->toBeTrue()
        ->and($registro->fresh())->estado()->toBe('aprobado')->aprobado_por->toBe($admin->id);
    Notification::assertSentTo($ana, AvisoDomiciliario::class, fn ($n) => $n->tipo === 'domiciliario_aprobacion');
    $this->post("/admin/acciones/aprobar-domiciliario/{$registro->id}")->assertSessionHas('error');

    Sanctum::actingAs($ana->fresh());
    $this->getJson('/api/domiciliario/disponibles')->assertOk();
    $this->postJson('/api/perfil/domiciliario', datosDomiciliario())->assertStatus(409);
});

test('le piden corregir, cambia solo una foto y vuelve a la lista', function () {
    $admin = personaRegistro('administrador');
    $ana = personaRegistro();
    $registro = enviarRegistro($ana);

    $this->actingAs($admin, 'web')->post("/admin/acciones/rechazar-domiciliario/{$registro->id}")->assertSessionHasErrors('motivo');
    $this->post("/admin/acciones/rechazar-domiciliario/{$registro->id}", ['motivo' => 'Sales con gorra'])->assertSessionHas('ok');
    // Sin corregir no se puede aprobar.
    $this->post("/admin/acciones/aprobar-domiciliario/{$registro->id}")->assertSessionHas('error');

    Sanctum::actingAs($ana->fresh());
    $this->getJson('/api/perfil/domiciliario')->assertJsonPath('registro.estado', 'rechazado')->assertJsonPath('registro.motivo', 'Sales con gorra');
    $antes = $registro->fresh()->rutasFotos();
    $this->postJson('/api/perfil/domiciliario', ['placa' => 'ABC12D', 'foto_persona' => UploadedFile::fake()->image('cara2.jpg', 500, 500)])
        ->assertOk()->assertJsonPath('registro.estado', 'pendiente')->assertJsonPath('registro.motivo', null);
    expect(array_diff($antes, $registro->fresh()->rutasFotos()))->toHaveCount(1)
        ->and(Storage::disk('local')->files('domiciliarios'))->toHaveCount(7);
});

test('quitar el permiso lo deja solo como cliente, salvo con una entrega en curso', function () {
    $admin = personaRegistro('administrador');
    $ana = personaRegistro();
    $registro = enviarRegistro($ana);
    $this->actingAs($admin, 'web')->post("/admin/acciones/aprobar-domiciliario/{$registro->id}");
    $ana->forceFill(['en_turno' => true])->save();
    $dueno = personaRegistro();
    $pedido = $dueno->negocio()->create(['nombre' => 'Tienda', 'activo' => true])->pedidos()->create([
        'user_id' => $dueno->id, 'domiciliario_id' => $ana->id, 'estado' => 'tomado', 'subtotal' => 3000, 'total' => 3000,
        'metodo_pago' => 'efectivo', 'direccion_entrega' => 'Calle 5', 'telefono_contacto' => '3001234567',
    ]);

    $this->post("/admin/acciones/rechazar-domiciliario/{$registro->id}", ['motivo' => 'Cambió de moto'])->assertSessionHas('error');
    expect($ana->fresh()->hasRole('domiciliario'))->toBeTrue();
    Pedido::whereKey($pedido->id)->update(['estado' => 'entregado']);
    $this->post("/admin/acciones/rechazar-domiciliario/{$registro->id}", ['motivo' => 'Cambió de moto'])->assertSessionHas('ok');
    expect($ana->fresh())->hasRole('domiciliario')->toBeFalse()->hasRole('usuario')->toBeTrue()->en_turno->toBeFalsy();
});

test('cambiar el tipo de cuenta en Usuarios deja el registro igual que el rol', function () {
    $admin = personaRegistro('administrador');
    $ana = personaRegistro();
    $registro = enviarRegistro($ana);

    $this->actingAs($admin, 'web')->put("/admin/usuarios/{$ana->id}/rol", ['rol' => 'domiciliario', 'motivo' => 'Lo conozco'])->assertSessionHas('ok');
    expect($registro->fresh()->estado())->toBe('aprobado');
    $this->put("/admin/usuarios/{$ana->id}/rol", ['rol' => 'usuario', 'motivo' => 'Se retiró'])->assertSessionHas('ok');
    expect($registro->fresh()->estado())->toBe('rechazado');
});

test('las fotos solo se ven con el enlace firmado y solo el administrador revisa', function () {
    $ana = personaRegistro();
    $registro = enviarRegistro($ana);
    $url = $this->getJson('/api/perfil/domiciliario')->json('registro.fotos.cedula_frente');

    $this->get($url)->assertOk();
    $this->get(strtok($url, '?'))->assertForbidden();
    $this->get(str_replace('cedula_frente', 'cedula_atras', $url))->assertForbidden();
    $this->actingAs($ana, 'web')->get('/admin/domiciliarios')->assertForbidden();
    $this->post("/admin/acciones/aprobar-domiciliario/{$registro->id}")->assertForbidden();
});

test('al retirar la solicitud o eliminar la cuenta se borran sus fotos', function () {
    $ana = personaRegistro();
    enviarRegistro($ana);
    $this->deleteJson('/api/perfil/domiciliario')->assertOk();
    expect(RegistroDomiciliario::count())->toBe(0)->and(Storage::disk('local')->allFiles())->toBe([]);
    $this->deleteJson('/api/perfil/domiciliario')->assertStatus(409);

    enviarRegistro($ana);
    EliminarCuenta::ejecutar($ana);
    expect(RegistroDomiciliario::count())->toBe(0)->and(Storage::disk('local')->allFiles())->toBe([]);
});
