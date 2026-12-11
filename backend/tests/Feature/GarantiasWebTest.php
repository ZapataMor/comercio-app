<?php

use App\Gestion\AccesosWeb;
use App\Gestion\Gestion;
use App\Models\AccesoWeb;
use App\Models\Cotizacion;
use App\Models\Negocio;
use App\Models\ReclamoGarantia;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;

/*
 * Garantías de Pedidos a la medida: la cotización dice cuántos meses, la
 * garantía corre desde la entrega, y los reclamos de un trabajo entregado se
 * llevan de recibido a resuelto (o no procede), en garantía o fuera de ella.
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

function entrarGarantias($test, User $user): void
{
    if (auth()->check()) {
        $test->post('/negocio/salir');
    }
    auth()->forgetGuards();
    $test->get('/login')->assertOk();
    AccesosWeb::aprobar(AccesoWeb::latest('id')->first()->codigo, $user);
    $test->getJson('/login/estado')->assertJsonPath('estado', 'listo');
}

/** Un trabajo aprobado y entregado por la web, con los meses de garantía dados. */
function trabajoEntregado($test, string $titulo, int $meses = 12): Cotizacion
{
    $test->post('/negocio/cotizaciones', [
        '_cotizacion' => 'nueva', 'cliente_nombre' => 'Cliente de '.$titulo, 'cliente_telefono' => '3001112233', 'titulo' => $titulo,
        'lineas' => [['descripcion' => $titulo, 'cantidad' => '1', 'precio' => '500000']], 'garantia_meses' => $meses,
    ])->assertSessionHasNoErrors();
    $c = Cotizacion::latest('id')->first();
    $test->post("/negocio/cotizaciones/{$c->id}/estado", ['accion' => 'aprobar']);
    $test->post("/negocio/trabajos/{$c->id}/estado", ['accion' => 'listo']);
    $test->post("/negocio/trabajos/{$c->id}/estado", ['accion' => 'entregar'])->assertSessionHas('ok');

    return $c->fresh();
}

function datosReclamo(array $cambios = []): array
{
    return array_merge(['_reclamo' => 'nuevo', 'problema' => 'La rueda se salió del riel', 'reportado_el' => '2026-12-10'], $cambios);
}

test('la garantía sale en la hoja, corre desde la entrega y se puede ajustar o quitar', function () {
    entrarGarantias($this, $this->dueno);
    $porton = trabajoEntregado($this, 'Portón');
    expect($porton->garantia_meses)->toBe(12)->and($porton->garantia_hasta->format('Y-m-d'))->toBe('2027-12-10')
        ->and($porton->enGarantia())->toBeTrue();
    $this->get("/negocio/cotizaciones/{$porton->id}/imprimir")->assertSee('12 meses desde la entrega');
    $this->get('/negocio/trabajos?vista=entregados')->assertSee('Garantía hasta dic. 2027')->assertSee('Registrar un reclamo de garantía');

    $this->post("/negocio/trabajos/{$porton->id}/garantia", ['garantia_meses' => 6])->assertSessionHas('ok');
    expect($porton->fresh()->garantia_hasta->format('Y-m-d'))->toBe('2027-06-10');
    $this->post("/negocio/trabajos/{$porton->id}/garantia", ['garantia_meses' => 0]);
    expect($porton->fresh()->garantia_hasta)->toBeNull()->and($porton->fresh()->enGarantia())->toBeFalse();

    // Volver a «listo» quita la garantía; sin decir los meses, la cotización trae 12.
    $reja = trabajoEntregado($this, 'Reja', 3);
    $this->post("/negocio/trabajos/{$reja->id}/estado", ['accion' => 'volver']);
    expect($reja->fresh()->garantia_hasta)->toBeNull()->and($reja->fresh()->trabajo_estado)->toBe('listo');
    $this->post('/negocio/cotizaciones', ['_cotizacion' => 'nueva', 'cliente_nombre' => 'X', 'titulo' => 'Sin decir', 'lineas' => [['descripcion' => 'a', 'cantidad' => '1', 'precio' => '1']]]);
    expect(Cotizacion::where('titulo', 'Sin decir')->value('garantia_meses'))->toBe(12);
    // Un trabajo sin entregar no se le ajusta la garantía.
    $this->post("/negocio/trabajos/{$reja->id}/garantia", ['garantia_meses' => 6])->assertSessionHasErrors('trabajo');
});

