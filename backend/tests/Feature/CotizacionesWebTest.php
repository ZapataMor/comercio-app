<?php

use App\Gestion\AccesosWeb;
use App\Gestion\Gestion;
use App\Models\AccesoWeb;
use App\Models\Cotizacion;
use App\Models\Negocio;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;

/*
 * Pedidos a la medida en el panel web: las cotizaciones. Crear con líneas
 * (el total lo calcula el servidor), cambiarlas mientras el cliente no
 * responda, marcar la respuesta, la hoja para imprimir y los permisos.
 */
beforeEach(function () {
    Carbon::setTestNow('2026-12-10 09:00:00');
    Storage::fake('public');
    $this->dueno = User::factory()->create(['name' => 'Ismael']);
    $this->negocio = $this->dueno->negocio()->create(['nombre' => 'Latonería', 'direccion' => 'Calle 17', 'barrio' => 'Centro', 'telefono' => '3000000032']);
    $this->vendedor = User::factory()->create(['name' => 'Karina']);
    $this->negocio->miembros()->attach($this->vendedor->id, ['rol' => 'trabajador', 'activo' => true, ...array_fill_keys(Negocio::PERMISOS, false), 'gestionar_pedidos' => true]);
    Gestion::activar($this->negocio);
    Gestion::definirModulos($this->negocio, ['medida']);
});

afterEach(fn () => Carbon::setTestNow());

function entrarCotizaciones($test, User $user): void
{
    if (auth()->check()) {
        $test->post('/negocio/salir');
    }
    auth()->forgetGuards();
    $test->get('/login')->assertOk();
    AccesosWeb::aprobar(AccesoWeb::latest('id')->first()->codigo, $user);
    $test->getJson('/login/estado')->assertJsonPath('estado', 'listo');
}

/** Lo que manda el formulario de una cotización. */
function datosCotizacion(array $cambios = []): array
{
    return array_merge([
        '_cotizacion' => 'nueva',
        'cliente_nombre' => 'Carlos Pérez',
        'cliente_telefono' => '3004567812',
        'titulo' => 'Portón corredizo',
        'medidas' => '3 × 2,20 m',
        'lineas' => [
            ['descripcion' => 'Portón en lámina cal. 18', 'cantidad' => '1', 'precio' => '2.800.000'],
            ['descripcion' => 'Baranda por metro', 'cantidad' => '2,5', 'precio' => '100.000'],
            ['descripcion' => '', 'cantidad' => '1', 'precio' => ''], // fila vacía: se ignora
        ],
        'entrega_estimada' => '2027-01-10',
        'valida_hasta' => '2026-12-25',
        'notas' => '50 % de anticipo.',
    ], $cambios);
}

test('el dueño crea una cotización: consecutivo, total del servidor y fotos', function () {
    entrarCotizaciones($this, $this->dueno);

    $this->get('/negocio/cotizaciones')->assertOk()->assertSee('Todavía no hay cotizaciones.')->assertSee('+ Nueva cotización');
    $this->post('/negocio/cotizaciones', datosCotizacion(['fotos' => [UploadedFile::fake()->image('porton.jpg', 800, 600)]]))
        ->assertRedirect('/negocio/cotizaciones')->assertSessionHas('ok');
    $this->post('/negocio/cotizaciones', datosCotizacion(['titulo' => 'Reja', 'lineas' => [['descripcion' => 'Reja', 'cantidad' => '1', 'precio' => '90000']]]));

    $c = Cotizacion::orderBy('numero')->first();
    expect($c->numero)->toBe(1)
        ->and($c->codigo())->toBe('COT-0001')
        ->and($c->estado)->toBe('borrador')
        ->and($c->total)->toBe(3050000)
        ->and($c->lineas)->toHaveCount(2)
        ->and($c->lineas[1])->toBe(['descripcion' => 'Baranda por metro', 'cantidad' => 2.5, 'precio' => 100000])
        ->and($c->fotos)->toHaveCount(1)
        ->and($c->creada_por)->toBe($this->dueno->id)
        ->and(Cotizacion::max('numero'))->toBe(2);
    Storage::disk('public')->assertExists(substr($c->fotos[0], strlen('/storage/')));

    $this->get('/negocio/cotizaciones')->assertOk()
        ->assertSee('COT-0001')->assertSee('Portón corredizo')->assertSee('$ 3.050.000')->assertSee('Marcar enviada');
    $this->get('/negocio/cotizaciones?buscar=reja')->assertOk()->assertSee('COT-0002')->assertDontSee('COT-0001');
});

