<?php

use App\Gestion\AccesosWeb;
use App\Gestion\DiasTrabajados;
use App\Gestion\Gestion;
use App\Gestion\Llegadas;
use App\Models\AccesoWeb;
use App\Models\Negocio;
use App\Models\User;
use App\Support\Festivos;
use Carbon\Carbon;
use Illuminate\Support\Facades\Notification;

beforeEach(function () {
    Notification::fake();
    $this->dueno = User::factory()->create(['name' => 'Ismael']);
    $this->negocio = $this->dueno->negocio()->create(['nombre' => 'Latonería', 'direccion' => 'Calle 10', 'barrio' => 'Centro']);
    Gestion::activar($this->negocio);
    Gestion::definirModulos($this->negocio, ['personal']);

    // Lunes a sábado de 7:30 a. m. a 5:30 p. m.
    $this->trabajador = User::factory()->create(['name' => 'Andrés', 'apellidos' => 'Gómez']);
    $this->negocio->miembros()->attach($this->trabajador->id, [
        'rol' => 'trabajador', 'activo' => true, ...array_fill_keys(Negocio::PERMISOS, false),
        'horario' => json_encode(array_fill_keys(['1', '2', '3', '4', '5', '6'], ['entrada' => '07:30', 'salida' => '17:30'])),
    ]);
});

/** Marca la llegada (y la salida) de ese día a esas horas. */
function marcarDia(Negocio $negocio, User $user, string $fecha, string $entrada, ?string $salida = null): void
{
    test()->travelTo(Carbon::parse("$fecha $entrada"));
    Llegadas::marcarLlegada($negocio, $user);
    if ($salida) {
        test()->travelTo(Carbon::parse("$fecha $salida"));
        Llegadas::marcarSalida($negocio, $user);
    }
}

test('los festivos de Colombia tienen su nombre y se corren al lunes', function () {
    expect(Festivos::nombre(Carbon::parse('2026-11-02')))->toBe('Todos los Santos')
        ->and(Festivos::nombre(Carbon::parse('2026-11-16')))->toBe('Independencia de Cartagena')
        ->and(Festivos::nombre(Carbon::parse('2026-04-03')))->toBe('Viernes Santo')
        ->and(Festivos::nombre(Carbon::parse('2026-12-08')))->toBe('Inmaculada Concepción')
        ->and(Festivos::nombre(Carbon::parse('2026-11-01')))->toBeNull()
        ->and(count(Festivos::delAnio(2026)))->toBe(18);
});

test('el mes de un trabajador: trabajó, tarde, falta, festivo, novedad y descanso', function () {
    marcarDia($this->negocio, $this->trabajador, '2026-12-01', '07:25', '17:30'); // martes, a tiempo, 10 h
    marcarDia($this->negocio, $this->trabajador, '2026-12-02', '07:50', '17:30'); // miércoles, tarde
    // jueves 3: falta. viernes 4: permiso.
    DiasTrabajados::registrarNovedad($this->negocio, $this->dueno, $this->trabajador->id, 'permiso', '2026-12-04', '2026-12-04', 'Cita médica');
    $this->travelTo(Carbon::parse('2026-12-09 12:00')); // miércoles

    $mes = Carbon::parse('2026-12-01');
    $d = DiasTrabajados::delTrabajador($this->negocio, $this->trabajador->id, $mes);
    $estado = fn (int $dia) => $d['dias'][$dia - 1]['estado'];

    expect($estado(1))->toBe('trabajo')
        ->and($estado(2))->toBe('tarde')
        ->and($estado(3))->toBe('falta')
        ->and($estado(4))->toBe('permiso')
        ->and($estado(6))->toBe('descanso') // domingo
        ->and($estado(8))->toBe('festivo') // Inmaculada Concepción
        ->and($estado(9))->toBe('hoy')
        ->and($estado(10))->toBe('futuro')
        ->and($d['dias'][7]['festivo'])->toBe('Inmaculada Concepción')
        ->and($d['dias'][0]['horas'])->toBe(10.1); // 7:25 a 5:30
    // Le tocaban 1, 2, 3, 5 y 7 (el 4 tuvo permiso, el 8 fue festivo): vino 2.
    expect($d['resumen'])->toMatchArray(['debia' => 5, 'trabajo' => 2, 'tarde' => 1, 'faltas' => 3, 'novedades' => 1, 'horas' => 19.8]);
    expect(DiasTrabajados::mes($this->negocio, $mes)->sole()['resumen']['faltas'])->toBe(3);
});