test('registrar un reclamo: solo de un trabajo entregado, con fotos y si estaba en garantía', function () {
    entrarGarantias($this, $this->dueno);
    $porton = trabajoEntregado($this, 'Portón');
    $this->post('/negocio/cotizaciones', ['_cotizacion' => 'nueva', 'cliente_nombre' => 'Y', 'titulo' => 'Sin aprobar', 'lineas' => [['descripcion' => 'a', 'cantidad' => '1', 'precio' => '1']]]);
    $sinEntregar = Cotizacion::where('titulo', 'Sin aprobar')->first();

    $this->post('/negocio/garantias', datosReclamo(['cotizacion_id' => $sinEntregar->id]))->assertSessionHasErrors('cotizacion_id');
    $this->post('/negocio/garantias', datosReclamo(['cotizacion_id' => $porton->id, 'reportado_el' => '2026-12-11']))->assertSessionHasErrors('reportado_el');

    $this->post('/negocio/garantias', datosReclamo([
        'cotizacion_id' => $porton->id, 'atiende_id' => $this->instalador->id, 'revision_fecha' => '2026-12-11', 'revision_hora' => '15:00',
        'fotos' => [UploadedFile::fake()->image('riel.jpg', 2000, 1500)],
    ]))->assertRedirect('/negocio/garantias')->assertSessionHas('ok');
    $r = ReclamoGarantia::firstOrFail();
    expect($r->codigo())->toBe('REC-0001')->and($r->estado)->toBe('recibido')->and($r->en_garantia)->toBeTrue()
        ->and($r->atiende_id)->toBe($this->instalador->id)->and($r->revision_at->format('Y-m-d H:i'))->toBe('2026-12-11 15:00')
        ->and($r->fotos)->toHaveCount(1);

    $this->get('/negocio/garantias')->assertOk()
        ->assertSeeInOrder(['REC-0001', 'En garantía', 'La rueda se salió del riel', 'Cliente de Portón', 'Revisión 11 dic.'])
        ->assertSee('Revisar');
    $this->get('/negocio/garantias?reclamar='.$porton->id)->assertOk()->assertSee('reclamo-nuevo');
    $this->get('/negocio')->assertSee('Reclamos de garantía abiertos');

    // Fuera de garantía: se registra igual, marcado.
    $this->post("/negocio/trabajos/{$porton->id}/garantia", ['garantia_meses' => 0]);
    $this->post('/negocio/garantias', datosReclamo(['cotizacion_id' => $porton->id, 'problema' => 'Óxido']))
        ->assertSessionHas('ok', fn ($m) => str_contains($m, 'ya no estaba en garantía'));
    expect(ReclamoGarantia::where('problema', 'Óxido')->value('en_garantia'))->toBeFalse();
});

