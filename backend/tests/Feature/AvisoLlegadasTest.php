<?php

use App\Gestion\AccesosWeb;
use App\Gestion\DiasTrabajados;
use App\Gestion\Gestion;
use App\Gestion\Llegadas;
use App\Models\AccesoWeb;
use App\Models\Negocio;
use App\Models\User;
use App\Notifications\LlegadasPendientes;
use Carbon\Carbon;
use Illuminate\Support\Facades\Notification;

beforeEach(function () {
    Notification::fake();
    config(['firebase.projects.app.credentials' => 'fake.json']);
    $this->dueno = User::factory()->create(['name' => 'Ismael']);
    $this->negocio = $this->dueno->negocio()->create(['nombre' => 'Grumar', 'direccion' => 'Calle 10', 'barrio' => 'Centro']);
    Gestion::activar($this->negocio);
    Gestion::definirModulos($this->negocio, ['personal']);

    $nuevo = function (string $nombre, string $entrada) {
        $u = User::factory()->create(['name' => $nombre, 'apellidos' => 'Pérez']);
        $this->negocio->miembros()->attach($u->id, [
            'rol' => 'trabajador', 'activo' => true, ...array_fill_keys(Negocio::PERMISOS, false),
            'horario' => json_encode(array_fill_keys(['1', '2', '3', '4', '5', '6'], ['entrada' => $entrada, 'salida' => '17:30'])),
        ]);

        return $u;
    };
    $this->andres = $nuevo('Andrés', '07:30');
    $this->fredy = $nuevo('Fredy', '07:30');
    $this->karina = $nuevo('Karina', '08:00');
    $this->carlos = $nuevo('Carlos', '07:30');

    // El negocio usa las llegadas: Carlos marcó hoy (lunes 30 de noviembre de 2026).
    $this->travelTo(Carbon::parse('2026-11-30 07:20'));
    Llegadas::marcarLlegada($this->negocio, $this->carlos);
});

function avisarA(Negocio $negocio, string $hora): int
{
    test()->travelTo(Carbon::parse('2026-11-30 '.$hora));

    return Llegadas::avisarPendientes($negocio);
}

test('avisa al dueño, juntos, a los que llevan 15 minutos sin llegar, y una sola vez', function () {
    expect(avisarA($this->negocio, '07:44'))->toBe(0);
    expect(avisarA($this->negocio, '07:46'))->toBe(2);

    Notification::assertSentTo($this->dueno, LlegadasPendientes::class, function (LlegadasPendientes $n) {
        $fcm = $n->toFcm($this->dueno);

        return $n->texto() === 'Andrés y Fredy no han llegado.'
            && str_contains($fcm->notification->title, '2 trabajadores no han llegado · Grumar')
            && $fcm->data['tipo'] === 'llegadas_pendientes';
    });
    Notification::assertNotSentTo($this->andres, LlegadasPendientes::class);

    // Ya se avisó: no se repite. Karina entra a las 8:00, así que su aviso sale después, solo.
    expect(avisarA($this->negocio, '07:55'))->toBe(0);
    expect(avisarA($this->negocio, '08:16'))->toBe(1);
    Notification::assertSentToTimes($this->dueno, LlegadasPendientes::class, 2);
});

test('uno solo dice su nombre completo y a qué hora entraba', function () {
    Llegadas::marcarLlegada($this->negocio, $this->andres);
    avisarA($this->negocio, '07:46');
    Notification::assertSentTo($this->dueno, LlegadasPendientes::class, fn (LlegadasPendientes $n) => $n->texto() === 'Fredy Pérez no ha llegado (entraba a las 7:30 a. m.).');
});

