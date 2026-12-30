<?php

use App\Models\Empleo;
use App\Models\User;
use App\Notifications\AvisoEmpleo;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

// Empleos: vacantes de trabajo que publica una persona o un negocio que administra.

function datosEmpleo(array $cambios = []): array
{
    return $cambios + [
        'area' => 'ventas',
        'titulo' => 'Vendedor de mostrador',
        'descripcion' => 'Atender a los clientes y organizar la vitrina.',
        'jornada' => 'completo',
        'salario' => 1500000,
        'periodo_pago' => 'mes',
        'empresa' => 'Almacén La Esquina',
        'barrio' => 'Centro',
        'vacantes' => 2,
        'contacto_nombre' => 'Ana Pérez',
        'contacto_telefono' => '3001234567',
    ];
}

function crearEmpleo(User $publica, array $cambios = []): Empleo
{
    return $publica->empleos()->create(datosEmpleo($cambios));
}

it('publica una vacante y la muestra en el listado, también sin cuenta', function () {
    Sanctum::actingAs(User::factory()->create());

    $this->postJson('/api/empleos', datosEmpleo(['titulo' => '  Cajero  ']))->assertCreated()
        ->assertJsonPath('empleo.titulo', 'Cajero')
        ->assertJsonPath('empleo.salario', 1500000)
        ->assertJsonPath('empleo.periodo_pago', 'mes')
        ->assertJsonPath('empleo.es_mia', true)
        ->assertJsonPath('empleo.postulaciones', 0)
        ->assertJsonPath('empleo.vencida', false);

    $this->app['auth']->forgetGuards();
    $this->getJson('/api/empleos')->assertOk()->assertJsonCount(1, 'empleos')
        ->assertJsonPath('empleos.0.titulo', 'Cajero')
        ->assertJsonPath('empleos.0.me_postule', false)
        ->assertJsonMissingPath('empleos.0.contacto_telefono');
});

it('exige cargo, descripción, jornada, quién contrata y un contacto válido; sin salario es a convenir', function () {
    Sanctum::actingAs(User::factory()->create());

    $this->postJson('/api/empleos', datosEmpleo(['titulo' => '', 'descripcion' => ' ', 'jornada' => 'nunca', 'empresa' => '', 'contacto_telefono' => '12']))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['titulo', 'descripcion', 'jornada', 'empresa', 'contacto_telefono']);

    // Con salario hay que decir cada cuánto.
    $this->postJson('/api/empleos', datosEmpleo(['periodo_pago' => null]))
        ->assertUnprocessable()->assertJsonValidationErrors(['periodo_pago']);

    $this->postJson('/api/empleos', datosEmpleo(['salario' => null, 'periodo_pago' => 'dia']))->assertCreated()
        ->assertJsonPath('empleo.salario', null)
        ->assertJsonPath('empleo.periodo_pago', null);
});

it('publica a nombre de un negocio que administra, nunca de uno ajeno', function () {
    $dueno = User::factory()->create();
    $negocio = $dueno->negocio()->create(['nombre' => 'Panadería La Espiga', 'activo' => true]);
    $negocio->forceFill(['imagen' => 'negocios/espiga.jpg'])->save();
    Sanctum::actingAs($dueno);

    $this->postJson('/api/empleos', datosEmpleo(['negocio_id' => $negocio->id, 'empresa' => null]))->assertCreated()
        ->assertJsonPath('empleo.negocio_id', $negocio->id)
        ->assertJsonPath('empleo.empresa', 'Panadería La Espiga')
        ->assertJsonPath('empleo.logo', '/storage/negocios/espiga.jpg');

    Sanctum::actingAs(User::factory()->create());
    $this->postJson('/api/empleos', datosEmpleo(['negocio_id' => $negocio->id]))
        ->assertUnprocessable()
        ->assertJsonPath('message', 'Solo puedes publicar a nombre de un negocio que administras.');
});

