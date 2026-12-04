<?php

use App\Gestion\AccesosWeb;
use App\Gestion\Gestion;
use App\Gestion\Herramientas;
use App\Models\AccesoWeb;
use App\Models\Herramienta;
use App\Models\InventarioArticulo;
use App\Models\Negocio;
use App\Models\User;
use Illuminate\Support\Facades\Notification;
use Illuminate\Validation\ValidationException;

beforeEach(function () {
    Notification::fake();
    $this->dueno = User::factory()->create(['name' => 'Ismael']);
    $this->negocio = $this->dueno->negocio()->create(['nombre' => 'Grumar', 'direccion' => 'Calle 10', 'barrio' => 'Centro']);
    $this->trabajador = User::factory()->create(['name' => 'Ayudante']);
    $this->negocio->miembros()->attach($this->trabajador->id, ['rol' => 'trabajador', 'activo' => true, ...array_fill_keys(Negocio::PERMISOS, false)]);
    Gestion::activar($this->negocio);
    Gestion::definirModulos($this->negocio, ['inventario']);
});

function entrarParaHerramientas($test, User $user): void
{
    $test->get('/login')->assertOk();
    AccesosWeb::aprobar(AccesoWeb::latest('id')->first()->codigo, $user);
    $test->getJson('/login/estado')->assertJsonPath('estado', 'listo');
}

function pulidoras(Negocio $negocio, int $n = 2, array $datos = []): InventarioArticulo
{
    $a = $negocio->articulosInventario()->create(['tipo' => 'herramienta', 'nombre' => 'Pulidora 4 1/2"', 'unidad' => 'unidad', 'costo' => 289000]);
    Herramientas::agregar($a, $n, $negocio->user, $datos);

    return $a->fresh();
}

test('al crear una herramienta cada unidad recibe su código y su hoja de vida', function () {
    entrarParaHerramientas($this, $this->dueno);

    $this->from('/negocio/inventario?tipo=herramienta')->post('/negocio/inventario', [
        '_articulo' => 'nuevo', 'tipo' => 'herramienta', 'nombre' => 'Pulidora 4 1/2"', 'unidad' => 'unidad',
        'cantidad' => '3', 'costo' => '$ 289.000', 'cada_dias' => '60',
    ])->assertSessionHas('ok');

    $a = $this->negocio->articulosInventario()->firstOrFail();
    expect($a->cantidad)->toBe(3.0)
        ->and($a->herramientas->pluck('codigo')->all())->toBe(['PUL-01', 'PUL-02', 'PUL-03'])
        ->and($a->herramientas->first()->costo)->toBe(289000)
        ->and($a->herramientas->first()->proximo_mantenimiento->toDateString())->toBe(today()->addDays(60)->toDateString())
        ->and($a->herramientas->first()->eventos()->pluck('tipo')->all())->toBe(['alta'])
        ->and($a->movimientos()->first()->nota)->toBe('Llegaron: PUL-01 a PUL-03');

    $this->get('/negocio/inventario?tipo=herramienta')->assertOk()->assertSee('PUL-02')->assertSee('Llegaron más')->assertDontSee('Registrar un movimiento');
});

test('las herramientas se cuentan enteras y no se mueven como un material', function () {
    entrarParaHerramientas($this, $this->dueno);
    $this->post('/negocio/inventario', ['tipo' => 'herramienta', 'nombre' => 'Taladro', 'unidad' => 'unidad', 'cantidad' => '2,5'])
        ->assertSessionHasErrors('cantidad');

    $a = pulidoras($this->negocio);
    $this->post("/negocio/inventario/{$a->id}/movimientos", ['tipo' => 'salida', 'cantidad' => 1])->assertSessionHasErrors('cantidad');
    $this->postJson("/negocio/inventario/{$a->id}/movimientos", ['tipo' => 'salida', 'cantidad' => 1])->assertStatus(422);
    expect($a->fresh()->cantidad)->toBe(2.0);

    // Ya creada no cambia de tipo.
    $this->put("/negocio/inventario/{$a->id}", ['tipo' => 'material', 'nombre' => 'Pulidora', 'unidad' => 'unidad'])->assertSessionHas('ok');
    expect($a->fresh()->tipo)->toBe('herramienta');
});

