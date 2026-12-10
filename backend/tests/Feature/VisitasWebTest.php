<?php

use App\Gestion\AccesosWeb;
use App\Gestion\Gestion;
use App\Models\AccesoWeb;
use App\Models\Cita;
use App\Models\Cotizacion;
use App\Models\Negocio;
use App\Models\User;
use App\Models\VisitaMedida;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;

/*
 * Visitas para medir de Pedidos a la medida: se agendan sin cruzarse con
 * las citas ni con otras visitas de quien va, se anotan las medidas con
 * fotos y con eso sale la cotización en borrador.
 */
beforeEach(function () {
    Carbon::setTestNow('2026-12-10 09:00:00');
    Storage::fake('public');
    $this->dueno = User::factory()->create(['name' => 'Ismael']);
    $this->negocio = $this->dueno->negocio()->create(['nombre' => 'Latonería', 'direccion' => 'Calle 17', 'barrio' => 'Centro']);
    $this->instalador = User::factory()->create(['name' => 'Óscar']);
    $this->negocio->miembros()->attach($this->instalador->id, ['rol' => 'trabajador', 'activo' => true, ...array_fill_keys(Negocio::PERMISOS, false), 'gestionar_pedidos' => true]);
    Gestion::activar($this->negocio);
    Gestion::definirModulos($this->negocio, ['medida']);
});

afterEach(fn () => Carbon::setTestNow());

function entrarVisitas($test, User $user): void
{
    if (auth()->check()) {
        $test->post('/negocio/salir');
    }
    auth()->forgetGuards();
    $test->get('/login')->assertOk();
    AccesosWeb::aprobar(AccesoWeb::latest('id')->first()->codigo, $user);
    $test->getJson('/login/estado')->assertJsonPath('estado', 'listo');
}

function datosVisita(array $cambios = []): array
{
    return array_merge([
        '_visita' => 'nueva', 'cliente_nombre' => 'Yolanda Ipuana', 'cliente_telefono' => '3205551234',
        'direccion' => 'Calle 12 # 14-20', 'titulo' => '3 ventanas corredizas',
        'fecha' => '2026-12-11', 'hora' => '09:00', 'duracion_minutos' => 60,
    ], $cambios);
}

test('el dueño agenda una visita con quien va; sale en la lista, en la Agenda y con su consecutivo', function () {
    entrarVisitas($this, $this->dueno);
    $this->post('/negocio/visitas', datosVisita(['trabajador_id' => $this->instalador->id]))
        ->assertRedirect('/negocio/visitas')->assertSessionHas('ok');
    $this->post('/negocio/visitas', datosVisita(['titulo' => 'Portón', 'hora' => '14:00']));

    $v = VisitaMedida::where('titulo', '3 ventanas corredizas')->firstOrFail();
    expect($v->codigo())->toBe('VIS-0001')->and($v->estado)->toBe('pendiente')
        ->and($v->trabajador_id)->toBe($this->instalador->id)->and($v->creada_por)->toBe($this->dueno->id)
        ->and($v->fin->format('H:i'))->toBe('10:00')
        ->and(VisitaMedida::where('titulo', 'Portón')->value('numero'))->toBe(2);

    $this->get('/negocio/visitas')->assertOk()
        ->assertSeeInOrder(['VIS-0001', '3 ventanas corredizas', 'Óscar', 'VIS-0002', 'Portón'])
        ->assertSee('Anotar medidas');
    $this->get('/negocio/agenda')->assertOk()->assertSee('Visitas para medir')->assertSee('3 ventanas corredizas');
    $this->get('/negocio/cotizaciones')->assertOk()->assertSee(route('negocio.medida.visitas'));
});