test('sin líneas o con datos malos no se guarda', function () {
    entrarCotizaciones($this, $this->dueno);

    $this->from('/negocio/cotizaciones')->post('/negocio/cotizaciones', datosCotizacion(['lineas' => [['descripcion' => '', 'cantidad' => '', 'precio' => '']]]))
        ->assertRedirect('/negocio/cotizaciones')->assertSessionHasErrors('lineas');
    $this->from('/negocio/cotizaciones')->post('/negocio/cotizaciones', datosCotizacion(['lineas' => [['descripcion' => 'Portón', 'cantidad' => '0', 'precio' => '100']]]))
        ->assertSessionHasErrors('lineas.0.cantidad');
    $this->from('/negocio/cotizaciones')->post('/negocio/cotizaciones', datosCotizacion(['cliente_nombre' => '']))
        ->assertSessionHasErrors('cliente_nombre');

    expect(Cotizacion::count())->toBe(0);
});

test('el ciclo: enviar, volver a borrador, rechazar con motivo y aprobar; lo respondido queda fijo', function () {
    entrarCotizaciones($this, $this->dueno);
    $this->post('/negocio/cotizaciones', datosCotizacion());
    $this->post('/negocio/cotizaciones', datosCotizacion(['titulo' => 'Escalera']));
    [$porton, $escalera] = Cotizacion::orderBy('numero')->get()->all();
    $estado = fn (Cotizacion $c, string $accion, array $mas = []) => $this->from('/negocio/cotizaciones')->post("/negocio/cotizaciones/{$c->id}/estado", ['accion' => $accion] + $mas);

    $estado($porton, 'enviar')->assertSessionHas('ok');
    expect($porton->fresh()->estado)->toBe('enviada')->and($porton->fresh()->enviada_at)->not->toBeNull();
    $estado($porton, 'enviar')->assertSessionHasErrors('cotizacion');
    $estado($porton, 'borrador');
    expect($porton->fresh()->estado)->toBe('borrador')->and($porton->fresh()->enviada_at)->toBeNull();

    $estado($porton, 'enviar');
    $estado($porton, 'rechazar')->assertSessionHasErrors('motivo_rechazo');
    $estado($porton, 'rechazar', ['motivo_rechazo' => 'Le pareció caro'])->assertSessionHas('ok');
    expect($porton->fresh())->estado->toBe('rechazada')->motivo_rechazo->toBe('Le pareció caro');

    $estado($escalera, 'enviar');
    $estado($escalera, 'aprobar');
    expect($escalera->fresh()->estado)->toBe('aprobada');

    // Ya respondidas: no se cambian ni se borran.
    $this->from('/negocio/cotizaciones')->put("/negocio/cotizaciones/{$escalera->id}", datosCotizacion(['_cotizacion' => (string) $escalera->id, 'titulo' => 'Otra']))
        ->assertSessionHasErrors('cotizacion');
    $this->from('/negocio/cotizaciones')->delete("/negocio/cotizaciones/{$porton->id}")->assertSessionHasErrors('cotizacion');
    expect($escalera->fresh()->titulo)->toBe('Escalera')->and(Cotizacion::count())->toBe(2);

    $this->get('/negocio/cotizaciones?estado=aprobada')->assertOk()->assertSee('Escalera')->assertDontSee('No se hizo: Le pareció caro');
    $this->get('/negocio/cotizaciones?estado=rechazada')->assertOk()->assertSee('No se hizo: Le pareció caro');
});

test('editar cambia líneas y fotos; borrar un borrador quita sus fotos', function () {
    entrarCotizaciones($this, $this->dueno);
    $this->post('/negocio/cotizaciones', datosCotizacion(['fotos' => [UploadedFile::fake()->image('a.jpg'), UploadedFile::fake()->image('b.jpg')]]));
    $c = Cotizacion::first();
    [$queda, $sale] = $c->fotos;

    $this->put("/negocio/cotizaciones/{$c->id}", datosCotizacion([
        '_cotizacion' => (string) $c->id,
        'lineas' => [['descripcion' => 'Portón', 'cantidad' => '1', 'precio' => '3.000.000']],
        'conservar_fotos' => [$queda],
    ]))->assertRedirect('/negocio/cotizaciones');

    $c->refresh();
    expect($c->total)->toBe(3000000)->and($c->fotos)->toBe([$queda])->and($c->numero)->toBe(1);
    Storage::disk('public')->assertMissing(substr($sale, strlen('/storage/')));

    $this->delete("/negocio/cotizaciones/{$c->id}")->assertRedirect('/negocio/cotizaciones');
    expect(Cotizacion::count())->toBe(0);
    Storage::disk('public')->assertMissing(substr($queda, strlen('/storage/')));
});

