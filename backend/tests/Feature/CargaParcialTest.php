<?php

use App\Events\CambioEnVivo;
use App\Gestion\AccesosWeb;
use App\Gestion\Gestion;
use App\Gestion\Herramientas;
use App\Http\Controllers\Web\InventarioController;
use App\Models\AccesoWeb;
use App\Models\Cita;
use App\Models\InventarioArticulo;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\User;
use App\Support\EnVivo;
use App\Support\Resenas;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Notification;

// Carga parcial del panel web (public/panel-parcial.js y App\Support\Parcial):
// con ?parcial= llega solo el pedazo, con los mismos filtros y permisos que la
// página completa. Y el canal en vivo del panel, autorizado con la sesión.

beforeEach(function () {
    Notification::fake();
    EnVivo::olvidar();
    $this->dueno = User::factory()->create(['name' => 'Ismael']);
    $this->negocio = $this->dueno->negocio()->create(['nombre' => 'Grumar', 'direccion' => 'Calle 10', 'barrio' => 'Centro']);
    $this->trabajador = User::factory()->create(['name' => 'Ayudante']);
    $this->negocio->miembros()->attach($this->trabajador->id, ['rol' => 'trabajador', 'activo' => true, ...array_fill_keys(Negocio::PERMISOS, false), 'gestionar_pedidos' => true]);
    Gestion::activar($this->negocio);
    Gestion::definirModulos($this->negocio, ['inventario']);
});

function entrarParcial($test, User $user): void
{
    $test->get('/login')->assertOk();
    AccesosWeb::aprobar(AccesoWeb::latest('id')->first()->codigo, $user);
    $test->getJson('/login/estado')->assertJsonPath('estado', 'listo');
}

function materialParcial(Negocio $negocio, string $nombre, array $datos = []): InventarioArticulo
{
    return $negocio->articulosInventario()->create($datos + ['nombre' => $nombre, 'tipo' => 'material', 'unidad' => 'unidad', 'cantidad' => 5]);
}

test('la lista del inventario llega sola, con sus modales y sin el resto de la página', function () {
    materialParcial($this->negocio, 'Tubo cuadrado');
    materialParcial($this->negocio, 'Lámina galvanizada');
    entrarParcial($this, $this->dueno);

    $r = $this->get('/negocio/inventario?buscar=tubo&parcial=resultados')->assertOk()->assertHeader('X-Parcial', 'resultados');
    $r->assertSee('Tubo cuadrado')->assertDontSee('Lámina galvanizada')
        ->assertSee('data-cuenta="1 de 2 materiales"', false)
        ->assertSee('<dialog class="modal" id="articulo-', false)
        // Ni la página, ni el menú, ni el formulario de filtros (no se pierde lo escrito).
        ->assertDontSee('<html', false)->assertDontSee('panel-lateral', false)->assertDontSee('data-parcial-filtros', false);

    // La página completa trae la misma lista dentro de su zona, el contador y el botón para quien no tiene JS.
    $this->get('/negocio/inventario?buscar=tubo')->assertOk()
        ->assertSee('data-parcial="resultados"', false)->assertSee('data-parcial-filtros="resultados"', false)
        ->assertSee('aria-live="polite">1 de 2 materiales', false)->assertSee('sin-js', false)
        ->assertDontSee('Lámina galvanizada');
});

test('sin resultados por los filtros se ofrece quitarlos; sin nada todavía, crear el primero', function () {
    entrarParcial($this, $this->dueno);
    $this->get('/negocio/inventario?parcial=resultados')->assertSee('Todavía no hay materiales')->assertSee('+ Añadir el primero')
        ->assertDontSee('coincide con estos filtros');

    materialParcial($this->negocio, 'Tubo cuadrado');
    $this->get('/negocio/inventario?buscar=nada&parcial=resultados')->assertSee('Ningún material coincide con estos filtros.')
        ->assertSee('Quitar filtros')->assertDontSee('+ Añadir el primero');
});