test('no se cruzan dos novedades del mismo trabajador', function () {
    DiasTrabajados::registrarNovedad($this->negocio, $this->dueno, $this->trabajador->id, 'vacaciones', '2026-12-14', '2026-12-24', null);
    expect(fn () => DiasTrabajados::registrarNovedad($this->negocio, $this->dueno, $this->trabajador->id, 'permiso', '2026-12-20', '2026-12-20', null))
        ->toThrow(Illuminate\Validation\ValidationException::class);
    expect(fn () => DiasTrabajados::registrarNovedad($this->negocio, $this->dueno, $this->trabajador->id, 'permiso', '2026-12-30', '2026-12-29', null))
        ->toThrow(Illuminate\Validation\ValidationException::class);
});

test('en la app: festivo o vacaciones es día de descanso y dice cuándo vuelve', function () {
    DiasTrabajados::registrarNovedad($this->negocio, $this->dueno, $this->trabajador->id, 'vacaciones', '2026-12-14', '2026-12-19', null);

    $this->travelTo(Carbon::parse('2026-12-08 09:00')); // martes festivo
    expect(Llegadas::hoyPara($this->negocio, $this->trabajador))
        ->toMatchArray(['estado' => 'descansa', 'razon' => 'Festivo: Inmaculada Concepción', 'vuelve' => 'mañana a las 7:30 a. m.']);

    $this->travelTo(Carbon::parse('2026-12-15 09:00'));
    $hoy = Llegadas::hoyPara($this->negocio, $this->trabajador);
    expect($hoy['estado'])->toBe('descansa')
        ->and($hoy['razon'])->toBe('Vacaciones hasta el 19 de diciembre')
        // Vuelve el lunes 21, después de las vacaciones (el 20 es domingo).
        ->and($hoy['vuelve'])->toBe('el lunes a las 7:30 a. m.');

    // En el tablero de Llegadas tampoco sale como «no ha llegado».
    expect(Llegadas::tablero($this->negocio, today())['cuentas'])->toMatchArray(['sin_llegar' => 0, 'descansan' => 1]);
});

test('la pestaña Días trabajados muestra el calendario y registra novedades', function () {
    marcarDia($this->negocio, $this->trabajador, '2026-12-01', '07:25', '17:30');
    $this->travelTo(Carbon::parse('2026-12-09 12:00'));
    $this->get('/login')->assertOk();
    AccesosWeb::aprobar(AccesoWeb::latest('id')->first()->codigo, $this->dueno);
    $this->getJson('/login/estado')->assertJsonPath('estado', 'listo');

    $this->get('/negocio/trabajadores?pestana=dias')->assertOk()
        ->assertSee('data-pestana="dias" aria-selected="true"', false)
        ->assertSee('Diciembre 2026')->assertSee('Andrés Gómez')
        ->assertSee('class="dia-celda dia-trabajo', false)->assertSee('class="dia-celda dia-festivo', false)
        ->assertSee('id="dia-2026-12-03"', false)->assertSee('+ Registrar novedad')
        ->assertDontSee('Próximamente. El calendario');

    $this->post('/negocio/trabajadores/novedades', ['user_id' => $this->trabajador->id, 'tipo' => 'incapacidad', 'desde' => '2026-12-03', 'nota' => 'Gripa'])
        ->assertRedirect('/negocio/trabajadores?pestana=dias&mes=2026-12&quien='.$this->trabajador->id)->assertSessionHas('ok');
    $novedad = $this->negocio->novedadesPersonal()->sole();
    expect($novedad->hasta->toDateString())->toBe('2026-12-03')->and($novedad->creada_por)->toBe($this->dueno->id);
    $this->get('/negocio/trabajadores?pestana=dias')->assertSee('Incapacidad · 3 dic')->assertSee('class="dia-celda dia-incapacidad', false);

    $this->delete('/negocio/trabajadores/novedades/'.$novedad->id)->assertSessionHas('ok');
    expect($this->negocio->novedadesPersonal()->count())->toBe(0);
    // Un mes del futuro vuelve al actual.
    $this->get('/negocio/trabajadores?pestana=dias&mes=2027-05')->assertOk()->assertSee('Diciembre 2026');
});
