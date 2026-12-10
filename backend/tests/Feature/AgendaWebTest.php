<?php

use App\Gestion\AccesosWeb;
use App\Gestion\Gestion;
use App\Models\AccesoWeb;
use App\Models\Cita;
use App\Models\Negocio;
use App\Models\User;
use App\Notifications\CitaActualizada;
use App\Support\AgendaCitas;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Notification;

/*
 * Agenda del panel web del negocio: confirmar, rechazar, cancelar, registrar
 * la llegada, completar, reasignar y agendar citas presenciales. Todo pasa
 * por las reglas de la app (Api\CitaController); aquí se prueba que la web
 * las use y devuelva el motivo cuando algo no se puede.
 */
beforeEach(function () {
    Carbon::setTestNow('2026-11-09 08:00:00'); // lunes
    Notification::fake();
    $this->dueno = User::factory()->create(['name' => 'Barbero']);
    $this->cliente = User::factory()->create(['name' => 'Ana']);
    $this->negocio = $this->dueno->negocio()->create(['nombre' => 'Salón', 'direccion' => 'Calle 10', 'barrio' => 'Centro', 'horario' => [
        'lun' => ['abre' => '09:00', 'cierra' => '18:00', 'almuerzo' => ['inicio' => '12:00', 'fin' => '13:00']],
    ]]);
    $this->servicio = $this->negocio->servicios()->create(['nombre' => 'Corte', 'descripcion' => 'Corte de cabello', 'duracion_minutos' => 60]);
    $this->trabajador = User::factory()->create(['name' => 'Ayudante']);
    $this->negocio->miembros()->attach($this->trabajador->id, ['rol' => 'trabajador', 'activo' => true, ...array_fill_keys(Negocio::PERMISOS, false), 'gestionar_pedidos' => true]);
    Gestion::activar($this->negocio);
});

afterEach(fn () => Carbon::setTestNow());

function entrarAgendaWeb($test, User $user): void
{
    // Si ya había alguien adentro, sale primero (/login con sesión lleva al panel).
    if (auth()->check()) {
        $test->post('/negocio/salir');
    }
    auth()->forgetGuards();
    $test->get('/login')->assertOk();
    AccesosWeb::aprobar(AccesoWeb::latest('id')->first()->codigo, $user);
    $test->getJson('/login/estado')->assertJsonPath('estado', 'listo');
}

/** Una solicitud de cita del cliente desde la app (queda pendiente). */
function solicitudCita($test, string $hora, ?User $profesional = null): Cita
{
    return AgendaCitas::crear($test->negocio, $test->cliente, [
        'servicio_id' => $test->servicio->id, 'profesional_id' => ($profesional ?? $test->dueno)->id, 'fecha' => '2026-11-09', 'hora' => $hora,
    ], false);
}

test('el dueño confirma o rechaza solicitudes y el cliente recibe el aviso', function () {
    $una = solicitudCita($this, '10:00');
    $otra = solicitudCita($this, '15:00');
    entrarAgendaWeb($this, $this->dueno);

    $this->get('/negocio/agenda')->assertOk()->assertSee('Por confirmar')->assertSee('Confirmar')->assertSee('+ Agendar cita');

    $this->post('/negocio/agenda/citas/'.$una->id.'/estado', ['estado' => 'confirmada'])
        ->assertRedirect('/negocio/agenda')->assertSessionHas('ok', 'Cita confirmada. Le avisamos al cliente.');
    expect($una->fresh()->estado)->toBe('confirmada');
    Notification::assertSentTo($this->cliente, CitaActualizada::class);

    // Rechazar pide motivo.
    $this->post('/negocio/agenda/citas/'.$otra->id.'/estado', ['estado' => 'rechazada'])->assertSessionHasErrors('motivo');
    $this->post('/negocio/agenda/citas/'.$otra->id.'/estado', ['estado' => 'rechazada', 'motivo' => 'Ese día no hay luz'])->assertSessionHas('ok');
    expect($otra->fresh()->only(['estado', 'motivo']))->toBe(['estado' => 'rechazada', 'motivo' => 'Ese día no hay luz']);

    // Lo que ya cambió no se vuelve a cambiar: vuelve con el motivo de la app.
    $this->post('/negocio/agenda/citas/'.$otra->id.'/estado', ['estado' => 'confirmada'])
        ->assertRedirect('/negocio/agenda')->assertSessionHas('error', 'La cita ya cambió de estado. Actualiza la agenda.');
});