test('la paginación del pedazo no deja ?parcial= en los enlaces', function () {
    foreach (range(1, InventarioController::POR_PAGINA + 1) as $i) {
        materialParcial($this->negocio, 'Material '.str_pad((string) $i, 2, '0', STR_PAD_LEFT), ['categoria' => 'Tubos']);
    }
    entrarParcial($this, $this->dueno);

    $html = $this->get('/negocio/inventario?categoria=Tubos&parcial=resultados')->assertOk()->getContent();
    expect($html)->toContain('data-parcial-nav data-precargar')->toContain('categoria=Tubos')->not->toContain('parcial=');
    $this->get('/negocio/inventario?categoria=Tubos&page=2&parcial=resultados')->assertSee('Material '.(InventarioController::POR_PAGINA + 1));
});

test('los indicadores llegan solos y «Ver cuáles» filtra sin recargar', function () {
    materialParcial($this->negocio, 'Tubo', ['cantidad' => 0]);
    entrarParcial($this, $this->dueno);

    $this->get('/negocio/inventario?parcial=resumen')->assertOk()->assertHeader('X-Parcial', 'resumen')
        ->assertSee('Por acabarse o agotados')->assertSee('data-parcial-nav="resultados"', false)
        ->assertDontSee('data-parcial="resultados"', false);
});

test('un pedazo que no existe devuelve la página completa', function () {
    entrarParcial($this, $this->dueno);

    $this->get('/negocio/inventario?parcial=otra-cosa')->assertOk()->assertHeaderMissing('X-Parcial')->assertSee('<html', false);
});

test('el pedazo cumple los mismos permisos que la página completa', function () {
    materialParcial($this->negocio, 'Tubo cuadrado');
    entrarParcial($this, $this->trabajador);

    // Sin «inventario.ver», tampoco el pedazo.
    $this->get('/negocio/inventario?parcial=resultados')->assertForbidden();
    $this->get('/negocio/inventario?parcial=resumen')->assertForbidden();

    // Con «ver» sin «editar»: ni el «−» de la tarjeta ni los botones de edición.
    Gestion::guardarPermisos($this->negocio, $this->trabajador, ['inventario.ver']);
    $this->get('/negocio/inventario?parcial=resultados')->assertOk()->assertSee('Tubo cuadrado')
        ->assertDontSee('data-usar=', false)->assertDontSee('data-editar', false)->assertDontSee('Registrar entrada');

    Gestion::guardarPermisos($this->negocio, $this->trabajador, ['inventario.ver', 'inventario.editar']);
    $this->get('/negocio/inventario?parcial=resultados')->assertSee('data-usar=', false)->assertSee('Registrar entrada');
});

test('la hoja de vida de una herramienta da su resumen y sus etapas por separado', function () {
    $a = $this->negocio->articulosInventario()->create(['tipo' => 'herramienta', 'nombre' => 'Pulidora', 'unidad' => 'unidad']);
    $h = Herramientas::agregar($a, 1, $this->dueno, [])->first();
    entrarParcial($this, $this->dueno);

    $this->get("/negocio/inventario/herramientas/{$h->id}?parcial=etapas")->assertOk()->assertHeader('X-Parcial', 'etapas')
        ->assertSee('id="etapa-ficha"', false)->assertSee('id="etapa-historial"', false)
        ->assertDontSee('<html', false)->assertDontSee('herr-resumen', false)->assertDontSee('role="tablist"', false);
    $this->get("/negocio/inventario/herramientas/{$h->id}?parcial=resumen")->assertOk()->assertHeader('X-Parcial', 'resumen')
        ->assertSee('herr-resumen', false)->assertSee('La tiene')->assertDontSee('id="etapa-ficha"', false);
});

