<?php

use App\Gestion\AccesosWeb;
use App\Gestion\Gestion;
use App\Gestion\Inventario;
use App\Gestion\Modelos;
use App\Models\AccesoWeb;
use App\Models\Cotizacion;
use App\Models\Negocio;
use App\Models\Produccion;
use App\Models\User;
use Illuminate\Support\Carbon;

/*
 * Trabajos en curso de Pedidos a la medida: una cotización aprobada se
 * vuelve trabajo, se ordena por prioridad y entrega, avanza hasta entregado,
 * se manda a producción y, al terminarse esa producción, queda listo.
 */
beforeEach(function () {
    Carbon::setTestNow('2026-12-10 09:00:00');
    $this->dueno = User::factory()->create(['name' => 'Ismael']);
    $this->negocio = $this->dueno->negocio()->create(['nombre' => 'Latonería', 'direccion' => 'Calle 17', 'barrio' => 'Centro']);
    $this->instalador = User::factory()->create(['name' => 'Óscar']);
    $this->negocio->miembros()->attach($this->instalador->id, ['rol' => 'trabajador', 'activo' => true, ...array_fill_keys(Negocio::PERMISOS, false), 'gestionar_pedidos' => true]);
    Gestion::activar($this->negocio);
    Gestion::definirModulos($this->negocio, ['medida', 'inventario']);
});

afterEach(fn () => Carbon::setTestNow());

function entrarTrabajos($test, User $user): void
{
    if (auth()->check()) {
        $test->post('/negocio/salir');
    }
    auth()->forgetGuards();
    $test->get('/login')->assertOk();
    AccesosWeb::aprobar(AccesoWeb::latest('id')->first()->codigo, $user);
    $test->getJson('/login/estado')->assertJsonPath('estado', 'listo');
}

/** Una cotización ya enviada; con $aprobar el cliente la aceptó por la web. */
function cotizacionEnviada($test, string $titulo, ?string $entrega, bool $aprobar = true): Cotizacion
{
    $test->post('/negocio/cotizaciones', [
        '_cotizacion' => 'nueva', 'cliente_nombre' => 'Cliente de '.$titulo, 'titulo' => $titulo,
        'lineas' => [['descripcion' => $titulo, 'cantidad' => '1', 'precio' => '500000']],
        'entrega_estimada' => $entrega, 'valida_hasta' => '2026-12-30',
    ])->assertSessionHasNoErrors();
    $c = Cotizacion::latest('id')->first();
    $test->post("/negocio/cotizaciones/{$c->id}/estado", ['accion' => 'enviar']);
    if ($aprobar) {
        $test->post("/negocio/cotizaciones/{$c->id}/estado", ['accion' => 'aprobar']);
    }

    return $c->fresh();
}

test('al aprobar nace el trabajo y la lista va por prioridad y fecha, con lo atrasado marcado', function () {
    entrarTrabajos($this, $this->dueno);
    $porton = cotizacionEnviada($this, 'Portón', '2026-12-20');
    $reja = cotizacionEnviada($this, 'Reja', '2026-12-05');
    $escalera = cotizacionEnviada($this, 'Escalera', '2026-12-28');
    cotizacionEnviada($this, 'Techo', '2026-12-15', aprobar: false);

    expect($porton->trabajo_estado)->toBe('por_empezar')->and($porton->prioridad)->toBe('normal');

    $this->post("/negocio/trabajos/{$escalera->id}/plan", ['entrega_estimada' => '2026-12-28', 'prioridad' => 'urgente'])->assertSessionHas('ok');

    $this->get('/negocio/trabajos')->assertOk()
        ->assertSeeInOrder(['Escalera', 'Reja', 'Portón'])
        ->assertDontSee('Techo')
        ->assertSee('Prioridad urgente')->assertSee('Atrasado 5 días')
        ->assertSee('Trabajos en curso');
    $this->get('/negocio/trabajos?vista=atrasados')->assertOk()->assertSee('Reja')->assertDontSee('Portón');
    $this->get('/negocio')->assertOk()->assertSee('Trabajos a la medida atrasados');
    $this->get('/negocio/cotizaciones')->assertOk()->assertSee('Trabajo: por empezar');
});

test('el trabajo avanza hasta entregado, se puede devolver un paso y entregado queda fijo', function () {
    entrarTrabajos($this, $this->dueno);
    $t = cotizacionEnviada($this, 'Portón', '2026-12-20');
    $mover = fn (string $accion) => $this->from('/negocio/trabajos')->post("/negocio/trabajos/{$t->id}/estado", ['accion' => $accion]);

    $mover('entregar')->assertSessionHasErrors('trabajo');
    $mover('empezar')->assertSessionHas('ok');
    expect($t->fresh())->trabajo_estado->toBe('en_produccion')->empezado_at->not->toBeNull();
    $mover('volver');
    expect($t->fresh())->trabajo_estado->toBe('por_empezar')->empezado_at->toBeNull();
    $mover('listo');
    expect($t->fresh())->trabajo_estado->toBe('listo')->empezado_at->not->toBeNull();
    $mover('entregar');
    expect($t->fresh())->trabajo_estado->toBe('entregado')->entregado_at->not->toBeNull();

    $this->from('/negocio/trabajos')->post("/negocio/trabajos/{$t->id}/plan", ['entrega_estimada' => '2026-12-30', 'prioridad' => 'alta'])->assertSessionHasErrors('trabajo');
    $this->get('/negocio/trabajos')->assertOk()->assertDontSee('Portón');
    $this->get('/negocio/trabajos?vista=entregados')->assertOk()->assertSee('Portón')->assertSee('Entregado');
});