test('no avisa de quien tiene novedad, en festivo, con el aviso apagado o si el negocio no usa las llegadas', function () {
    DiasTrabajados::registrarNovedad($this->negocio, $this->dueno, $this->andres->id, 'vacaciones', '2026-11-30', '2026-12-05', null);
    expect(avisarA($this->negocio, '07:46'))->toBe(1); // solo Fredy

    // Martes 8 de diciembre: festivo.
    $this->travelTo(Carbon::parse('2026-12-08 08:30'));
    expect(Llegadas::avisarPendientes($this->negocio))->toBe(0);

    // Aviso apagado.
    $this->negocio->forceFill(['aviso_llegadas_min' => null])->save();
    $this->travelTo(Carbon::parse('2026-12-01 08:30'));
    expect(Llegadas::avisarPendientes($this->negocio->fresh()))->toBe(0);

    // Encendido, pero nadie ha marcado en más de una semana.
    $this->negocio->forceFill(['aviso_llegadas_min' => 15])->save();
    $this->travelTo(Carbon::parse('2026-12-10 08:30'));
    expect(Llegadas::avisarPendientes($this->negocio->fresh()))->toBe(0);
});

test('también le llega a quien tiene «Ver llegadas», y después de la salida ya no se avisa', function () {
    Gestion::guardarPermisos($this->negocio, $this->carlos, ['personal.llegadas']);
    expect(Llegadas::destinatariosAviso($this->negocio)->pluck('id')->all())->toEqualCanonicalizing([$this->dueno->id, $this->carlos->id]);

    expect(avisarA($this->negocio, '17:45'))->toBe(0);
});

test('el comando corre y el dueño cambia o apaga el aviso desde la web', function () {
    $this->travelTo(Carbon::parse('2026-11-30 07:46'));
    $this->artisan('personal:avisar-llegadas')->assertSuccessful();
    Notification::assertSentTo($this->dueno, LlegadasPendientes::class);

    $this->get('/login')->assertOk();
    AccesosWeb::aprobar(AccesoWeb::latest('id')->first()->codigo, $this->dueno);
    $this->getJson('/login/estado')->assertJsonPath('estado', 'listo');
    $this->get('/negocio/trabajadores?pestana=llegadas')
        ->assertSee('Aviso cuando alguien no llega')
        ->assertSee('value="15" class="chip-opcion" aria-pressed="true"', false)
        ->assertSee('Ahora te avisamos a los 15 minutos de su hora de entrada.');

    $this->put('/negocio/trabajadores/llegadas/aviso', ['minutos' => '30'])->assertSessionHas('ok');
    expect($this->negocio->fresh()->aviso_llegadas_min)->toBe(30);
    $this->put('/negocio/trabajadores/llegadas/aviso', ['minutos' => 'no'])->assertSessionHas('ok');
    expect($this->negocio->fresh()->aviso_llegadas_min)->toBeNull();
    $this->put('/negocio/trabajadores/llegadas/aviso', ['minutos' => '7'])->assertSessionHasErrors('minutos');

    // Desde los chips se guarda sin recargar: responde en JSON.
    $this->putJson('/negocio/trabajadores/llegadas/aviso', ['minutos' => '60'])->assertOk()
        ->assertJsonPath('minutos', 60)
        ->assertJsonPath('message', 'Listo: te avisamos cuando alguien lleve 1 hora sin llegar.');
    $this->get('/negocio/trabajadores?pestana=llegadas')->assertSee('>1 hora</button>', false);
});

test('el tablero de Llegadas cambia de día sin recargar (solo el pedazo)', function () {
    $this->travelTo(Carbon::parse('2026-11-30 07:46'));
    $this->get('/login')->assertOk();
    AccesosWeb::aprobar(AccesoWeb::latest('id')->first()->codigo, $this->dueno);
    $this->getJson('/login/estado')->assertJsonPath('estado', 'listo');

    $this->get('/negocio/trabajadores?pestana=llegadas&dia=2026-11-30&parcial=llegadas')->assertOk()
        ->assertHeader('X-Parcial', 'llegadas')
        ->assertSee('Carlos Pérez')->assertSee('data-parcial-nav data-precargar', false)
        ->assertDontSee('panel-lateral', false)->assertDontSee('<html', false);
    // La página completa envuelve cada pestaña para cambiarla en su lugar.
    $this->get('/negocio/trabajadores?pestana=llegadas')->assertSee('data-parcial="llegadas"', false);
});