test('las pestañas de Inventario y producción cambian la página entera sin recargar', function () {
    materialParcial($this->negocio, 'Tubo cuadrado');
    entrarParcial($this, $this->dueno);

    // La página completa: zona «pagina» con su clave y su título, y pestañas que la cambian.
    $this->get('/negocio/inventario')->assertOk()
        ->assertSee('data-parcial="pagina"', false)
        ->assertSee('data-parcial-raiz="inventario.material" data-parcial-titulo="Inventario y producción - Grumar"', false)
        ->assertSee('data-parcial-nav="pagina" class="pestana"', false);

    // Cada pestaña da solo su contenido (sin el menú), con su clave.
    foreach ([
        '/negocio/inventario?tipo=herramienta' => ['inventario.herramienta', 'Todavía no hay herramientas'],
        '/negocio/inventario/produccion' => ['inventario.produccion', '+ Nueva producción'],
        '/negocio/inventario/modelos' => ['inventario.modelos', 'Cada modelo dice qué gasta'],
        '/negocio/inventario' => ['inventario.material', 'Tubo cuadrado'],
    ] as $url => [$raiz, $texto]) {
        $this->get($url.(str_contains($url, '?') ? '&' : '?').'parcial=pagina')->assertOk()->assertHeader('X-Parcial', 'pagina')
            ->assertSee('data-parcial-raiz="'.$raiz.'"', false)->assertSee($texto)
            ->assertDontSee('<html', false)->assertDontSee('panel-lateral', false)->assertDontSee('<script src=', false);
    }

    // La hoja de vida también: su título es el de la herramienta.
    $a = $this->negocio->articulosInventario()->create(['tipo' => 'herramienta', 'nombre' => 'Pulidora', 'unidad' => 'unidad']);
    $h = Herramientas::agregar($a, 1, $this->dueno, [])->first();
    $this->get("/negocio/inventario/herramientas/{$h->id}?parcial=pagina")->assertOk()
        ->assertSee('data-parcial-raiz="inventario.herramienta.'.$h->id.'" data-parcial-titulo="'.$h->codigo.' · Hoja de vida - Grumar"', false);
});

test('el cambio de pestaña sin recargar cumple los mismos permisos', function () {
    entrarParcial($this, $this->trabajador);
    foreach (['/negocio/inventario', '/negocio/inventario/produccion', '/negocio/inventario/modelos'] as $url) {
        $this->get($url.'?parcial=pagina')->assertForbidden();
    }

    Gestion::guardarPermisos($this->negocio, $this->trabajador, ['inventario.ver']);
    $this->get('/negocio/inventario/produccion?parcial=pagina')->assertOk()->assertDontSee('+ Nueva producción');
    $this->get('/negocio/inventario?parcial=pagina')->assertOk()->assertDontSee('+ Añadir un material');
});

test('Llegadas y Días trabajados usan el módulo compartido', function () {
    Gestion::definirModulos($this->negocio, ['inventario', 'personal']);
    entrarParcial($this, $this->dueno);

    $html = $this->get('/negocio/trabajadores?pestana=llegadas')->assertOk()->getContent();
    expect($html)->toContain('data-parcial="llegadas"')->toContain('panel-parcial.js')
        ->not->toContain('this.form.requestSubmit()')
        // Trabajadores no cambia la página entera: no tiene zona «pagina».
        ->not->toContain('data-parcial="pagina"');
});

test('lo que cambia en el inventario se avisa en vivo al canal del negocio', function () {
    Event::fake([CambioEnVivo::class]);
    $a = materialParcial($this->negocio, 'Tubo cuadrado');
    entrarParcial($this, $this->dueno);

    $this->post("/negocio/inventario/{$a->id}/movimientos", ['tipo' => 'entrada', 'cantidad' => 2])->assertSessionHas('ok');
    EnVivo::enviar();

    Event::assertDispatched(CambioEnVivo::class, fn (CambioEnVivo $e) => $e->tema === 'inventario'
        && $e->canales === ['negocio.'.$this->negocio->id] && $e->datos === ['negocio_id' => $this->negocio->id]);
});

test('el panel autoriza con su sesión solo el canal del negocio que mira', function () {
    // Reverb de mentiras: firma igual que el real, sin conectarse a nada.
    config([
        'broadcasting.default' => 'reverb',
        'broadcasting.connections.reverb' => ['driver' => 'reverb', 'key' => 'clave', 'secret' => 'secreto', 'app_id' => '1', 'options' => ['host' => 'localhost', 'port' => 8080, 'scheme' => 'http', 'useTLS' => false]],
    ]);
    Broadcast::forgetDrivers();
    require base_path('routes/channels.php');

    $otro = User::factory()->create()->negocio()->create(['nombre' => 'Otro', 'direccion' => 'Calle 1', 'barrio' => 'Centro']);
    $datos = fn (string $canal) => ['socket_id' => '123.456', 'channel_name' => $canal];

    // Sin la sesión del panel, nada.
    $this->post('/negocio/en-vivo/auth', $datos('private-negocio.'.$this->negocio->id))->assertRedirect('/login');

    entrarParcial($this, $this->trabajador);
    $this->post('/negocio/en-vivo/auth', $datos('private-negocio.'.$this->negocio->id))->assertOk()->assertJsonStructure(['auth']);
    $this->post('/negocio/en-vivo/auth', $datos('private-negocio.'.$otro->id))->assertForbidden();
    $this->post('/negocio/en-vivo/auth', $datos('private-admin'))->assertForbidden();
    $this->post('/negocio/en-vivo/auth', $datos('private-usuario.'.$this->dueno->id))->assertForbidden();
});