test('a quien va no se le cruza con sus citas ni con otra visita suya', function () {
    entrarVisitas($this, $this->dueno);
    Cita::create([
        'negocio_id' => $this->negocio->id, 'profesional_id' => $this->instalador->id, 'servicio_nombre' => 'Diseño',
        'cliente_nombre' => 'Pedro', 'origen' => 'presencial', 'estado' => 'confirmada',
        'inicio' => '2026-12-11 09:30:00', 'fin' => '2026-12-11 10:15:00',
    ]);

    $this->post('/negocio/visitas', datosVisita(['trabajador_id' => $this->instalador->id]))
        ->assertSessionHasErrors(['hora' => 'Quien va ya tiene una cita en la Agenda a las 9:30 am. Elige otra hora u otra persona.']);
    expect(VisitaMedida::count())->toBe(0);

    $this->post('/negocio/visitas', datosVisita(['trabajador_id' => $this->instalador->id, 'hora' => '10:30']))->assertSessionHasNoErrors();
    $this->post('/negocio/visitas', datosVisita(['trabajador_id' => $this->instalador->id, 'hora' => '11:00', 'titulo' => 'Otra']))
        ->assertSessionHasErrors('hora');
    // A la misma hora pero sin asignar, o con otro, sí.
    $this->post('/negocio/visitas', datosVisita(['hora' => '11:00', 'titulo' => 'Otra']))->assertSessionHasNoErrors();

    // Cambiarla a su misma hora no choca consigo misma.
    $v = VisitaMedida::first();
    $this->put("/negocio/visitas/{$v->id}", datosVisita(['_visita' => (string) $v->id, 'trabajador_id' => $this->instalador->id, 'hora' => '10:30', 'titulo' => 'Ventanas (3)']))
        ->assertSessionHasNoErrors();
    expect($v->fresh()->titulo)->toBe('Ventanas (3)');

    // Un día que ya pasó no.
    $this->post('/negocio/visitas', datosVisita(['fecha' => '2026-12-09']))->assertSessionHasErrors('fecha');
});

test('anotar las medidas la deja hecha; con eso sale la cotización en borrador con copia de las fotos', function () {
    entrarVisitas($this, $this->dueno);
    $this->post('/negocio/visitas', datosVisita());
    $v = VisitaMedida::first();

    $this->post("/negocio/visitas/{$v->id}/medidas", ['_medidas' => $v->id])->assertSessionHasErrors('medidas');
    $this->post("/negocio/visitas/{$v->id}/medidas", [
        'medidas' => '3 huecos de 1,50 × 1,20 m', 'notas' => 'Aluminio color bronce.',
        'fotos' => [UploadedFile::fake()->image('hueco.jpg', 2400, 1800)],
    ])->assertSessionHas('ok');
    $v->refresh();
    expect($v->estado)->toBe('hecha')->and($v->hecha_at)->not->toBeNull()->and($v->fotos)->toHaveCount(1)
        ->and($v->porCotizar())->toBeTrue();

    $this->post("/negocio/visitas/{$v->id}/cotizar")->assertRedirect();
    $c = Cotizacion::firstOrFail();
    $v->refresh();
    expect($v->cotizacion_id)->toBe($c->id)
        ->and($c->only(['estado', 'cliente_nombre', 'cliente_telefono', 'titulo', 'medidas', 'descripcion', 'total']))->toBe([
            'estado' => 'borrador', 'cliente_nombre' => 'Yolanda Ipuana', 'cliente_telefono' => '3205551234',
            'titulo' => '3 ventanas corredizas', 'medidas' => '3 huecos de 1,50 × 1,20 m', 'descripcion' => 'Aluminio color bronce.', 'total' => 0,
        ])
        ->and($c->fotos)->toHaveCount(1)->and($c->fotos[0])->not->toBe($v->fotos[0]);
    Storage::disk('public')->assertExists(substr($c->fotos[0], strlen('/storage/')));

    // Sin precios todavía: no se puede enviar, y la tarjeta pide ponérselos.
    $this->post("/negocio/cotizaciones/{$c->id}/estado", ['accion' => 'enviar'])->assertSessionHasErrors('cotizacion');
    $this->get('/negocio/cotizaciones')->assertSee('Ponerle precios');
    // No se cotiza dos veces ni vuelve a pendiente.
    $this->post("/negocio/visitas/{$v->id}/cotizar")->assertSessionHasErrors('visita');
    $this->post("/negocio/visitas/{$v->id}/estado", ['accion' => 'reabrir'])->assertSessionHasErrors('visita');
    $this->get('/negocio/visitas?vista=hechas')->assertSee('Cotización '.$c->codigo());

    // Si se borra ese borrador, la visita queda otra vez por cotizar.
    $this->delete("/negocio/cotizaciones/{$c->id}");
    expect($v->fresh()->cotizacion_id)->toBeNull()->and($v->fresh()->porCotizar())->toBeTrue();
});