it('ordena por lo más reciente y oculta las pausadas y las vencidas', function () {
    $ana = User::factory()->create();
    Carbon::setTestNow('2026-11-01 10:00');
    crearEmpleo($ana, ['titulo' => 'Vieja']);
    Carbon::setTestNow('2026-12-01 10:00');
    crearEmpleo($ana, ['titulo' => 'De hace unos días']);
    crearEmpleo($ana, ['titulo' => 'Pausada', 'activa' => false]);
    Carbon::setTestNow('2026-12-06 10:00');
    crearEmpleo($ana, ['titulo' => 'De hoy']);

    $this->getJson('/api/empleos')->assertOk()
        ->assertJsonPath('empleos.*.titulo', ['De hoy', 'De hace unos días']);
    Carbon::setTestNow();
});

it('filtra por área y jornada, y busca por cargo, sinónimo o barrio', function () {
    $this->actingAs(User::factory()->create(), 'sanctum');
    $ana = User::factory()->create();
    crearEmpleo($ana, ['titulo' => 'Auxiliar de cocina', 'area' => 'cocina', 'jornada' => 'medio', 'barrio' => 'Los Olivos']);
    crearEmpleo($ana, ['titulo' => 'Domiciliario con moto', 'area' => 'domicilios', 'jornada' => 'dias', 'barrio' => 'San José']);

    $this->getJson('/api/empleos?area=cocina')->assertJsonPath('empleos.*.titulo', ['Auxiliar de cocina']);
    $this->getJson('/api/empleos?jornada=dias')->assertJsonPath('empleos.*.titulo', ['Domiciliario con moto']);
    $this->getJson('/api/empleos?buscar=repartidor')->assertJsonPath('empleos.*.titulo', ['Domiciliario con moto']);
    $this->getJson('/api/empleos?buscar=olivos')->assertJsonPath('empleos.*.titulo', ['Auxiliar de cocina']);
});

it('deja postularse con celular y mensaje, avisa una sola vez y solo quien publica ve a los postulados', function () {
    config(['firebase.projects.app.credentials' => 'fake.json']);
    Notification::fake();
    $ana = User::factory()->create();
    $empleo = crearEmpleo($ana);
    $luis = User::factory()->create(['name' => 'Luis', 'apellidos' => 'Gómez']);

    Sanctum::actingAs($luis);
    $this->postJson("/api/empleos/{$empleo->id}/postulacion", ['telefono' => '12'])
        ->assertUnprocessable()->assertJsonValidationErrors(['telefono']);
    $this->postJson("/api/empleos/{$empleo->id}/postulacion", ['telefono' => '3109876543', 'mensaje' => ' Tengo experiencia. '])->assertOk()
        ->assertJsonPath('empleo.me_postule', true)
        ->assertJsonPath('empleo.mi_postulacion.mensaje', 'Tengo experiencia.')
        ->assertJsonPath('empleo.lista_postulaciones', null)
        ->assertJsonPath('empleo.postulaciones', null);
    // Otra vez solo actualiza el mensaje (y no vuelve a sonar).
    $this->postJson("/api/empleos/{$empleo->id}/postulacion", ['telefono' => '3109876543', 'mensaje' => 'Puedo empezar ya.'])->assertOk();
    Notification::assertSentToTimes($ana, AvisoEmpleo::class, 1);
    $this->getJson('/api/empleos')->assertJsonPath('empleos.0.me_postule', true);
    $this->getJson('/api/empleos/postulaciones')->assertJsonCount(1, 'empleos')
        ->assertJsonPath('empleos.0.mi_postulacion.mensaje', 'Puedo empezar ya.');

    Sanctum::actingAs($ana);
    $this->postJson("/api/empleos/{$empleo->id}/postulacion", ['telefono' => '3001234567'])
        ->assertUnprocessable()->assertJsonPath('message', 'Es tu vacante: no puedes postularte.');
    $this->getJson("/api/empleos/{$empleo->id}")->assertOk()
        ->assertJsonPath('empleo.postulaciones', 1)
        ->assertJsonPath('empleo.lista_postulaciones.0.nombre', 'Luis Gómez')
        ->assertJsonPath('empleo.lista_postulaciones.0.telefono', '3109876543')
        ->assertJsonPath('empleo.lista_postulaciones.0.mensaje', 'Puedo empezar ya.');
    $this->getJson('/api/empleos/mias')->assertJsonPath('empleos.0.postulaciones', 1);

    Sanctum::actingAs($luis);
    $this->deleteJson("/api/empleos/{$empleo->id}/postulacion")->assertOk()->assertJsonPath('empleo.me_postule', false);
    expect($empleo->postulaciones()->count())->toBe(0);
});