// ------------------------------------------------------------------ Catálogo

test('los productos del catálogo llegan solos, filtrados y con sus modales', function () {
    $this->negocio->productos()->create(['nombre' => 'Bomper delantero', 'precio' => 350000]);
    $this->negocio->productos()->create(['nombre' => 'Espejo lateral', 'precio' => 80000, 'disponible' => false]);
    $this->negocio->servicios()->create(['nombre' => 'Instalación', 'descripcion' => 'Se instala en el taller', 'precio' => 50000, 'duracion_minutos' => 60]);
    entrarParcial($this, $this->dueno);

    $this->get('/negocio/catalogo?estado=agotados&parcial=resultados')->assertOk()->assertHeader('X-Parcial', 'resultados')
        ->assertSee('Espejo lateral')->assertDontSee('Bomper delantero')
        ->assertSee('data-cuenta="1 de 2 productos"', false)
        ->assertSee('data-actualiza="total-productos">2<', false)
        ->assertSee('<dialog class="modal" id="producto-', false)
        ->assertDontSee('<html', false)->assertDontSee('data-parcial-filtros', false)->assertDontSee('Instalación');

    $this->get('/negocio/catalogo?parcial=servicios')->assertOk()->assertHeader('X-Parcial', 'servicios')
        ->assertSee('Instalación')->assertSee('data-actualiza="total-servicios">1<', false)->assertDontSee('Bomper delantero');

    // La página completa: zonas con su tema en vivo, contador, botón sin JS y sin el refresco viejo.
    $this->get('/negocio/catalogo?buscar=bomper')->assertOk()
        ->assertSee('data-parcial="resultados" data-parcial-vivo="catalogo"', false)
        ->assertSee('data-parcial="servicios" data-parcial-vivo="catalogo"', false)
        ->assertSee('aria-live="polite" data-solo-pestana="productos" >1 de 2 productos', false)
        ->assertSee('data-actualizado="total-productos">2<', false)
        ->assertSee('sin-js', false)->assertDontSee('data-vivo ', false)->assertDontSee('onchange="this.form.submit()"', false);
});

test('el catálogo distingue «todavía no hay» de «ninguno coincide»', function () {
    entrarParcial($this, $this->dueno);
    $this->get('/negocio/catalogo?parcial=resultados')->assertSee('Todavía no hay productos.')->assertSee('+ Añadir el primero')
        ->assertDontSee('coincide con estos filtros');

    $this->negocio->productos()->create(['nombre' => 'Bomper delantero', 'precio' => 350000]);
    $this->get('/negocio/catalogo?buscar=llanta&parcial=resultados')->assertSee('Ningún producto coincide con estos filtros.')
        ->assertSee('Quitar filtros')->assertDontSee('+ Añadir el primero');
});

test('la paginación del catálogo no deja ?parcial= y respeta los filtros', function () {
    foreach (range(1, 25) as $i) {
        $this->negocio->productos()->create(['nombre' => 'Tornillo '.str_pad((string) $i, 2, '0', STR_PAD_LEFT), 'precio' => 1000]);
    }
    entrarParcial($this, $this->dueno);

    $html = $this->get('/negocio/catalogo?buscar=tornillo&parcial=resultados')->assertOk()->getContent();
    expect($html)->toContain('data-parcial-nav data-precargar')->toContain('buscar=tornillo')->toContain('productos=2')->not->toContain('parcial=');
    $this->get('/negocio/catalogo?buscar=tornillo&productos=2&parcial=resultados')->assertSee('Tornillo 25')->assertDontSee('Tornillo 01');
});

