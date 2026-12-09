<?php

use App\Gestion\AccesosWeb;
use App\Gestion\Gestion;
use App\Gestion\Llegadas;
use App\Models\AccesoWeb;
use App\Models\Negocio;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\Notification;

beforeEach(function () {
    Notification::fake();
    $this->dueno = User::factory()->create(['name' => 'Ismael']);
    $this->negocio = $this->dueno->negocio()->create(['nombre' => 'Latonería', 'direccion' => 'Calle 10', 'barrio' => 'Centro']);
    Gestion::activar($this->negocio);
    Gestion::definirModulos($this->negocio, ['personal']);

    // Lunes a sábado de 7:30 a. m. a 5:30 p. m.
    $turno = ['entrada' => '07:30', 'salida' => '17:30'];
    $this->trabajador = User::factory()->create(['name' => 'Andrés', 'apellidos' => 'Gómez']);
    $this->negocio->miembros()->attach($this->trabajador->id, [
        'rol' => 'trabajador', 'activo' => true, 'cargo' => 'Soldador', ...array_fill_keys(Negocio::PERMISOS, false),
        'horario' => json_encode(array_fill_keys(['1', '2', '3', '4', '5', '6'], $turno)),
    ]);
    $this->otro = User::factory()->create(['name' => 'Fredy']);
    $this->negocio->miembros()->attach($this->otro->id, [
        'rol' => 'trabajador', 'activo' => true, ...array_fill_keys(Negocio::PERMISOS, false),
        'horario' => json_encode(array_fill_keys(['1', '2', '3', '4', '5', '6'], $turno)),
    ]);
});

/** Lunes 30 de noviembre de 2026 a esta hora. */
function lunesALas(string $hora): Carbon
{
    return Carbon::parse('2026-11-30 '.$hora);
}

test('el trabajador marca su llegada y su salida desde la app', function () {
    $this->travelTo(lunesALas('07:20'));
    $url = '/api/negocios/'.$this->negocio->id.'/mi-llegada';

    $this->actingAs($this->trabajador)->getJson($url)->assertOk()
        ->assertJsonPath('hoy.estado', 'por_marcar')
        ->assertJsonPath('hoy.entrada_esperada', '7:30 a. m.');

    $this->postJson($url)->assertOk()
        ->assertJsonPath('hoy.estado', 'trabajando')
        ->assertJsonPath('hoy.llegada', '7:20 a. m.')
        ->assertJsonPath('hoy.minutos_tarde', 0);
    $this->postJson($url)->assertUnprocessable()->assertJsonValidationErrors('llegada');

    $this->travelTo(lunesALas('17:35'));
    $this->postJson($url.'/salida')->assertOk()
        ->assertJsonPath('hoy.estado', 'termino')
        ->assertJsonPath('hoy.salida', '5:35 p. m.');
    $this->postJson($url.'/salida')->assertUnprocessable();
});

test('cuenta los minutos tarde pasada la tolerancia', function () {
    $this->travelTo(lunesALas('07:34'));
    expect(Llegadas::marcarLlegada($this->negocio, $this->trabajador)->minutosTarde())->toBe(0);

    $this->travelTo(lunesALas('07:50'));
    expect(Llegadas::marcarLlegada($this->negocio, $this->otro)->minutosTarde())->toBe(20);
});

test('marca la llegada desde media hora antes de su entrada, y llegar antes no suma horas', function () {
    $url = '/api/negocios/'.$this->negocio->id.'/mi-llegada';
    $this->travelTo(lunesALas('06:50'));
    $this->actingAs($this->trabajador)->getJson($url)->assertJsonPath('hoy.marca_desde', '7:00 a. m.');
    $this->postJson($url)->assertUnprocessable()
        ->assertJsonPath('errors.llegada.0', 'Todavía es temprano: puedes marcar tu llegada desde las 7:00 a. m.');

    $this->travelTo(lunesALas('07:00'));
    $this->getJson($url)->assertJsonPath('hoy.marca_desde', null);
    $llegada = Llegadas::marcarLlegada($this->negocio, $this->trabajador);
    $this->travelTo(lunesALas('17:30'));
    $llegada = Llegadas::marcarSalida($this->negocio, $this->trabajador);

    // Llegó a las 7:00 pero lo esperaban a las 7:30: las horas cuentan desde las 7:30.
    expect($llegada->cuentaDesde()->format('H:i'))->toBe('07:30')
        ->and($llegada->horasTrabajadas())->toBe(10.0)
        ->and($llegada->minutosTarde())->toBe(0);

    // Tarde: cuentan desde que llegó.
    $this->travelTo(lunesALas('08:00'));
    $tarde = Llegadas::marcarLlegada($this->negocio, $this->otro);
    $tarde->update(['salida_at' => lunesALas('17:30')]);
    expect($tarde->horasTrabajadas())->toBe(9.5);
});