it('no deja postularse a una pausada, pero quien ya se postuló la sigue viendo', function () {
    $ana = User::factory()->create();
    $empleo = crearEmpleo($ana);
    $luis = User::factory()->create();
    Sanctum::actingAs($luis);
    $this->postJson("/api/empleos/{$empleo->id}/postulacion", ['telefono' => '3109876543'])->assertOk();

    $empleo->update(['activa' => false]);
    $this->getJson("/api/empleos/{$empleo->id}")->assertOk()->assertJsonPath('empleo.activa', false);
    $this->deleteJson("/api/empleos/{$empleo->id}/postulacion")->assertOk()->assertJsonPath('empleo', null);
    $this->getJson("/api/empleos/{$empleo->id}")->assertNotFound();

    Sanctum::actingAs(User::factory()->create());
    $this->postJson("/api/empleos/{$empleo->id}/postulacion", ['telefono' => '3109876543'])->assertNotFound();
});

it('solo quien publica edita, pausa, renueva o elimina; renovar vuelve a contar los 30 días', function () {
    $ana = User::factory()->create();
    Carbon::setTestNow('2026-11-01 10:00');
    $empleo = crearEmpleo($ana);
    Carbon::setTestNow('2026-12-06 10:00');

    Sanctum::actingAs(User::factory()->create());
    $this->putJson("/api/empleos/{$empleo->id}", datosEmpleo(['titulo' => 'Mío']))->assertNotFound();
    $this->deleteJson("/api/empleos/{$empleo->id}")->assertNotFound();

    Sanctum::actingAs($ana);
    $this->getJson('/api/empleos/mias')->assertJsonPath('empleos.0.vencida', true);
    $this->putJson("/api/empleos/{$empleo->id}/estado", ['activa' => true])->assertOk()
        ->assertJsonPath('empleo.vencida', false);
    expect($empleo->fresh()->publicada_at->toDateString())->toBe('2026-12-06');
    $this->getJson('/api/empleos')->assertJsonCount(1, 'empleos');

    $this->putJson("/api/empleos/{$empleo->id}", datosEmpleo(['titulo' => 'Cajera', 'activa' => false]))->assertOk()
        ->assertJsonPath('empleo.titulo', 'Cajera')
        ->assertJsonPath('empleo.activa', false);
    $this->getJson('/api/empleos')->assertJsonCount(0, 'empleos');

    $this->deleteJson("/api/empleos/{$empleo->id}")->assertOk();
    expect(Empleo::count())->toBe(0);
    Carbon::setTestNow();
});

it('al eliminar la cuenta se van sus vacantes y sus postulaciones', function () {
    $ana = User::factory()->conClave()->create();
    crearEmpleo($ana);
    $otro = crearEmpleo(User::factory()->create());
    $otro->postulaciones()->forceCreate(['user_id' => $ana->id, 'telefono' => '3001234567']);
    Sanctum::actingAs($ana);

    $this->deleteJson('/api/cuenta', ['pin' => '2468'])->assertOk();

    expect(Empleo::where('user_id', $ana->id)->count())->toBe(0)
        ->and($otro->postulaciones()->count())->toBe(0);
});