test('el ciclo: revisar, resolver con lo que se hizo, no procede con motivo y reabrir', function () {
    entrarGarantias($this, $this->dueno);
    $porton = trabajoEntregado($this, 'Portón');
    $this->post('/negocio/garantias', datosReclamo(['cotizacion_id' => $porton->id]));
    $this->post('/negocio/garantias', datosReclamo(['cotizacion_id' => $porton->id, 'problema' => 'Golpe en la lámina']));
    [$rueda, $golpe] = ReclamoGarantia::orderBy('id')->get()->all();

    $this->post("/negocio/garantias/{$rueda->id}/estado", ['accion' => 'revisar'])->assertSessionHas('ok');
    expect($rueda->fresh()->estado)->toBe('en_revision');
    $this->post("/negocio/garantias/{$rueda->id}/estado", ['accion' => 'resolver'])->assertSessionHasErrors('respuesta');
    $this->post("/negocio/garantias/{$rueda->id}/estado", ['accion' => 'resolver', 'respuesta' => 'Se cambió la rueda.'])->assertSessionHas('ok');
    expect($rueda->fresh()->only(['estado', 'respuesta']))->toBe(['estado' => 'resuelto', 'respuesta' => 'Se cambió la rueda.'])
        ->and($rueda->fresh()->cerrado_at)->not->toBeNull();

    $this->post("/negocio/garantias/{$golpe->id}/estado", ['accion' => 'no_procede', 'respuesta' => 'Le pegó un carro.'])->assertSessionHas('ok');
    // Cerrado no se edita; se reabre si el problema volvió.
    $this->put("/negocio/garantias/{$golpe->id}", datosReclamo(['_reclamo' => (string) $golpe->id, 'problema' => 'Otro']))->assertSessionHasErrors('reclamo');
    $this->get('/negocio/garantias?vista=no_procede')->assertSee('«Le pegó un carro.»', false);
    $this->post("/negocio/garantias/{$rueda->id}/estado", ['accion' => 'reabrir']);
    expect($rueda->fresh()->estado)->toBe('en_revision')->and($rueda->fresh()->cerrado_at)->toBeNull();
    $this->post("/negocio/garantias/{$rueda->id}/estado", ['accion' => 'revisar'])->assertSessionHasErrors('reclamo');

    // Abierto hace más de 7 días: demorado (se cambia la fecha del aviso: mover el reloj cerraría la sesión).
    $rueda->forceFill(['reportado_el' => '2026-11-30'])->save();
    expect(ReclamoGarantia::demorados()->count())->toBe(1);
    $this->get('/negocio/garantias?vista=demorados')->assertSee('Hace 10 días');
});

test('permisos: sin medida.garantias solo se mira; otro negocio no existe', function () {
    entrarGarantias($this, $this->dueno);
    $porton = trabajoEntregado($this, 'Portón');
    $this->post('/negocio/garantias', datosReclamo(['cotizacion_id' => $porton->id]));
    $r = ReclamoGarantia::first();

    entrarGarantias($this, $this->instalador);
    $this->get('/negocio/garantias')->assertForbidden();
    Gestion::guardarPermisos($this->negocio, $this->instalador, ['medida.trabajos']);
    $this->get('/negocio/garantias')->assertOk()->assertSee('REC-0001')->assertDontSee('+ Registrar reclamo');
    $this->post("/negocio/garantias/{$r->id}/estado", ['accion' => 'revisar'])->assertForbidden();
    $this->post('/negocio/garantias', datosReclamo(['cotizacion_id' => $porton->id]))->assertForbidden();

    Gestion::guardarPermisos($this->negocio, $this->instalador, ['medida.garantias']);
    $this->post("/negocio/garantias/{$r->id}/estado", ['accion' => 'revisar'])->assertSessionHas('ok');

    $otro = User::factory()->create()->negocio()->create(['nombre' => 'Otro', 'direccion' => 'x', 'barrio' => 'y']);
    $ajena = $otro->cotizaciones()->forceCreate(['negocio_id' => $otro->id, 'numero' => 1, 'cliente_nombre' => 'X', 'titulo' => 'Ajena', 'lineas' => [], 'total' => 0, 'estado' => 'aprobada', 'trabajo_estado' => 'entregado']);
    $this->post('/negocio/garantias', datosReclamo(['cotizacion_id' => $ajena->id]))->assertSessionHasErrors('cotizacion_id');
});

test('el seeder de Grumar deja un reclamo en cada estado y trabajos con y sin garantía', function () {
    $this->negocio->update(['nombre' => 'Grumar']);
    $this->seed(\Database\Seeders\GrumarCotizacionesDemoSeeder::class);
    $this->seed(\Database\Seeders\GrumarGarantiasDemoSeeder::class);
    $this->seed(\Database\Seeders\GrumarGarantiasDemoSeeder::class); // otra vez: no duplica

    expect($this->negocio->reclamosGarantia()->pluck('estado')->sort()->values()->all())->toBe(['en_revision', 'no_procede', 'recibido', 'resuelto'])
        ->and($this->negocio->reclamosGarantia()->demorados()->count())->toBe(1)
        ->and($this->negocio->reclamosGarantia()->where('en_garantia', false)->count())->toBe(1)
        ->and($this->negocio->cotizaciones()->where('trabajo_estado', 'entregado')->count())->toBe(3);
});