test('las que llegan siguen la numeración y suman a la existencia', function () {
    entrarParaHerramientas($this, $this->dueno);
    $a = pulidoras($this->negocio);

    $this->post("/negocio/inventario/{$a->id}/herramientas", ['cantidad' => 2, 'comprada_el' => today()->subDays(3)->toDateString(), 'costo' => '310.000'])
        ->assertSessionHas('ok', 'Se añadieron PUL-03 a PUL-04 a «Pulidora 4 1/2"».');

    expect($a->fresh()->cantidad)->toBe(4.0)
        ->and(Herramienta::where('codigo', 'PUL-04')->value('costo'))->toBe(310000)
        ->and(Herramienta::where('codigo', 'PUL-04')->first()->eventos()->first()->fecha->toDateString())->toBe(today()->subDays(3)->toDateString());

    // Otro tipo con las mismas letras no repite códigos.
    $otra = $this->negocio->articulosInventario()->create(['tipo' => 'herramienta', 'nombre' => 'Pulidora 7"', 'unidad' => 'unidad']);
    expect(Herramientas::agregar($otra, 1)->first()->codigo)->toBe('PUL-05');
});

test('un mantenimiento queda en la hoja de vida y calcula el próximo', function () {
    entrarParaHerramientas($this, $this->dueno);
    $h = pulidoras($this->negocio, 1, ['cada_dias' => 60])->herramientas->first();
    Herramientas::cambiarEstado($h, 'danada', $this->dueno, 'Se le partió el cable.');

    $this->post("/negocio/inventario/herramientas/{$h->id}/mantenimientos", [
        'fecha' => today()->subDays(2)->toDateString(), 'clase' => 'reparacion', 'descripcion' => 'Cable nuevo',
        'costo' => '$ 35.000', 'hecho_por' => 'Taller La 15', 'queda_lista' => '1',
    ])->assertRedirect("/negocio/inventario?tipo=herramienta&herramienta={$h->id}&pestana=mantenimientos");

    $h->refresh();
    $m = $h->mantenimientos()->first();
    expect($h->estado)->toBe('disponible')
        ->and($h->proximo_mantenimiento->toDateString())->toBe(today()->subDays(2)->addDays(60)->toDateString())
        ->and($m->costo)->toBe(35000)->and($m->hecho_por)->toBe('Taller La 15')->and($m->estado_despues)->toBe('disponible');

    $this->post("/negocio/inventario/herramientas/{$h->id}/mantenimientos", ['fecha' => today()->addDay()->toDateString(), 'clase' => 'preventivo', 'descripcion' => 'X'])
        ->assertSessionHasErrors('fecha');

    $this->get("/negocio/inventario?tipo=herramienta&herramienta={$h->id}")->assertOk()
        ->assertSee('PUL-01')->assertSee('Reparación')->assertSee('Cable nuevo')->assertSee('Lo hizo Taller La 15')
        ->assertSee('Pasó a «Dañada»')->assertSee('$ 35.000');

    // Borrar el mantenimiento vuelve a calcular el próximo desde la compra.
    $this->delete("/negocio/inventario/herramientas/{$h->id}/eventos/{$m->id}")->assertSessionHas('ok')
        ->assertRedirect("/negocio/inventario?tipo=herramienta&herramienta={$h->id}&pestana=mantenimientos");
    expect($h->fresh()->mantenimientos()->count())->toBe(0);
    $alta = $h->eventos()->where('tipo', 'alta')->first();
    $this->delete("/negocio/inventario/herramientas/{$h->id}/eventos/{$alta->id}")->assertSessionHasErrors('evento');
});

test('el mantenimiento vencido sale en la pestaña', function () {
    entrarParaHerramientas($this, $this->dueno);
    $a = pulidoras($this->negocio, 2);
    $h = $a->herramientas->first();
    $h->forceFill(['proximo_mantenimiento' => today()->subDays(3)])->save();

    expect($h->mantenimiento())->toBe('vencido')->and($h->mantenimientoTexto())->toBe('Mantenimiento vencido hace 3 días');
    $this->get('/negocio/inventario?tipo=herramienta')->assertOk()->assertSee('1 por mantener');
    $this->get('/negocio/inventario?tipo=herramienta&estado=vencidos')->assertOk()->assertSee('Pulidora');
});

test('dar de baja pide el motivo, saca de la existencia y no se deshace', function () {
    entrarParaHerramientas($this, $this->dueno);
    $a = pulidoras($this->negocio, 2);
    $h = $a->herramientas->first();

    $this->post("/negocio/inventario/herramientas/{$h->id}/estado", ['estado' => 'baja'])->assertSessionHasErrors('nota');
    $this->post("/negocio/inventario/herramientas/{$h->id}/estado", ['estado' => 'baja', 'nota' => 'Se perdió en la obra'])->assertSessionHas('ok');

    expect($h->fresh()->estado)->toBe('baja')->and($h->fresh()->baja_at)->not->toBeNull()
        ->and($a->fresh()->cantidad)->toBe(1.0)
        ->and($a->movimientos()->latest('id')->first()->nota)->toBe('De baja PUL-01: Se perdió en la obra');

    $this->post("/negocio/inventario/herramientas/{$h->id}/estado", ['estado' => 'disponible'])->assertSessionHasErrors('estado');
    expect($a->fresh()->cantidad)->toBe(1.0);
});

