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