test('quien no puede cambiar el catálogo tampoco ve en el pedazo cómo cambiarlo', function () {
    $this->negocio->productos()->create(['nombre' => 'Bomper delantero', 'precio' => 350000]);
    entrarParcial($this, $this->trabajador);

    $this->get('/negocio/catalogo?parcial=resultados')->assertOk()->assertSee('Bomper delantero')
        ->assertDontSee('data-disponible=', false)->assertDontSee('data-editar', false);

    $this->negocio->miembros()->updateExistingPivot($this->trabajador->id, ['modificar_inventario' => true]);
    $this->get('/negocio/catalogo?parcial=resultados')->assertSee('data-disponible=', false)->assertSee('data-editar', false);
});

// ------------------------------------------------------------ Pedidos

function pedidoParcial(Negocio $negocio, string $estado, CarbonInterface $creado, string $cliente = 'Ana Cliente'): Pedido
{
    $p = Pedido::create([
        'negocio_id' => $negocio->id, 'user_id' => User::factory()->create(['name' => $cliente])->id, 'estado' => $estado,
        'metodo_pago' => 'efectivo', 'subtotal' => 32000, 'costo_domicilio' => 4000, 'total' => 36000,
        'direccion_entrega' => 'Calle 20 #19-41', 'telefono_contacto' => '3007654321',
    ]);
    $p->forceFill(['created_at' => $creado])->save();
    $p->items()->create(['nombre' => 'Almuerzo ejecutivo', 'precio' => 16000, 'cantidad' => 2]);

    return $p;
}

test('los pedidos llegan solos, con cada filtro, sus modales y los días del calendario', function () {
    $hoy = now()->setTime(12, 0);
    $entregado = pedidoParcial($this->negocio, 'entregado', $hoy, 'Ana Cliente');
    $cancelado = pedidoParcial($this->negocio, 'cancelado', $hoy->copy()->subDays(3), 'Beto Cliente');
    entrarParcial($this, $this->dueno);

    $this->get('/negocio/pedidos?estado=cancelados&parcial=resultados')->assertOk()->assertHeader('X-Parcial', 'resultados')
        ->assertSee($cancelado->codigo)->assertDontSee($entregado->codigo)
        ->assertSee('data-cuenta="1 de 2 pedidos"', false)
        ->assertSee('<dialog class="modal" id="pedido-'.$cancelado->id.'"', false)
        ->assertSee('data-actualiza="dias-con-pedidos"', false)
        ->assertDontSee('<html', false)->assertDontSee('data-parcial-filtros', false)->assertDontSee('data-calendario-boton', false);

    $this->get('/negocio/pedidos?dia='.$hoy->format('Y-m-d').'&parcial=resultados')
        ->assertSee($entregado->codigo)->assertDontSee($cancelado->codigo)->assertSee('data-cuenta="1 de 2 pedidos"', false);
    $this->get('/negocio/pedidos?buscar=beto&parcial=resultados')
        ->assertSee($cancelado->codigo)->assertDontSee($entregado->codigo);
    // Un día mal escrito no filtra (igual que la página completa).
    $this->get('/negocio/pedidos?dia=no-es-fecha&parcial=resultados')
        ->assertSee($cancelado->codigo)->assertSee($entregado->codigo)->assertSee('data-cuenta="2 pedidos"', false);

    // La página completa: zona en vivo con sus temas, contador, el día como filtro y sin el refresco viejo.
    $this->get('/negocio/pedidos?estado=entregados')->assertOk()
        ->assertSee('data-parcial="resultados" data-parcial-vivo="pedidos tareas"', false)
        ->assertSee('data-parcial-filtros="resultados"', false)
        ->assertSee('aria-live="polite">1 de 2 pedidos', false)
        ->assertSee('name="dia" value="" data-parcial-campo', false)
        ->assertSee('panel-pedidos.js', false)
        ->assertSee('sin-js', false)->assertDontSee('data-vivo', false)->assertDontSee('onchange="this.form.submit()"', false);
});