test('solo se le asigna a alguien del equipo', function () {
    entrarParaHerramientas($this, $this->dueno);
    $h = pulidoras($this->negocio, 1)->herramientas->first();
    $extrano = User::factory()->create();

    $this->post("/negocio/inventario/herramientas/{$h->id}/responsable", ['user_id' => $extrano->id])->assertSessionHasErrors('user_id');
    $this->post("/negocio/inventario/herramientas/{$h->id}/responsable", ['user_id' => $this->trabajador->id])->assertSessionHas('ok');
    expect($h->fresh()->user_id)->toBe($this->trabajador->id)
        ->and($h->eventos()->where('tipo', 'asignacion')->first()->descripcion)->toBe('Ahora la tiene Ayudante.');

    $this->post("/negocio/inventario/herramientas/{$h->id}/responsable", ['user_id' => ''])->assertSessionHas('ok');
    expect($h->fresh()->user_id)->toBeNull();
});

test('el trabajador ve la hoja de vida con «ver» y solo anota con «editar»', function () {
    $h = pulidoras($this->negocio, 1)->herramientas->first();
    $this->negocio->miembros()->updateExistingPivot($this->trabajador->id, ['gestionar_pedidos' => true]);
    Gestion::guardarPermisos($this->negocio, $this->trabajador, ['inventario.ver']);
    entrarParaHerramientas($this, $this->trabajador);

    $this->get("/negocio/inventario?tipo=herramienta&herramienta={$h->id}")->assertOk()->assertSee('PUL-01')->assertDontSee('Anotar mantenimiento');
    $this->post("/negocio/inventario/herramientas/{$h->id}/notas", ['texto' => 'Hola'])->assertForbidden();
    $this->post("/negocio/inventario/{$h->articulo_id}/herramientas", ['cantidad' => 1])->assertForbidden();

    Gestion::guardarPermisos($this->negocio, $this->trabajador, ['inventario.ver', 'inventario.editar']);
    $this->post("/negocio/inventario/herramientas/{$h->id}/notas", ['texto' => 'Hace ruido al arrancar'])->assertSessionHas('ok');
    expect($h->eventos()->where('tipo', 'nota')->value('descripcion'))->toBe('Hace ruido al arrancar');
});

test('no se toca la herramienta de otro negocio', function () {
    $otro = User::factory()->create()->negocio()->create(['nombre' => 'Otro', 'direccion' => 'Calle 1', 'barrio' => 'Centro']);
    $ajena = pulidoras($otro, 1);
    $h = $ajena->herramientas->first();
    entrarParaHerramientas($this, $this->dueno);

    $this->get("/negocio/inventario/herramientas/{$h->id}")->assertNotFound();
    $this->get("/negocio/inventario/herramientas/{$h->id}?imprimir=1")->assertNotFound();
    // En la lista, una herramienta ajena no abre nada.
    $this->get("/negocio/inventario?tipo=herramienta&herramienta={$h->id}")->assertOk()->assertDontSee('data-hoja-abierta', false)->assertDontSee('PUL-01');
    $this->get("/negocio/inventario?tipo=herramienta&herramienta={$h->id}&parcial=hoja")->assertHeader('X-Parcial', 'hoja')->assertSee('ya no está')->assertDontSee('PUL-01');
    $this->post("/negocio/inventario/herramientas/{$h->id}/estado", ['estado' => 'danada', 'nota' => 'x'])->assertNotFound();
    $this->post("/negocio/inventario/{$ajena->id}/herramientas", ['cantidad' => 1])->assertNotFound();
});

test('un material no recibe herramientas', function () {
    $m = $this->negocio->articulosInventario()->create(['tipo' => 'material', 'nombre' => 'Tubo', 'unidad' => 'unidad']);
    expect(fn () => Herramientas::agregar($m, 1))->toThrow(ValidationException::class);
    expect(Herramientas::prefijo('Équipo de soldar'))->toBe('EQU')->and(Herramientas::prefijo('3M'))->toBe('MXX')->and(Herramientas::prefijo('123'))->toBe('HER');
});