test('en su día de descanso marca a cualquier hora', function () {
    $this->travelTo(Carbon::parse('2026-11-29 05:00')); // domingo
    $this->actingAs($this->trabajador)->getJson('/api/negocios/'.$this->negocio->id.'/mi-llegada')->assertJsonPath('hoy.marca_desde', null);
    expect(Llegadas::marcarLlegada($this->negocio, $this->trabajador)->horasTrabajadas())->toBeNull();
});

test('si falta más de una hora para su salida, la app le pregunta antes de marcarla', function () {
    $url = '/api/negocios/'.$this->negocio->id.'/mi-llegada';
    $this->travelTo(lunesALas('09:23'));
    $this->actingAs($this->trabajador)->getJson($url)->assertJsonPath('hoy.salida_temprano', false); // todavía no llega
    $this->postJson($url)->assertOk()->assertJsonPath('hoy.salida_temprano', true);

    // Faltando una hora o menos (5:30 p. m.), sale sin preguntar.
    $this->travelTo(lunesALas('16:30'));
    $this->getJson($url)->assertJsonPath('hoy.salida_temprano', false);
});

test('los minutos tarde se leen en horas pasada la hora', function () {
    expect(Llegadas::textoTarde(20))->toBe('20 min tarde')
        ->and(Llegadas::textoTarde(60))->toBe('1 h tarde')
        ->and(Llegadas::textoTarde(113))->toBe('1 h 53 min tarde');

    $this->travelTo(lunesALas('09:23'));
    $this->actingAs($this->trabajador)->postJson('/api/negocios/'.$this->negocio->id.'/mi-llegada')
        ->assertJsonPath('message', 'Llegaste 1 h 53 min tarde. ¡Que te rinda el día!');
});

test('el día de descanso dice cuándo vuelve, y aun así puede marcar', function () {
    $this->travelTo(Carbon::parse('2026-11-29 10:00')); // domingo
    $url = '/api/negocios/'.$this->negocio->id.'/mi-llegada';

    $this->actingAs($this->trabajador)->getJson($url)
        ->assertJsonPath('hoy.estado', 'descansa')
        ->assertJsonPath('hoy.vuelve', 'mañana a las 7:30 a. m.');
    $this->postJson($url)->assertOk()->assertJsonPath('hoy.estado', 'trabajando')->assertJsonPath('hoy.minutos_tarde', null);
});

test('solo marcan los trabajadores de negocios con Personal encendido', function () {
    $url = '/api/negocios/'.$this->negocio->id.'/mi-llegada';
    $this->actingAs($this->dueno)->getJson($url)->assertForbidden();
    $mios = fn (User $u) => collect($this->actingAs($u)->getJson('/api/negocios/mios')->json('negocios'))->firstWhere('id', $this->negocio->id);
    expect($mios($this->trabajador)['marca_llegada'])->toBeTrue()
        ->and($mios($this->dueno)['marca_llegada'])->toBeFalse();

    Gestion::definirModulos($this->negocio, []);
    $this->actingAs($this->trabajador)->getJson($url)->assertForbidden();
    $this->postJson($url)->assertForbidden();
    expect($mios($this->trabajador)['marca_llegada'])->toBeFalse();
});

test('el tablero del día ordena por lo que pide atención', function () {
    $this->travelTo(lunesALas('07:50'));
    Llegadas::marcarLlegada($this->negocio, $this->otro);

    $tablero = Llegadas::tablero($this->negocio, today());
    expect($tablero['cuentas'])->toBe(['a_tiempo' => 0, 'tarde' => 1, 'sin_llegar' => 1, 'descansan' => 0])
        ->and($tablero['grupos']['sin_llegar']->pluck('nombre')->all())->toBe(['Andrés Gómez'])
        ->and($tablero['grupos']['llegaron']->first()['minutos_tarde'])->toBe(20);

    // Antes de su hora todavía no cuenta como «no ha llegado».
    $temprano = Llegadas::tablero($this->negocio, today(), null, lunesALas('07:00'));
    expect($temprano['grupos']['por_llegar'])->toHaveCount(1)->and($temprano['cuentas']['sin_llegar'])->toBe(0);
    // El domingo descansan.
    expect(Llegadas::tablero($this->negocio, today()->subDay())['cuentas']['descansan'])->toBe(2);
});