it('deja adjuntar la hoja de vida al postularse; solo quien publica y quien se postuló reciben el enlace', function () {
    Storage::fake('local');
    $ana = User::factory()->create();
    $empleo = crearEmpleo($ana);
    $luis = User::factory()->create();
    $json = ['Accept' => 'application/json'];

    Sanctum::actingAs($luis);
    $this->post("/api/empleos/{$empleo->id}/postulacion", [
        'telefono' => '3109876543', 'hoja_vida' => UploadedFile::fake()->create('virus.exe', 10, 'application/octet-stream'),
    ], $json)->assertUnprocessable()->assertJsonValidationErrors(['hoja_vida']);
    $this->post("/api/empleos/{$empleo->id}/postulacion", [
        'telefono' => '3109876543', 'hoja_vida' => UploadedFile::fake()->create('grande.pdf', 6000, 'application/pdf'),
    ], $json)->assertUnprocessable()->assertJsonValidationErrors(['hoja_vida']);

    $this->post("/api/empleos/{$empleo->id}/postulacion", [
        // Así llega el nombre desde el teléfono: con los espacios codificados.
        'telefono' => '3109876543', 'hoja_vida' => UploadedFile::fake()->create('Hoja%20de%20vida%20Luis.pdf', 120, 'application/pdf'),
    ], $json)->assertOk()
        ->assertJsonPath('empleo.mi_postulacion.hoja_vida.nombre', 'Hoja de vida Luis.pdf');
    $ruta = $empleo->postulaciones()->first()->hoja_vida;
    Storage::disk('local')->assertExists($ruta);

    // Quien publica la ve en la lista y la abre con el enlace firmado; sin firma, no.
    Sanctum::actingAs($ana);
    $url = $this->getJson("/api/empleos/{$empleo->id}")->assertOk()
        ->assertJsonPath('empleo.lista_postulaciones.0.hoja_vida.nombre', 'Hoja de vida Luis.pdf')
        ->json('empleo.lista_postulaciones.0.hoja_vida.url');
    $this->get($url)->assertOk()->assertDownload('Hoja de vida Luis.pdf');
    $this->get(strtok($url, '?'))->assertForbidden();

    // Otra persona no recibe la lista ni el enlace.
    Sanctum::actingAs(User::factory()->create());
    $this->getJson("/api/empleos/{$empleo->id}")->assertJsonPath('empleo.lista_postulaciones', null);

    // Una nueva reemplaza la anterior (se borra el archivo viejo).
    Sanctum::actingAs($luis);
    $this->post("/api/empleos/{$empleo->id}/postulacion", [
        'telefono' => '3109876543', 'hoja_vida' => UploadedFile::fake()->image('hoja.jpg'),
    ], $json)->assertOk()->assertJsonPath('empleo.mi_postulacion.hoja_vida.nombre', 'hoja.jpg');
    Storage::disk('local')->assertMissing($ruta);
    $nueva = $empleo->postulaciones()->first()->hoja_vida;
    // Cambiar solo el mensaje la conserva; quitarla la borra.
    $this->postJson("/api/empleos/{$empleo->id}/postulacion", ['telefono' => '3109876543', 'mensaje' => 'Hola'])->assertOk()
        ->assertJsonPath('empleo.mi_postulacion.hoja_vida.nombre', 'hoja.jpg');
    $this->postJson("/api/empleos/{$empleo->id}/postulacion", ['telefono' => '3109876543', 'quitar_hoja_vida' => true])->assertOk()
        ->assertJsonPath('empleo.mi_postulacion.hoja_vida', null);
    Storage::disk('local')->assertMissing($nueva);
});

it('borra la hoja de vida al retirar la postulación, al eliminar la vacante o la cuenta', function () {
    Storage::fake('local');
    $ana = User::factory()->conClave()->create();
    $luis = User::factory()->conClave()->create();
    $postularse = function (Empleo $empleo) {
        $this->post("/api/empleos/{$empleo->id}/postulacion", [
            'telefono' => '3109876543', 'hoja_vida' => UploadedFile::fake()->create('cv.pdf', 50, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertOk();

        return $empleo->postulaciones()->first()->hoja_vida;
    };

    Sanctum::actingAs($luis);
    $vacante = crearEmpleo($ana);
    $primera = $postularse($vacante);
    $this->deleteJson("/api/empleos/{$vacante->id}/postulacion")->assertOk();
    Storage::disk('local')->assertMissing($primera);

    $vacante = crearEmpleo($ana);
    $segunda = $postularse($vacante);
    Sanctum::actingAs($ana);
    $this->deleteJson("/api/empleos/{$vacante->id}")->assertOk();
    Storage::disk('local')->assertMissing($segunda);

    Sanctum::actingAs($luis);
    $tercera = $postularse(crearEmpleo($ana));
    $this->deleteJson('/api/cuenta', ['pin' => '2468'])->assertOk();
    Storage::disk('local')->assertMissing($tercera);
});