test('una enviada cuyo precio ya no vale sale vencida y se filtra así', function () {
    entrarCotizaciones($this, $this->dueno);
    $this->post('/negocio/cotizaciones', datosCotizacion(['valida_hasta' => '2026-12-15']));
    $c = Cotizacion::first();
    $this->post("/negocio/cotizaciones/{$c->id}/estado", ['accion' => 'enviar']);

    // Pasaron los días (sin mover el reloj: la sesión del navegador vencería).
    $c->forceFill(['valida_hasta' => '2026-12-09'])->save();
    expect($c->fresh()->estadoActual())->toBe('vencida');
    $this->get('/negocio/cotizaciones?estado=vencida')->assertOk()->assertSee('COT-0001')->assertSee('Vencida');
    $this->get('/negocio/cotizaciones?estado=enviada')->assertOk()->assertDontSee('COT-0001');
    // El cliente aceptó tarde: el negocio decide y la puede aprobar.
    $this->post("/negocio/cotizaciones/{$c->id}/estado", ['accion' => 'aprobar'])->assertSessionHas('ok');
    expect($c->fresh()->estado)->toBe('aprobada');
});

test('la hoja para el cliente lleva el negocio, las líneas y el total', function () {
    entrarCotizaciones($this, $this->dueno);
    $this->post('/negocio/cotizaciones', datosCotizacion());
    $c = Cotizacion::first();

    $this->get("/negocio/cotizaciones/{$c->id}/imprimir")->assertOk()
        ->assertSee('Latonería')->assertSee('3000000032')->assertSee('COT-0001')->assertSee('Carlos Pérez')
        ->assertSee('Baranda por metro')->assertSee('2,5')->assertSee('$ 250.000')->assertSee('$ 3.050.000')
        ->assertSee('50 % de anticipo.')->assertDontSee('window.print());', false);
    $this->get("/negocio/cotizaciones/{$c->id}/imprimir?imprimir=1")->assertOk()->assertSee('window.print());', false);
});

test('permisos: sin el módulo no abre; sin medida.cotizar solo se mira; otro negocio no existe', function () {
    $this->post('/negocio/cotizaciones'); // sin sesión
    expect(Cotizacion::count())->toBe(0);

    entrarCotizaciones($this, $this->dueno);
    $this->post('/negocio/cotizaciones', datosCotizacion());
    $c = Cotizacion::first();

    // El vendedor entra al panel (tiene un permiso de Vitrina) pero no ve el módulo sin sus permisos.
    entrarCotizaciones($this, $this->vendedor);
    $this->get('/negocio/cotizaciones')->assertForbidden();

    // Con «medida.cotizar» sí: crea y cambia.
    Gestion::guardarPermisos($this->negocio, $this->vendedor, ['medida.garantias']);
    $this->get('/negocio/cotizaciones')->assertOk()->assertSee('COT-0001')->assertDontSee('+ Nueva cotización')->assertDontSee('Marcar enviada');
    $this->post('/negocio/cotizaciones', datosCotizacion())->assertForbidden();
    $this->post("/negocio/cotizaciones/{$c->id}/estado", ['accion' => 'enviar'])->assertForbidden();
    $this->get("/negocio/cotizaciones/{$c->id}/imprimir")->assertOk();

    Gestion::guardarPermisos($this->negocio, $this->vendedor, ['medida.cotizar']);
    $this->post('/negocio/cotizaciones', datosCotizacion(['titulo' => 'De Karina']))->assertRedirect('/negocio/cotizaciones');
    expect(Cotizacion::where('titulo', 'De Karina')->value('creada_por'))->toBe($this->vendedor->id);

    // La cotización de otro negocio no se encuentra.
    $otro = User::factory()->create()->negocio()->create(['nombre' => 'Otro', 'direccion' => 'x', 'barrio' => 'y']);
    $ajena = $otro->cotizaciones()->forceCreate(['negocio_id' => $otro->id, 'numero' => 1, 'cliente_nombre' => 'X', 'titulo' => 'Ajena', 'lineas' => [], 'total' => 0]);
    $this->get("/negocio/cotizaciones/{$ajena->id}/imprimir")->assertNotFound();
    $this->post("/negocio/cotizaciones/{$ajena->id}/estado", ['accion' => 'enviar'])->assertNotFound();

    // Si el negocio apaga el módulo, ni el dueño entra.
    Gestion::definirModulos($this->negocio, []);
    entrarCotizaciones($this, $this->dueno);
    $this->get('/negocio/cotizaciones')->assertForbidden();
});

test('el menú lleva a las cotizaciones y el seeder deja una en cada estado', function () {
    entrarCotizaciones($this, $this->dueno);
    $this->get('/negocio')->assertOk()->assertSee(route('negocio.medida'))->assertSee('Pedidos a la medida');

    $this->negocio->update(['nombre' => 'Grumar']);
    $this->seed(\Database\Seeders\GrumarCotizacionesDemoSeeder::class);
    $this->seed(\Database\Seeders\GrumarCotizacionesDemoSeeder::class); // otra vez: no duplica

    $estados = $this->negocio->cotizaciones()->get()->map->estadoActual()->countBy()->all();
    // Las aprobadas son los trabajos en curso (TrabajosWebTest).
    expect($estados)->toMatchArray(['borrador' => 1, 'enviada' => 2, 'vencida' => 1, 'aprobada' => 5, 'rechazada' => 1])
        ->and($this->negocio->cotizaciones()->count())->toBe(10);
});