test('cancelar, reagendar y las que ya pasaron salen sin marcar (también en Inicio)', function () {
    entrarVisitas($this, $this->dueno);
    $this->post('/negocio/visitas', datosVisita(['fecha' => '2026-12-10', 'hora' => '09:30']));
    $this->post('/negocio/visitas', datosVisita(['titulo' => 'Reja']));
    [$hoy, $reja] = VisitaMedida::orderBy('id')->get()->all();

    $this->post("/negocio/visitas/{$reja->id}/estado", ['accion' => 'cancelar', 'motivo' => 'Ya no la quiere.'])->assertSessionHas('ok');
    expect($reja->fresh()->estado)->toBe('cancelada');
    $this->post("/negocio/visitas/{$reja->id}/medidas", ['medidas' => '2 m'])->assertSessionHasErrors('visita');
    $this->get('/negocio/visitas?vista=canceladas')->assertSee('«Ya no la quiere.»', false)->assertSee('Reagendar');
    $this->put("/negocio/visitas/{$reja->id}", datosVisita(['_visita' => (string) $reja->id, 'titulo' => 'Reja', 'fecha' => '2026-12-14']));
    expect($reja->fresh()->estado)->toBe('pendiente')->and($reja->fresh()->motivo_cancelacion)->toBeNull();

    Carbon::setTestNow('2026-12-10 11:00:00');
    expect($hoy->fresh()->estadoActual())->toBe('sin_marcar');
    $this->get('/negocio/visitas?vista=sin_marcar')->assertOk()->assertSee('3 ventanas corredizas')->assertDontSee('<h3 class="cot-titulo">Reja</h3>', false);
    $this->get('/negocio')->assertSee('Visitas para medir sin marcar');
});

test('permisos: sin medida.visitas solo se mira; el instalador con el permiso agenda y anota; otro negocio no existe', function () {
    entrarVisitas($this, $this->dueno);
    $this->post('/negocio/visitas', datosVisita());
    $v = VisitaMedida::first();

    entrarVisitas($this, $this->instalador);
    $this->get('/negocio/visitas')->assertForbidden();

    Gestion::guardarPermisos($this->negocio, $this->instalador, ['medida.trabajos']);
    $this->get('/negocio/visitas')->assertOk()->assertSee('VIS-0001')->assertDontSee('+ Agendar visita')->assertDontSee('Anotar medidas');
    $this->post('/negocio/visitas', datosVisita())->assertForbidden();
    $this->post("/negocio/visitas/{$v->id}/medidas", ['medidas' => '2 m'])->assertForbidden();

    Gestion::guardarPermisos($this->negocio, $this->instalador, ['medida.visitas']);
    $this->post("/negocio/visitas/{$v->id}/medidas", ['medidas' => '2 m × 1 m'])->assertSessionHas('ok');
    // Hacer la cotización necesita además «medida.cotizar».
    $this->post("/negocio/visitas/{$v->id}/cotizar")->assertForbidden();
    $this->get('/negocio/visitas?vista=hechas')->assertDontSee('Hacer la cotización con lo medido');

    $otro = User::factory()->create()->negocio()->create(['nombre' => 'Otro', 'direccion' => 'x', 'barrio' => 'y']);
    $ajena = $otro->visitasMedida()->forceCreate(['negocio_id' => $otro->id, 'numero' => 1, 'cliente_nombre' => 'X', 'direccion' => 'x', 'titulo' => 'Ajena', 'inicio' => now()->addDay()]);
    $this->post("/negocio/visitas/{$ajena->id}/medidas", ['medidas' => '1 m'])->assertNotFound();
});

test('el seeder de Grumar deja visitas en cada estado y una ya cotizada', function () {
    $this->negocio->update(['nombre' => 'Grumar']);
    $this->seed(\Database\Seeders\GrumarCotizacionesDemoSeeder::class);
    $this->seed(\Database\Seeders\GrumarVisitasDemoSeeder::class);
    $this->seed(\Database\Seeders\GrumarVisitasDemoSeeder::class); // otra vez: no duplica

    $estados = $this->negocio->visitasMedida()->get()->map->estadoActual()->countBy()->all();
    expect($estados)->toMatchArray(['pendiente' => 3, 'sin_marcar' => 1, 'hecha' => 2, 'cancelada' => 1])
        ->and($this->negocio->visitasMedida()->porCotizar()->count())->toBe(1)
        ->and($this->negocio->visitasMedida()->whereNotNull('cotizacion_id')->count())->toBe(1);
});