test('se agenda una cita presencial, se registra la llegada y se completa', function () {
    entrarAgendaWeb($this, $this->dueno);

    $this->post('/negocio/agenda/citas', [
        '_cita' => 'nueva', 'servicio_id' => $this->servicio->id, 'profesional_id' => $this->dueno->id,
        'fecha' => '2026-11-09', 'hora' => '14:00', 'cliente_nombre' => 'Pedro Gómez', 'cliente_telefono' => '', 'notas' => 'Viene con el hijo',
    ])->assertRedirect('/negocio/agenda')->assertSessionHas('ok', 'Se agendó la cita de Pedro Gómez.');
    $cita = Cita::where('cliente_nombre', 'Pedro Gómez')->firstOrFail();
    expect($cita->only(['estado', 'origen', 'notas']))->toBe(['estado' => 'confirmada', 'origen' => 'presencial', 'notas' => 'Viene con el hijo'])
        ->and($cita->inicio->format('Y-m-d H:i'))->toBe('2026-11-09 14:00');

    // Mismo profesional a la misma hora: no se puede, y vuelve al formulario con el motivo.
    $this->post('/negocio/agenda/citas', [
        '_cita' => 'nueva', 'servicio_id' => $this->servicio->id, 'profesional_id' => $this->dueno->id,
        'fecha' => '2026-11-09', 'hora' => '14:30', 'cliente_nombre' => 'Otra persona',
    ])->assertRedirect('/negocio/agenda')->assertSessionHas('error')->assertSessionHasInput('_cita', 'nueva');
    // Hora que no es en punto, :15, :30 o :45.
    $this->post('/negocio/agenda/citas', ['_cita' => 'nueva', 'servicio_id' => $this->servicio->id, 'fecha' => '2026-11-09', 'hora' => '16:10', 'cliente_nombre' => 'X'])
        ->assertSessionHasErrors('hora');
    expect(Cita::count())->toBe(1);

    // Llegada: el día de la cita, hasta 15 minutos después de la hora (la víspera no).
    Carbon::setTestNow('2026-11-08 20:00:00');
    $this->post('/negocio/agenda/citas/'.$cita->id.'/llegada')->assertSessionHas('error', 'Registra la llegada el día de la cita, dentro del tiempo de tolerancia.');
    Carbon::setTestNow('2026-11-09 14:05:00');
    $this->post('/negocio/agenda/citas/'.$cita->id.'/llegada')->assertSessionHas('ok', 'Se registró la llegada del cliente.');
    expect($cita->fresh()->llegada_at)->not->toBeNull();

    // Completar: cuando ya terminó.
    $this->post('/negocio/agenda/citas/'.$cita->id.'/estado', ['estado' => 'completada'])->assertSessionHas('error', 'Todavía no termina la cita.');
    Carbon::setTestNow('2026-11-09 15:00:00');
    $this->post('/negocio/agenda/citas/'.$cita->id.'/estado', ['estado' => 'completada'])->assertSessionHas('ok', 'Cita completada.');
    expect($cita->fresh()->estado)->toBe('completada');
});

test('el trabajador atiende solo sus citas y agenda solo a su nombre; reasignar es del dueño', function () {
    $delDueno = solicitudCita($this, '10:00');
    $suya = solicitudCita($this, '10:00', $this->trabajador);

    entrarAgendaWeb($this, $this->trabajador);
    // Solo ve las suyas, sin «Reasignar».
    $this->get('/negocio/agenda')->assertOk()->assertSee('id="cita-'.$suya->id.'"', false)
        ->assertDontSee('id="cita-'.$delDueno->id.'"', false)->assertDontSee('Reasignar');
    $this->post('/negocio/agenda/citas/'.$delDueno->id.'/estado', ['estado' => 'confirmada'])
        ->assertSessionHas('error', 'Solo puedes atender tus propias citas.');
    $this->post('/negocio/agenda/citas/'.$suya->id.'/estado', ['estado' => 'confirmada'])->assertSessionHas('ok');
    $this->post('/negocio/agenda/citas/'.$delDueno->id.'/reasignar', ['profesional_id' => $this->trabajador->id])->assertSessionHas('error');

    // Aunque mande otro profesional, el trabajador agenda a su nombre (la app no lo deja de otra forma).
    $this->post('/negocio/agenda/citas', ['servicio_id' => $this->servicio->id, 'profesional_id' => $this->dueno->id, 'fecha' => '2026-11-09', 'hora' => '15:00', 'cliente_nombre' => 'Luis'])
        ->assertSessionHas('error', 'Solo puedes agendar citas a tu nombre.');
    $this->post('/negocio/agenda/citas', ['servicio_id' => $this->servicio->id, 'fecha' => '2026-11-09', 'hora' => '15:00', 'cliente_nombre' => 'Luis'])->assertSessionHas('ok');
    expect(Cita::where('cliente_nombre', 'Luis')->value('profesional_id'))->toBe($this->trabajador->id);

    // El dueño reasigna la solicitud a otro trabajador libre.
    entrarAgendaWeb($this, $this->dueno);
    $this->get('/negocio/agenda')->assertSee('Reasignar');
    $this->post('/negocio/agenda/citas/'.$delDueno->id.'/reasignar', ['profesional_id' => $this->trabajador->id])
        ->assertSessionHas('error', 'Ese trabajador ya tiene una cita en ese horario.');
    $libre = solicitudCita($this, '16:00');
    $this->post('/negocio/agenda/citas/'.$libre->id.'/reasignar', ['profesional_id' => $this->trabajador->id])->assertSessionHas('ok');
    expect($libre->fresh()->profesional_id)->toBe($this->trabajador->id);
});

test('las citas de otro negocio no se tocan desde este panel', function () {
    $otro = User::factory()->create()->negocio()->create(['nombre' => 'Otro', 'direccion' => 'Calle 1', 'barrio' => 'Centro', 'horario' => $this->negocio->horario]);
    $servicio = $otro->servicios()->create(['nombre' => 'Uñas', 'descripcion' => 'x', 'duracion_minutos' => 30]);
    $ajena = AgendaCitas::crear($otro, $this->cliente, ['servicio_id' => $servicio->id, 'profesional_id' => $otro->user_id, 'fecha' => '2026-11-09', 'hora' => '10:00'], false);
    entrarAgendaWeb($this, $this->dueno);

    $this->post('/negocio/agenda/citas/'.$ajena->id.'/estado', ['estado' => 'confirmada'])
        ->assertSessionHas('error', 'Esa cita o ese servicio ya no existe. Actualiza la agenda.');
    expect($ajena->fresh()->estado)->toBe('pendiente');
});
