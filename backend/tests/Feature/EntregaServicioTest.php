<?php

use App\Gestion\AccesosWeb;
use App\Gestion\Gestion;
use App\Models\AccesoWeb;
use App\Models\Cita;
use App\Models\User;
use App\Support\TiempoServicio;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

// Cuánto demora el negocio en entregar un encargo (un tejido: 3 días), aparte
// de lo que dura la cita.

beforeEach(function () {
    Role::findOrCreate('usuario', 'web');
    Notification::fake();
    $this->dueno = User::factory()->create();
    $this->dueno->assignRole('usuario');
    $this->negocio = $this->dueno->negocio()->create(['nombre' => 'Tejidos Wayuu', 'activo' => true]);
    $this->datos = ['nombre' => 'Mochila tejida', 'descripcion' => 'A mano', 'precio' => 90000, 'duracion_minutos' => 30];
});

afterEach(fn () => Carbon::setTestNow());

test('el comerciante pone la entrega sin límite de tiempo', function () {
    Sanctum::actingAs($this->dueno);
    $ruta = "/api/negocios/{$this->negocio->id}/servicios";
    $id = $this->postJson($ruta, [...$this->datos, 'entrega_minutos' => 4320])->assertCreated()
        ->assertJsonPath('servicio.entrega_minutos', 4320)->assertJsonPath('servicio.duracion_minutos', 30)->json('servicio.id');

    // Dos años.
    $this->putJson("{$ruta}/{$id}", [...$this->datos, 'entrega_minutos' => 24 * 43200])->assertOk()->assertJsonPath('servicio.entrega_minutos', 1036800);
    $this->putJson("{$ruta}/{$id}", [...$this->datos, 'entrega_minutos' => 0])->assertJsonValidationErrors('entrega_minutos');
    // Una app vieja no manda el campo: queda como estaba.
    $this->putJson("{$ruta}/{$id}", $this->datos)->assertOk()->assertJsonPath('servicio.entrega_minutos', 1036800);
    $this->putJson("{$ruta}/{$id}", [...$this->datos, 'entrega_minutos' => null])->assertOk()->assertJsonPath('servicio.entrega_minutos', null);
});

test('un encargo de varios días se puede agendar y la cita guarda la entrega', function () {
    Carbon::setTestNow('2026-11-09 08:00:00');
    $this->negocio->update(['horario' => ['lun' => ['abre' => '09:00', 'cierra' => '18:00']]]);
    $servicio = $this->negocio->servicios()->create([...$this->datos, 'entrega_minutos' => 4320]);
    $cliente = User::factory()->create();
    $cliente->assignRole('usuario');
    Sanctum::actingAs($cliente);
    $base = "/api/negocios/{$this->negocio->id}";
    $cita = ['servicio_id' => $servicio->id, 'profesional_id' => $this->dueno->id, 'fecha' => '2026-11-09', 'hora' => '14:00'];

    $horas = $this->getJson($base.'/disponibilidad?'.http_build_query($cita))->assertOk()->assertJsonPath('entrega_minutos', 4320)->json('horas');
    expect($horas)->toContain('14:00');
    $this->postJson($base.'/solicitudes-cita', $cita)->assertCreated()
        ->assertJsonPath('cita.entrega_minutos', 4320)->assertJsonPath('cita.hora_fin', '14:30');

    // Lo que se prometió no cambia aunque el servicio cambie después.
    $servicio->update(['entrega_minutos' => 43200]);
    $this->getJson('/api/citas')->assertOk()->assertJsonPath('citas.0.entrega_minutos', 4320);
});

test('en la web se escribe con número y unidad, y sale en el catálogo y la agenda', function () {
    Gestion::activar($this->negocio);
    $this->get('/login')->assertOk();
    AccesosWeb::aprobar(AccesoWeb::latest('id')->first()->codigo, $this->dueno);
    $this->getJson('/login/estado')->assertJsonPath('estado', 'listo');
    $web = [...$this->datos, 'permite_citas' => 1, 'disponible' => 1, 'entrega_cantidad' => '3', 'entrega_unidad' => 'dias'];

    $this->post('/negocio/catalogo/servicios', $web)->assertSessionHasNoErrors();
    $servicio = $this->negocio->servicios()->first();
    expect($servicio->entrega_minutos)->toBe(4320);
    $this->get('/negocio/catalogo?pestana=servicios')->assertOk()->assertSee('Listo en unos 3 días')->assertSee('Cita de 30 min');
    Cita::create(['negocio_id' => $this->negocio->id, 'servicio_id' => $servicio->id, 'servicio_nombre' => 'Mochila tejida', 'profesional_id' => $this->dueno->id, 'cliente_nombre' => 'Ana',
        'origen' => 'presencial', 'estado' => 'confirmada', 'inicio' => now()->addDay(), 'fin' => now()->addDay()->addMinutes(30), 'entrega_minutos' => 4320]);
    $this->get('/negocio/agenda')->assertOk()->assertSee('Listo en unos 3 días')->assertSee('hacia el '.now()->addDays(4)->format('d/m/Y'));

    $ruta = '/negocio/catalogo/servicios/'.$servicio->id;
    foreach (['0', '2,5', '-1', 'tres'] as $malo) {
        $this->put($ruta, [...$web, 'entrega_cantidad' => $malo])->assertSessionHasErrors('entrega_minutos');
    }
    // Una página abierta de antes no manda el campo: no lo borra.
    $this->put($ruta, [...$this->datos, 'permite_citas' => 1])->assertSessionHasNoErrors();
    expect($servicio->fresh()->entrega_minutos)->toBe(4320);
    $this->put($ruta, [...$web, 'entrega_cantidad' => ''])->assertSessionHasNoErrors();
    expect($servicio->fresh()->entrega_minutos)->toBeNull();
});

test('los textos dicen la unidad más grande', function () {
    expect(TiempoServicio::entrega(null))->toBeNull()
        ->and(TiempoServicio::entrega(1440))->toBe('Listo en 1 día')
        ->and(TiempoServicio::entrega(300))->toBe('Listo en unas 5 horas')
        ->and(TiempoServicio::entrega(20160))->toBe('Listo en unas 2 semanas')
        ->and(TiempoServicio::entrega(24 * 43200))->toBe('Listo en unos 24 meses')
        ->and(TiempoServicio::texto(90))->toBe('90 min')
        ->and(TiempoServicio::texto(60))->toBe('1 hora');
});

test('la migración pasa los días de la duración a la entrega', function () {
    $servicio = $this->negocio->servicios()->create($this->datos);
    $corto = $this->negocio->servicios()->create([...$this->datos, 'duracion_minutos' => 120]);
    $migracion = require database_path('migrations/2026_12_30_110000_add_entrega_minutos_to_servicios_citas.php');
    $migracion->down();
    DB::table('servicios')->where('id', $servicio->id)->update(['duracion_minutos' => 4320]);
    $migracion->up();
    expect($servicio->fresh()->only(['duracion_minutos', 'entrega_minutos']))->toBe(['duracion_minutos' => 30, 'entrega_minutos' => 4320])
        ->and($corto->fresh()->only(['duracion_minutos', 'entrega_minutos']))->toBe(['duracion_minutos' => 120, 'entrega_minutos' => null]);
});