test('los pedidos distinguen «todavía no hay» de «ninguno coincide»', function () {
    entrarParcial($this, $this->dueno);
    $this->get('/negocio/pedidos?parcial=resultados')->assertSee('Todavía no hay pedidos.')
        ->assertSee('data-cuenta="0 pedidos"', false)->assertDontSee('coincide con estos filtros');

    pedidoParcial($this->negocio, 'entregado', now());
    $this->get('/negocio/pedidos?estado=cancelados&parcial=resultados')->assertSee('Ningún pedido coincide con estos filtros.')
        ->assertSee('Quitar filtros')->assertDontSee('Todavía no hay pedidos.');
});

test('la paginación de pedidos no deja ?parcial= y respeta los filtros', function () {
    foreach (range(1, 31) as $i) {
        pedidoParcial($this->negocio, 'entregado', now()->subMinutes($i));
    }
    entrarParcial($this, $this->dueno);

    $html = $this->get('/negocio/pedidos?estado=entregados&parcial=resultados')->assertOk()->getContent();
    expect($html)->toContain('data-parcial-nav data-precargar')->toContain('estado=entregados')->toContain('page=2')->not->toContain('parcial=');
    expect(substr_count($this->get('/negocio/pedidos?estado=entregados&page=2&parcial=resultados')->getContent(), 'class="pedido"'))->toBe(1);
});

test('el pedazo de pedidos cumple los mismos permisos que la página', function () {
    pedidoParcial($this->negocio, 'entregado', now());
    // El trabajador con «gestionar pedidos» los ve.
    entrarParcial($this, $this->trabajador);
    $this->get('/negocio/pedidos?parcial=resultados')->assertOk()->assertHeader('X-Parcial', 'resultados');

    // Entra al panel (inventario) pero sin permiso de pedidos: ni la página ni el pedazo.
    $otro = User::factory()->create();
    $this->negocio->miembros()->attach($otro->id, ['rol' => 'trabajador', 'activo' => true, ...array_fill_keys(Negocio::PERMISOS, false), 'modificar_inventario' => true]);
    $this->post('/logout');
    entrarParcial($this, $otro);
    $this->get('/negocio/pedidos?parcial=resultados')->assertForbidden();
    $this->get('/negocio/pedidos')->assertForbidden();
});

// ------------------------------------------------------------ Trabajadores y tareas

test('los trabajadores llegan solos, filtrados por sede y con su ficha', function () {
    $norte = $this->negocio->sedes()->create(['nombre' => 'Norte']);
    $sur = $this->negocio->sedes()->create(['nombre' => 'Sur']);
    $this->negocio->miembros()->updateExistingPivot($this->trabajador->id, ['sede_id' => $norte->id]);
    $soldador = User::factory()->create(['name' => 'Soldador']);
    $this->negocio->miembros()->attach($soldador->id, ['rol' => 'trabajador', 'activo' => true, ...array_fill_keys(Negocio::PERMISOS, false), 'sede_id' => $sur->id]);
    entrarParcial($this, $this->dueno);

    $this->get('/negocio/trabajadores?sede='.$sur->id.'&parcial=trabajadores')->assertOk()->assertHeader('X-Parcial', 'trabajadores')
        ->assertSee('data-abrir="trabajador-'.$soldador->id.'"', false)->assertDontSee('data-abrir="trabajador-'.$this->trabajador->id.'"', false)
        ->assertSee('data-cuenta="1 de 2 trabajadores"', false)
        ->assertSee('<dialog class="modal modal-mediano" id="trabajador-'.$soldador->id.'"', false)
        ->assertSee('Editar sede, días y permisos')
        ->assertDontSee('<html', false)->assertDontSee('data-parcial-filtros', false)->assertDontSee('id="tarea-nueva"', false);

    // Una sede sin nadie: se dice y se ofrece ver todas.
    $vacia = $this->negocio->sedes()->create(['nombre' => 'Centro']);
    $this->get('/negocio/trabajadores?sede='.$vacia->id.'&parcial=trabajadores')
        ->assertSee('Nadie trabaja en Centro todavía.')->assertSee('Ver todas las sedes')->assertSee('data-cuenta="0 de 2 trabajadores"', false);

    // La página completa: zonas con sus temas en vivo, filtros sin recargar y totales que se actualizan.
    $this->get('/negocio/trabajadores')->assertOk()
        ->assertSee('data-parcial="resumen" data-parcial-vivo="equipo tareas"', false)
        ->assertSee('data-parcial="trabajadores" data-parcial-vivo="equipo tareas"', false)
        ->assertSee('data-parcial="tareas" data-parcial-vivo="tareas equipo"', false)
        ->assertSee('data-parcial-filtros="trabajadores"', false)->assertSee('data-parcial-filtros="tareas"', false)
        ->assertSee('data-actualizado="total-trabajadores">2<', false)
        ->assertSee('sin-js', false)->assertDontSee('onchange="this.form.submit()"', false)->assertDontSee('<noscript>', false);
});