test('quien viene en su día de descanso sale en «Llegaron» sin sumar a «A tiempo»', function () {
    $this->travelTo(Carbon::parse('2026-11-29 10:00')); // domingo
    Llegadas::marcarLlegada($this->negocio, $this->otro);

    $tablero = Llegadas::tablero($this->negocio, today());
    expect($tablero['cuentas'])->toBe(['a_tiempo' => 0, 'tarde' => 0, 'sin_llegar' => 0, 'descansan' => 1])
        ->and($tablero['grupos']['llegaron']->sole()['en_descanso'])->toBeTrue();
});

/** Entra al panel web como esa persona (código aprobado desde la app). */
function entrarAlPanelLlegadas($test, User $user): void
{
    $test->get('/login')->assertOk();
    AccesosWeb::aprobar(AccesoWeb::latest('id')->first()->codigo, $user);
    $test->getJson('/login/estado')->assertJsonPath('estado', 'listo');
}

test('si olvidó marcar la salida, al otro día dice a qué hora salió', function () {
    $this->travelTo(lunesALas('07:24'));
    Llegadas::marcarLlegada($this->negocio, $this->trabajador);

    $this->travelTo(Carbon::parse('2026-12-01 07:00')); // martes
    $url = '/api/negocios/'.$this->negocio->id.'/mi-llegada';
    $this->actingAs($this->trabajador)->getJson($url)->assertOk()
        ->assertJsonPath('hoy.olvido.dia', 'ayer')
        ->assertJsonPath('hoy.olvido.salida_esperada', '17:30')
        ->assertJsonPath('hoy.olvido.salida_esperada_texto', '5:30 p. m.');
    $id = $this->getJson($url)->json('hoy.olvido.id');

    $this->postJson($url.'/'.$id.'/salida-olvidada', ['hora' => '07:00'])->assertUnprocessable()->assertJsonValidationErrors('hora');
    $this->postJson($url.'/'.$id.'/salida-olvidada', ['hora' => '18:00'])->assertOk()->assertJsonPath('hoy.olvido', null);
    $this->postJson($url.'/'.$id.'/salida-olvidada', ['hora' => '18:30'])->assertUnprocessable();

    $llegada = $this->negocio->llegadas()->findOrFail($id);
    expect($llegada->salida_at->format('Y-m-d H:i'))->toBe('2026-11-30 18:00')
        ->and($llegada->salida_origen)->toBe('trabajador')
        ->and($llegada->cambios()->sole()->only(['tipo', 'user_id', 'despues']))->toEqual(['tipo' => 'salida_olvidada', 'user_id' => $this->trabajador->id, 'despues' => ['entrada' => '07:24', 'salida' => '18:00']]);
    expect(Llegadas::tablero($this->negocio, lunesALas('00:00'))['grupos']['llegaron']->sole()['salida_la_puso'])->toBe('trabajador');
});

test('una salida olvidada de hace más de una semana ya no se pregunta', function () {
    $this->travelTo(lunesALas('07:24'));
    Llegadas::marcarLlegada($this->negocio, $this->trabajador);
    $this->travelTo(Carbon::parse('2026-12-09 07:00'));
    expect(Llegadas::hoyPara($this->negocio, $this->trabajador)['olvido'])->toBeNull();
});

