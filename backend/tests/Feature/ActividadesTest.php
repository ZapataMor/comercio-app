<?php

use App\Models\Actividad;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

// Actividades: planes para reunirse (trote, bicicleta, baile…) que publica una persona.

beforeEach(fn () => Storage::fake('public'));

function datosActividad(array $cambios = []): array
{
    return $cambios + [
        'tipo' => 'trote',
        'titulo' => 'Trote al amanecer',
        'descripcion' => 'Cinco kilómetros suaves por el centro.',
        'repite' => true,
        'dias' => [2, 4],
        'hora' => '05:30',
        'lugar' => 'Parque Simón Bolívar',
        'barrio' => 'Centro',
        'contacto_nombre' => 'Ana Pérez',
        'contacto_telefono' => '3001234567',
    ];
}

function crearActividad(User $organiza, array $cambios = []): Actividad
{
    $datos = collect(datosActividad($cambios))->except('repite')->all();
    if (array_key_exists('fecha', $cambios)) {
        $datos['dias'] = $cambios['dias'] ?? null;
    }

    return $organiza->actividades()->create($datos);
}

it('publica una actividad semanal con foto y la muestra en el listado', function () {
    Sanctum::actingAs(User::factory()->create());

    $res = $this->post('/api/actividades', datosActividad([
        'dias' => json_encode([4, 2, 2]),
        'foto' => UploadedFile::fake()->image('grupo.jpg'),
    ]), ['Accept' => 'application/json'])->assertCreated();

    $res->assertJsonPath('actividad.dias', [2, 4])
        ->assertJsonPath('actividad.fecha', null)
        ->assertJsonPath('actividad.hora', '05:30')
        ->assertJsonPath('actividad.precio', null)
        ->assertJsonPath('actividad.es_mia', true)
        ->assertJsonPath('actividad.participantes', 0);
    Storage::disk('public')->assertExists(substr($res->json('actividad.foto'), strlen('/storage/')));

    // Sin cuenta también se ve.
    $this->app['auth']->forgetGuards();
    $this->getJson('/api/actividades')->assertOk()->assertJsonCount(1, 'actividades')
        ->assertJsonPath('actividades.0.titulo', 'Trote al amanecer');
});

it('exige el día o los días, la hora, el lugar y un contacto válido', function () {
    Sanctum::actingAs(User::factory()->create());

    $this->postJson('/api/actividades', datosActividad(['dias' => [], 'hora' => null, 'lugar' => '', 'contacto_telefono' => '12']))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['dias', 'hora', 'lugar', 'contacto_telefono']);

    // De una sola vez: la fecha no puede haber pasado.
    $this->postJson('/api/actividades', datosActividad(['repite' => false, 'dias' => null, 'fecha' => now()->subDay()->toDateString()]))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['fecha']);

    $this->postJson('/api/actividades', datosActividad(['repite' => false, 'dias' => [1], 'fecha' => now()->addWeek()->toDateString()]))
        ->assertCreated()
        ->assertJsonPath('actividad.dias', null);
});

it('ordena por la próxima vez que se hace y oculta las que ya pasaron o están pausadas', function () {
    Carbon::setTestNow('2026-12-07 10:00'); // lunes
    $ana = User::factory()->create();
    crearActividad($ana, ['titulo' => 'El sábado', 'dias' => [6], 'hora' => '06:00']);
    crearActividad($ana, ['titulo' => 'Mañana', 'fecha' => '2026-12-08', 'hora' => '18:00']);
    crearActividad($ana, ['titulo' => 'Hoy más tarde', 'dias' => [1], 'hora' => '19:00']);
    crearActividad($ana, ['titulo' => 'Ya pasó', 'fecha' => '2026-12-06', 'hora' => '06:00']);
    crearActividad($ana, ['titulo' => 'Pausada', 'dias' => [3], 'activa' => false]);

    $this->getJson('/api/actividades')->assertOk()
        ->assertJsonPath('actividades.*.titulo', ['Hoy más tarde', 'Mañana', 'El sábado']);

    // La de hoy, pasada su hora, va a la otra semana.
    Carbon::setTestNow('2026-12-07 20:00');
    $this->getJson('/api/actividades')->assertOk()
        ->assertJsonPath('actividades.*.titulo', ['Mañana', 'El sábado', 'Hoy más tarde']);
    Carbon::setTestNow();
});