test('mandar a producción con un modelo; al terminarla queda como encargo y el trabajo listo', function () {
    entrarTrabajos($this, $this->dueno);
    $varilla = $this->negocio->articulosInventario()->create(['nombre' => 'Varilla', 'tipo' => 'material', 'unidad' => 'unidad']);
    Inventario::mover($varilla, 'entrada', 20);
    $modelo = Modelos::guardar($this->negocio, null, ['nombre' => 'Reja de ventana'], [$varilla->id => 6]);
    $t = cotizacionEnviada($this, 'Rejas para la casa', '2026-12-20');

    $this->post("/negocio/trabajos/{$t->id}/produccion", ['modelo_id' => $modelo->id, 'cantidad' => '2'])
        ->assertRedirect('/negocio/inventario/produccion');
    $p = Produccion::latest('id')->first();
    expect($p)->cotizacion_id->toBe($t->id)->estado->toBe(Produccion::POR_HACER)->nota->toBe('Para COT-0001 de Cliente de Rejas para la casa')
        ->and($p->materiales->first()->pivot->cantidad)->toEqual(12)
        ->and($t->fresh()->trabajo_estado)->toBe('en_produccion');
    $this->get('/negocio/trabajos')->assertSee('Producción:')->assertSee('por hacer')->assertDontSee('Anotar en producción');

    $this->put("/negocio/inventario/produccion/{$p->id}", [
        'accion' => 'terminar', 'cantidad' => '2', 'materiales' => [['articulo_id' => $varilla->id, 'cantidad' => '12']],
    ])->assertRedirect('/negocio/inventario/produccion')->assertSessionHas('ok');

    expect($p->fresh()->estado)->toBe(Produccion::ENCARGO)
        ->and($t->fresh()->trabajo_estado)->toBe('listo')
        ->and((float) $varilla->fresh()->cantidad)->toEqual(8.0);
});

test('sin modelo se anota con el nombre del trabajo; sin inventario no se puede', function () {
    entrarTrabajos($this, $this->dueno);
    $t = cotizacionEnviada($this, 'Baranda', null);

    $this->post("/negocio/trabajos/{$t->id}/produccion", ['modelo_id' => '', 'cantidad' => '1'])->assertRedirect();
    expect(Produccion::first())->nombre->toBe('Baranda')->cotizacion_id->toBe($t->id);

    Gestion::definirModulos($this->negocio, ['medida']);
    $otro = cotizacionEnviada($this, 'Puerta', null);
    $this->post("/negocio/trabajos/{$otro->id}/produccion", ['cantidad' => '1'])->assertForbidden();
    $this->get('/negocio/trabajos')->assertOk()->assertDontSee('Mandar a producción');
});

test('permisos: mirar con el módulo, llevar con medida.trabajos, y nada de otro negocio', function () {
    entrarTrabajos($this, $this->dueno);
    $t = cotizacionEnviada($this, 'Portón', '2026-12-20');

    entrarTrabajos($this, $this->instalador);
    $this->get('/negocio/trabajos')->assertForbidden();

    Gestion::guardarPermisos($this->negocio, $this->instalador, ['medida.cotizar']);
    $this->get('/negocio/trabajos')->assertOk()->assertSee('Portón')->assertDontSee('Empezar');
    $this->post("/negocio/trabajos/{$t->id}/estado", ['accion' => 'empezar'])->assertForbidden();

    Gestion::guardarPermisos($this->negocio, $this->instalador, ['medida.trabajos']);
    $this->post("/negocio/trabajos/{$t->id}/estado", ['accion' => 'empezar'])->assertRedirect();
    expect($t->fresh()->trabajo_estado)->toBe('en_produccion');
    // Sin «produccion.gestionar» no manda a producción.
    $this->post("/negocio/trabajos/{$t->id}/produccion", ['cantidad' => '1'])->assertForbidden();

    $otro = User::factory()->create()->negocio()->create(['nombre' => 'Otro', 'direccion' => 'x', 'barrio' => 'y']);
    $ajeno = $otro->cotizaciones()->forceCreate(['negocio_id' => $otro->id, 'numero' => 1, 'cliente_nombre' => 'X', 'titulo' => 'Ajeno', 'lineas' => [], 'total' => 0, 'estado' => 'aprobada', 'trabajo_estado' => 'por_empezar']);
    $this->post("/negocio/trabajos/{$ajeno->id}/estado", ['accion' => 'empezar'])->assertNotFound();

    // Una cotización sin aprobar no es un trabajo.
    entrarTrabajos($this, $this->dueno);
    $sinAprobar = cotizacionEnviada($this, 'Techo', null, aprobar: false);
    $this->post("/negocio/trabajos/{$sinAprobar->id}/estado", ['accion' => 'empezar'])->assertNotFound();
});

test('el seeder de Grumar deja trabajos en cada paso', function () {
    $this->negocio->update(['nombre' => 'Grumar']);
    $this->seed(\Database\Seeders\GrumarCotizacionesDemoSeeder::class);

    $pasos = $this->negocio->cotizaciones()->whereNotNull('trabajo_estado')->pluck('trabajo_estado')->countBy()->all();
    expect($pasos)->toMatchArray(['por_empezar' => 2, 'en_produccion' => 1, 'listo' => 1, 'entregado' => 1])
        ->and($this->negocio->cotizaciones()->atrasados()->count())->toBe(1);
});