test('las tareas llegan solas con sus filtros y los modales que abre la ficha de cada trabajador', function () {
    $pendiente = $this->negocio->tareas()->create(['user_id' => $this->trabajador->id, 'titulo' => 'Ordenar la bodega']);
    $hecha = $this->negocio->tareas()->create(['user_id' => $this->trabajador->id, 'titulo' => 'Barrer', 'estado' => 'hecha', 'hecha_at' => now()]);
    entrarParcial($this, $this->dueno);

    $this->get('/negocio/trabajadores?pestana=tareas&estado=hechas&parcial=tareas')->assertOk()->assertHeader('X-Parcial', 'tareas')
        ->assertSee('class="tarea-abrir" data-abrir="tarea-'.$hecha->id.'"', false)
        ->assertDontSee('class="tarea-abrir" data-abrir="tarea-'.$pendiente->id.'"', false)
        // La pendiente no está en la lista, pero su modal sí: la ficha del trabajador la abre.
        ->assertSee('id="tarea-'.$pendiente->id.'"', false)
        ->assertSee('data-cuenta="1 tarea"', false)
        ->assertDontSee('<html', false)->assertDontSee('data-parcial-filtros', false);

    $this->get('/negocio/trabajadores?pestana=tareas&parcial=tareas')
        ->assertSee('class="tarea-abrir" data-abrir="tarea-'.$pendiente->id.'"', false)->assertSee('data-cuenta="1 tarea"', false);

    // Los indicadores y los totales de las pestañas viajan juntos.
    $this->get('/negocio/trabajadores?parcial=resumen')->assertOk()->assertHeader('X-Parcial', 'resumen')
        ->assertSee('data-actualiza="total-trabajadores">1<', false)->assertSee('data-actualiza="total-pendientes">1<', false)
        ->assertSee('Tareas pendientes')->assertDontSee('<html', false);
});

test('Trabajadores y Tareas distinguen «todavía no hay» de «ninguna coincide»', function () {
    entrarParcial($this, $this->dueno);
    $this->get('/negocio/trabajadores?pestana=tareas&parcial=tareas')->assertSee('No hay tareas por hacer.')->assertSee('+ Asignar la primera')
        ->assertDontSee('coincide con estos filtros');
    $this->get('/negocio/trabajadores?pestana=tareas&estado=hechas&parcial=tareas')->assertSee('Ninguna tarea coincide con estos filtros.')
        ->assertSee('Quitar filtros')->assertDontSee('+ Asignar la primera');

    $this->negocio->miembros()->detach($this->trabajador->id);
    $this->get('/negocio/trabajadores?parcial=trabajadores')->assertSee('Todavía no hay trabajadores.')->assertSee('+ Asociar el primero');
});

test('quien no administra tampoco ve en los pedazos cómo cambiar el equipo', function () {
    $suya = $this->negocio->tareas()->create(['user_id' => $this->trabajador->id, 'titulo' => 'Ordenar la bodega']);
    $ajena = $this->negocio->tareas()->create(['user_id' => $this->dueno->id, 'titulo' => 'Pagar el arriendo']);
    entrarParcial($this, $this->trabajador);

    $this->get('/negocio/trabajadores?parcial=trabajadores')->assertOk()
        ->assertDontSee('Editar sede, días y permisos')->assertDontSee('<h3>Permisos</h3>', false)->assertDontSee('+ Asignarle una tarea');
    $tareas = $this->get('/negocio/trabajadores?pestana=tareas&parcial=tareas')->assertOk()->assertDontSee('Eliminar')->getContent();
    // Solo marca las suyas.
    expect($tareas)->toContain('/negocio/trabajadores/tareas/'.$suya->id.'/estado')
        ->not->toContain('/negocio/trabajadores/tareas/'.$ajena->id.'/estado');
});