test('el dueño agrega o corrige una llegada con motivo y queda en el historial', function () {
    $this->travelTo(lunesALas('12:00'));
    entrarAlPanelLlegadas($this, $this->dueno);

    $this->get('/negocio/trabajadores?pestana=llegadas')->assertSee('+ Agregar llegada')->assertSee('id="corregir-llegada"', false);

    // Sin motivo no se puede.
    $this->post('/negocio/trabajadores/llegadas', ['user_id' => $this->trabajador->id, 'fecha' => '2026-11-30', 'entrada' => '07:40'])
        ->assertSessionHasErrors('motivo');
    $this->post('/negocio/trabajadores/llegadas', [
        'user_id' => $this->trabajador->id, 'fecha' => '2026-11-30', 'entrada' => '07:40', 'motivo' => 'Se le descargó el celular',
    ])->assertRedirect('/negocio/trabajadores?pestana=llegadas')->assertSessionHas('ok');

    $llegada = $this->negocio->llegadas()->where('user_id', $this->trabajador->id)->sole();
    expect($llegada->origen)->toBe('negocio')->and($llegada->minutosTarde())->toBe(10)
        ->and($llegada->cambios()->sole()->only(['tipo', 'motivo', 'user_id']))->toBe(['tipo' => 'agregada', 'motivo' => 'Se le descargó el celular', 'user_id' => $this->dueno->id]);

    // Corregir la misma: ahora con salida (no puede ser antes de la llegada ni después de ahora).
    $corregir = fn (array $datos) => $this->post('/negocio/trabajadores/llegadas', ['user_id' => $this->trabajador->id, 'fecha' => '2026-11-30', 'motivo' => 'Ajuste', ...$datos]);
    $corregir(['entrada' => '07:40', 'salida' => '07:00'])->assertSessionHasErrors('salida');
    $corregir(['entrada' => '07:40', 'salida' => '13:00'])->assertSessionHasErrors('salida');
    $corregir(['entrada' => '07:30', 'salida' => '11:45'])->assertSessionHasNoErrors();
    expect($llegada->fresh()->salida_origen)->toBe('negocio')->and($llegada->cambios()->count())->toBe(2);

    $this->get('/negocio/trabajadores?pestana=llegadas')->assertSee('✎ Corregida')->assertSee('Ismael la corrigió', false);
    // Un día que no ha llegado, no.
    $this->post('/negocio/trabajadores/llegadas', ['user_id' => $this->otro->id, 'fecha' => '2026-12-01', 'entrada' => '07:30', 'motivo' => 'x'])
        ->assertSessionHasErrors('fecha');
});

test('solo corrige quien tiene el permiso', function () {
    $this->travelTo(lunesALas('12:00'));
    Gestion::guardarPermisos($this->negocio, $this->trabajador, ['personal.llegadas']);
    entrarAlPanelLlegadas($this, $this->trabajador);

    $this->get('/negocio/trabajadores?pestana=llegadas')->assertOk()->assertSee('No han llegado')->assertDontSee('+ Agregar llegada');
    $this->post('/negocio/trabajadores/llegadas', ['user_id' => $this->otro->id, 'fecha' => '2026-11-30', 'entrada' => '07:30', 'motivo' => 'x'])->assertForbidden();

    Gestion::guardarPermisos($this->negocio, $this->trabajador, ['personal.llegadas', 'personal.corregir']);
    $this->post('/negocio/trabajadores/llegadas', ['user_id' => $this->otro->id, 'fecha' => '2026-11-30', 'entrada' => '07:30', 'motivo' => 'Lo vi llegar'])->assertSessionHas('ok');
});

test('la pestaña Llegadas muestra el tablero en la web', function () {
    $this->travelTo(lunesALas('07:50'));
    Llegadas::marcarLlegada($this->negocio, $this->otro);

    $this->get('/login')->assertOk();
    AccesosWeb::aprobar(AccesoWeb::latest('id')->first()->codigo, $this->dueno);
    $this->getJson('/login/estado')->assertJsonPath('estado', 'listo');

    $this->get('/negocio/trabajadores?pestana=llegadas')->assertOk()
        ->assertSee('data-pestana="llegadas" aria-selected="true"', false)
        ->assertSee('No han llegado')->assertSee('Sin marcar')->assertSee('Andrés Gómez')
        ->assertSee('20 min tarde')->assertSee('Llegó a las')
        ->assertDontSee('Próximamente. Aquí vas a ver');
    // Antes de la primera llegada no salen todos como «no vinieron».
    $this->get('/negocio/trabajadores?pestana=llegadas&dia=2026-11-29')->assertOk()
        ->assertSee('Ese día todavía no se marcaban las llegadas')->assertDontSee('No vinieron')->assertSee('Volver a hoy');
    // Un día del futuro vuelve a hoy.
    $this->get('/negocio/trabajadores?pestana=llegadas&dia=2027-01-01')->assertOk()->assertDontSee('Volver a hoy');
});