it('filtra por tipo y busca por lugar', function () {
    $this->actingAs(User::factory()->create(), 'sanctum');
    $ana = User::factory()->create();
    crearActividad($ana, ['titulo' => 'Rodada a Paraguachón', 'tipo' => 'bicicleta', 'lugar' => 'Plaza Majupay']);
    crearActividad($ana, ['titulo' => 'Bailoterapia', 'tipo' => 'baile', 'lugar' => 'Cancha de San José']);

    $this->getJson('/api/actividades?tipo=baile')->assertJsonPath('actividades.*.titulo', ['Bailoterapia']);
    $this->getJson('/api/actividades?buscar=majupay')->assertJsonPath('actividades.*.titulo', ['Rodada a Paraguachón']);
});

it('deja unirse y salirse, respeta el cupo y solo el organizador ve quiénes van', function () {
    $ana = User::factory()->create();
    $actividad = crearActividad($ana, ['cupo' => 1]);
    [$luis, $marta] = User::factory()->count(2)->create(['name' => 'Luis'])->all();

    Sanctum::actingAs($luis);
    $this->postJson("/api/actividades/{$actividad->id}/participantes")->assertOk()
        ->assertJsonPath('actividad.me_uni', true)
        ->assertJsonPath('actividad.participantes', 1)
        ->assertJsonPath('actividad.lista_participantes', null);
    // Dos veces no suma dos.
    $this->postJson("/api/actividades/{$actividad->id}/participantes")->assertJsonPath('actividad.participantes', 1);
    $this->getJson('/api/actividades')->assertJsonPath('actividades.0.me_uni', true);

    Sanctum::actingAs($marta);
    $this->postJson("/api/actividades/{$actividad->id}/participantes")->assertUnprocessable()
        ->assertJsonPath('message', 'Ya no hay cupos en esta actividad.');

    Sanctum::actingAs($ana);
    $this->postJson("/api/actividades/{$actividad->id}/participantes")->assertUnprocessable();
    $this->getJson("/api/actividades/{$actividad->id}")->assertOk()
        ->assertJsonPath('actividad.lista_participantes.0.nombre', 'Luis')
        ->assertJsonMissingPath('actividad.lista_participantes.0.telefono');

    Sanctum::actingAs($luis);
    $this->deleteJson("/api/actividades/{$actividad->id}/participantes")->assertOk()
        ->assertJsonPath('actividad.me_uni', false)
        ->assertJsonPath('actividad.participantes', 0);
    Sanctum::actingAs($marta);
    $this->postJson("/api/actividades/{$actividad->id}/participantes")->assertOk();
});

it('sin cuenta no se une', function () {
    $actividad = crearActividad(User::factory()->create());
    $this->postJson("/api/actividades/{$actividad->id}/participantes")->assertUnauthorized();
});

it('solo quien organiza la edita, la pausa o la borra', function () {
    $ana = User::factory()->create();
    $actividad = crearActividad($ana);
    $actividad->forceFill(['foto' => '/storage/actividades/vieja.jpg'])->save();
    Storage::disk('public')->put('actividades/vieja.jpg', 'x');

    Sanctum::actingAs(User::factory()->create());
    $this->putJson("/api/actividades/{$actividad->id}", datosActividad())->assertNotFound();
    $this->putJson("/api/actividades/{$actividad->id}/estado", ['activa' => false])->assertNotFound();
    $this->deleteJson("/api/actividades/{$actividad->id}")->assertNotFound();

    Sanctum::actingAs($ana);
    $this->putJson("/api/actividades/{$actividad->id}", datosActividad(['titulo' => 'Trote nocturno', 'precio' => 5000, 'quitar_foto' => true]))
        ->assertOk()
        ->assertJsonPath('actividad.titulo', 'Trote nocturno')
        ->assertJsonPath('actividad.precio', 5000)
        ->assertJsonPath('actividad.foto', null);
    Storage::disk('public')->assertMissing('actividades/vieja.jpg');

    $this->putJson("/api/actividades/{$actividad->id}/estado", ['activa' => false])->assertJsonPath('actividad.activa', false);
    // Pausada: el cliente no la ve, su organizador sí.
    $this->getJson('/api/actividades/mias')->assertJsonCount(1, 'actividades');
    $this->getJson("/api/actividades/{$actividad->id}")->assertOk();
    $this->app['auth']->forgetGuards();
    $this->getJson("/api/actividades/{$actividad->id}")->assertNotFound();

    Sanctum::actingAs($ana);
    $this->deleteJson("/api/actividades/{$actividad->id}")->assertOk();
    expect(Actividad::count())->toBe(0);
});

it('las de una cuenta suspendida no se ven', function () {
    $ana = User::factory()->create(['suspendido_at' => now()]);
    crearActividad($ana);
    $this->getJson('/api/actividades')->assertJsonCount(0, 'actividades');
});