// ------------------------------------------------------------ Agenda

function citaParcial(Negocio $negocio, User $profesional, string $cliente, $inicio): Cita
{
    return Cita::create([
        'negocio_id' => $negocio->id, 'servicio_nombre' => 'Corte', 'cliente_id' => User::factory()->create()->id, 'cliente_nombre' => $cliente,
        'profesional_id' => $profesional->id, 'origen' => 'app', 'estado' => 'confirmada',
        'inicio' => $inicio, 'fin' => $inicio->copy()->addMinutes(30), 'confirmar_antes_de' => now()->addHour(),
    ]);
}

test('la agenda llega sola, pagina sin ?parcial= y cada trabajador ve solo sus citas', function () {
    citaParcial($this->negocio, $this->dueno, 'Cliente del dueño', now()->addDay());
    citaParcial($this->negocio, $this->trabajador, 'Cliente del ayudante', now()->addDays(2));
    citaParcial($this->negocio, $this->dueno, 'Cliente de ayer', now()->subDay());
    entrarParcial($this, $this->dueno);

    $this->get('/negocio/agenda?parcial=resultados')->assertOk()->assertHeader('X-Parcial', 'resultados')
        ->assertSee('Cliente del dueño')->assertSee('Cliente del ayudante')->assertDontSee('Cliente de ayer')
        ->assertSee('data-cuenta="2 citas próximas"', false)->assertDontSee('<html', false);
    $this->get('/negocio/agenda')->assertOk()
        ->assertSee('data-parcial="resultados" data-parcial-vivo="citas"', false)
        ->assertSee('aria-live="polite">2 citas próximas', false);

    foreach (range(1, 30) as $i) {
        citaParcial($this->negocio, $this->dueno, 'Cliente '.$i, now()->addDays(3)->addMinutes($i));
    }
    $html = $this->get('/negocio/agenda?parcial=resultados')->getContent();
    expect($html)->toContain('data-parcial-nav data-precargar')->toContain('page=2')->not->toContain('parcial=');

    // El trabajador: solo las suyas, también en el pedazo.
    $this->post('/logout');
    entrarParcial($this, $this->trabajador);
    $this->get('/negocio/agenda?parcial=resultados')->assertOk()
        ->assertSee('Cliente del ayudante')->assertDontSee('Cliente del dueño')->assertSee('data-cuenta="1 cita próxima"', false);
});

test('sin citas próximas la agenda lo dice', function () {
    entrarParcial($this, $this->dueno);
    $this->get('/negocio/agenda?parcial=resultados')->assertSee('No hay citas próximas.')->assertSee('data-cuenta="0 citas próximas"', false);
});

// ------------------------------------------------------------ Reseñas

test('las reseñas llegan solas, paginan sin ?parcial= y el vacío lo explica', function () {
    entrarParcial($this, $this->dueno);
    $this->get('/negocio/resenas?parcial=resultados')->assertOk()->assertHeader('X-Parcial', 'resultados')
        ->assertSee('Todavía no hay reseñas.')->assertSee('data-cuenta="0 reseñas"', false);

    foreach (range(1, 31) as $i) {
        $pedido = pedidoParcial($this->negocio, 'entregado', now()->subDays($i));
        Resenas::guardar($pedido, ['estrellas' => 4, 'comentario' => 'Comentario '.$i], []);
    }
    $html = $this->get('/negocio/resenas?parcial=resultados')->assertOk()
        ->assertSee('data-cuenta="31 reseñas"', false)->assertSee('Comentario 1')->assertDontSee('<html', false)->getContent();
    expect($html)->toContain('data-parcial-nav data-precargar')->toContain('page=2')->not->toContain('parcial=');
    expect(substr_count($this->get('/negocio/resenas?page=2&parcial=resultados')->getContent(), 'class="resena"'))->toBe(1);

    $this->get('/negocio/resenas')->assertOk()
        ->assertSee('data-parcial="resultados" data-parcial-vivo="resenas"', false)
        ->assertSee('aria-live="polite">31 reseñas', false);
});
