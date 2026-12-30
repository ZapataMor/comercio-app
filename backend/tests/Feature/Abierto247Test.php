<?php

use App\Models\Negocio;
use App\Models\User;
use App\Notifications\PreguntaCierreNegocio;
use App\Support\HorarioNegocio;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

// Usa droguerías en sus ejemplos: están apagadas por defecto (ver DrogueriasApagadasTest).
beforeEach(fn () => config(['vitrina.droguerias' => true]));

// Negocios abiertos las 24 horas, los 7 días: horario ['siempre' => true].

beforeEach(function () {
    foreach (['administrador', 'usuario', 'domiciliario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
});

afterEach(fn () => Carbon::setTestNow());

function negocio247(array $datos = []): Negocio
{
    return Negocio::forceCreate($datos + [
        'user_id' => User::factory()->create()->id,
        'nombre' => 'Droguería 24 horas', 'activo' => true, 'horario' => [HorarioNegocio::SIEMPRE => true],
    ]);
}

test('al crear el negocio se puede dejar abierto 24/7', function () {
    Sanctum::actingAs(User::factory()->create());

    // Desde la app llega como JSON dentro del formulario multipart.
    $this->postJson('/api/negocios', [
        'nombre' => 'Droguería', 'categoria' => 'Droguería', 'barrio' => 'Centro', 'direccion' => 'Calle 1 #10-20',
        'horario' => json_encode([HorarioNegocio::SIEMPRE => true]),
    ])->assertCreated()
        ->assertJsonPath('negocio.horario.siempre', true)
        ->assertJsonPath('negocio.horario.lun', null)
        ->assertJsonPath('negocio.horario_hoy', HorarioNegocio::TEXTO_SIEMPRE);
});

test('el horario se cambia a 24/7 y de vuelta a horas fijas', function () {
    $dueno = User::factory()->create();
    $negocio = $dueno->negocio()->create(['nombre' => 'Tienda', 'activo' => true, 'horario' => [
        'lun' => ['abre' => '07:00', 'cierra' => '20:00'],
    ]]);
    Sanctum::actingAs($dueno);

    // Los días que vengan junto a 'siempre' no cuentan.
    $this->putJson("/api/negocios/{$negocio->id}", ['horario' => json_encode([
        HorarioNegocio::SIEMPRE => true, 'lun' => ['abre' => '07:00', 'cierra' => '20:00'],
    ])])->assertOk()->assertJsonPath('negocio.horario.siempre', true)->assertJsonPath('negocio.horario.lun', null);

    $this->putJson("/api/negocios/{$negocio->id}", ['horario' => json_encode([
        HorarioNegocio::SIEMPRE => false, 'lun' => ['abre' => '08:00', 'cierra' => '18:00'],
    ])])->assertOk()->assertJsonPath('negocio.horario.lun.abre', '08:00');
    expect($negocio->fresh()->horario)->not->toHaveKey(HorarioNegocio::SIEMPRE);

    $this->putJson("/api/negocios/{$negocio->id}", ['horario' => [HorarioNegocio::SIEMPRE => 'quizás']])
        ->assertStatus(422)->assertJsonValidationErrors('horario.siempre');
});

test('el cliente ve que atiende siempre, sin aviso de cierre ni hora de apertura', function () {
    $negocio = negocio247();
    Carbon::setTestNow('2026-11-16 03:00:00'); // festivo, de madrugada
    Sanctum::actingAs(User::factory()->create());

    $this->getJson("/api/negocios/{$negocio->id}")->assertOk()
        ->assertJsonPath('negocio.horario_hoy', HorarioNegocio::TEXTO_SIEMPRE)
        ->assertJsonPath('negocio.abre_texto', null)
        ->assertJsonPath('negocio.minutos_para_cerrar', null);

    // Cerrado a mano un rato: no dice cuándo abre, porque no tiene horas.
    $negocio->update(['activo' => false]);
    expect(HorarioNegocio::textoApertura($negocio->fresh(), now()))->toBeNull()
        ->and(HorarioNegocio::estadoTexto($negocio->fresh()))->toBe('Cerrado');
});

test('la tarea del horario no lo cierra y respeta el cierre a mano', function () {
    Notification::fake();
    $abierto = negocio247();
    $cerrado = negocio247(['activo' => false, 'activo_cambiado_at' => '2026-11-01 10:00:00']);

    foreach (['2026-11-09 00:00', '2026-11-09 03:30', '2026-11-09 23:50', '2026-11-16 12:00'] as $momento) {
        $this->travelTo(Carbon::parse($momento));
        $this->artisan('negocios:aplicar-horario')->assertSuccessful();
        $this->artisan('negocios:preguntar-cierre')->assertSuccessful();
    }

    expect($abierto->fresh()->activo)->toBeTrue()
        ->and($cerrado->fresh()->activo)->toBeFalse()
        ->and(HorarioNegocio::deberiaEstarAbierto($abierto->horario, now()))->toBeTrue()
        ->and(HorarioNegocio::cierreSinConfirmar($abierto->fresh(), now()))->toBeNull();
    Notification::assertNothingSentTo($abierto->user, PreguntaCierreNegocio::class);
});

test('un cierre cambiado antes de pasar a 24/7 ya no se muestra', function () {
    Carbon::setTestNow('2026-11-09 19:00:00');
    $negocio = negocio247([
        'cierre_original' => '2026-11-09 20:00:00', 'cierre_ajustado' => '2026-11-09 21:30:00',
    ]);

    expect(HorarioNegocio::textoHoyDe($negocio, now()))->toBe(HorarioNegocio::TEXTO_SIEMPRE);
});

test('las citas caben a cualquier hora, también pasando la medianoche', function () {
    Notification::fake();
    Carbon::setTestNow('2026-11-09 01:00:00');
    $negocio = negocio247();
    $servicio = $negocio->servicios()->create(['nombre' => 'Inyección', 'descripcion' => 'Aplicación', 'duracion_minutos' => 60]);
    Sanctum::actingAs(User::factory()->create());
    $datos = ['servicio_id' => $servicio->id, 'profesional_id' => $negocio->user_id, 'fecha' => '2026-11-09'];

    $horas = $this->getJson("/api/negocios/{$negocio->id}/disponibilidad?".http_build_query($datos))->assertOk()
        ->assertJsonPath('mensaje', null)->json('horas');
    expect($horas)->toContain('01:15', '03:00', '12:00', '23:45')->not->toContain('00:45', '01:00')
        ->and($horas)->toHaveCount(4 * 24 - 5); // de 01:15 a 23:45

    $this->postJson("/api/negocios/{$negocio->id}/solicitudes-cita", [...$datos, 'hora' => '23:30'])
        ->assertCreated()->assertJsonPath('cita.hora_fin', '00:30');
});