test('la hoja de vida se abre en un modal sobre Herramientas, por etapas, y cada acción vuelve a la suya', function () {
    entrarParaHerramientas($this, $this->dueno);
    $h = pulidoras($this->negocio, 1, ['cada_dias' => 60])->herramientas->first();
    Herramientas::mantenimiento($h, ['fecha' => today()->toDateString(), 'clase' => 'preventivo', 'descripcion' => 'Carbones nuevos'], $this->dueno);
    Herramientas::nota($h, 'Hace ruido al arrancar', $this->dueno);
    $url = "/negocio/inventario/herramientas/{$h->id}";
    $hoja = "/negocio/inventario?tipo=herramienta&herramienta={$h->id}";

    // La lista lleva a la hoja dentro de la misma página, no a otra.
    $this->get('/negocio/inventario?tipo=herramienta')->assertOk()
        ->assertSee('href="'.e(url($hoja)).'" data-hoja="'.$h->id.'"', false)
        ->assertSee('id="herramienta-hoja"', false)->assertDontSee('data-hoja-abierta', false);

    // Con ?herramienta= llega abierta, en la ficha; las otras etapas vienen escondidas, con sus totales en las pestañas.
    $this->get($hoja)->assertOk()
        ->assertSee('data-hoja-abierta', false)->assertSee('data-hoja-volver="articulo-'.$h->articulo_id.'"', false)
        ->assertSee('id="etapa-ficha" aria-labelledby="pestana-ficha" class="herr-etapa" >', false)
        ->assertSee('id="etapa-mantenimientos" aria-labelledby="pestana-mantenimientos" class="herr-etapa"  hidden', false)
        ->assertSee('Mantenimientos <span class="bloque-cuenta">1</span>', false)
        ->assertSee('Historial <span class="bloque-cuenta">3</span>', false);

    // ?pestana= abre otra etapa; una desconocida vuelve a la ficha.
    $this->get("{$hoja}&pestana=mantenimientos")->assertSee('id="etapa-mantenimientos" aria-labelledby="pestana-mantenimientos" class="herr-etapa" >', false)
        ->assertSee('id="etapa-ficha" aria-labelledby="pestana-ficha" class="herr-etapa"  hidden', false);
    $this->get("{$hoja}&pestana=otra")->assertSee('id="etapa-ficha" aria-labelledby="pestana-ficha" class="herr-etapa" >', false);

    // La dirección vieja de la hoja lleva al modal.
    $this->get($url)->assertRedirect($hoja);
    $this->get("{$url}?pestana=uso")->assertRedirect("{$hoja}&pestana=uso");

    // Cada acción vuelve a su etapa.
    $this->put($url, ['serial' => 'X1'])->assertRedirect($hoja);
    $this->post("{$url}/responsable", ['user_id' => $this->trabajador->id])->assertRedirect("{$hoja}&pestana=uso");
    $this->post("{$url}/estado", ['estado' => 'en_uso'])->assertRedirect("{$hoja}&pestana=uso");
    $this->post("{$url}/notas", ['texto' => 'Otra'])->assertRedirect("{$hoja}&pestana=historial");
    // …y si venía de la lista con filtros, a esa misma lista.
    $this->from("/negocio/inventario?tipo=herramienta&buscar=Pul&herramienta={$h->id}&pestana=ficha")->post("{$url}/notas", ['texto' => 'Otra más'])
        ->assertRedirect("/negocio/inventario?tipo=herramienta&buscar=Pul&herramienta={$h->id}&pestana=historial");

    // Si un formulario vuelve con errores, la hoja se abre en su etapa, con el error adentro.
    $this->from('/negocio/inventario?tipo=herramienta')->post("{$url}/estado", ['estado' => 'danada', '_form' => 'estado', '_herramienta' => $h->id])
        ->assertRedirect('/negocio/inventario?tipo=herramienta')->assertSessionHasErrors('nota');
    $this->get('/negocio/inventario?tipo=herramienta')->assertSee('data-hoja-abierta', false)
        ->assertSee('id="etapa-uso" aria-labelledby="pestana-uso" class="herr-etapa" >', false)
        ->assertSee('id="herr-cambiar-estado"  open', false);

    // Sola (?parcial=hoja, al abrirla y en vivo): «Estado y uso» trae solo lo suyo; el historial, todo.
    $etapas = $this->get("{$hoja}&parcial=hoja")->assertOk()->assertHeader('X-Parcial', 'hoja')
        ->assertDontSee('<html', false)->assertSee('role="tablist"', false)->getContent();
    $uso = str($etapas)->between('id="etapa-uso"', 'id="etapa-historial"');
    expect((string) $uso)->toContain('Ahora la tiene Ayudante')->not->toContain('Carbones nuevos')->not->toContain('Hace ruido al arrancar')
        ->and((string) str($etapas)->after('id="etapa-historial"'))->toContain('Carbones nuevos', 'Hace ruido al arrancar', 'Ahora la tiene Ayudante');

    // Impresa: todas las etapas, sin formularios ni botones.
    $this->get("{$url}?imprimir=1")->assertOk()->assertSee('hoja-impresa', false)->assertSee('Carbones nuevos')
        ->assertDontSee('<form', false)->assertDontSee('panel-lateral', false);
});
