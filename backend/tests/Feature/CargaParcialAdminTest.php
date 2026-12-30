<?php

use App\Models\Barrio;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\PedidoReporte;
use App\Models\Resena;
use App\Models\ResenaReporte;
use App\Models\User;
use App\Support\Resenas;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Notification;
use Spatie\Permission\Models\Role;

// Carga parcial del panel del administrador (public/panel-parcial.js): cada
// lista se pide sola con ?parcial=<zona>, con los mismos filtros, consultas y
// permisos que la página completa, y en vivo por el canal «admin».

beforeEach(function () {
    foreach (['administrador', 'usuario', 'domiciliario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
    Notification::fake();
    $this->admin = User::factory()->create(['name' => 'Operadora']);
    $this->admin->assignRole('administrador');
    $this->cliente = User::factory()->create(['name' => 'Cliente Uno', 'email' => 'cliente@demo.test']); // Fijo: uno al azar (rosales@…) sale al buscar «Rosa».
    $this->cliente->assignRole('usuario');
    $this->tienda = $this->cliente->negocio()->create(['nombre' => 'Ferretería Sol', 'direccion' => 'Calle 1', 'barrio' => 'Centro']);
});

function pedidoAdmin(Negocio $negocio, User $cliente, string $estado, array $datos = []): Pedido
{
    return $negocio->pedidos()->create($datos + [
        'user_id' => $cliente->id, 'estado' => $estado, 'metodo_pago' => 'efectivo', 'subtotal' => 10000, 'total' => 10000,
        'direccion_entrega' => 'Calle 2', 'telefono_contacto' => '3000000000',
    ]);
}

function piezaAdmin($test, string $url, string $zona): string
{
    $html = $test->get($url.(str_contains($url, '?') ? '&' : '?').'parcial='.$zona)
        ->assertOk()->assertHeader('X-Parcial', $zona)->getContent();
    // Solo el pedazo: ni el layout ni el menú.
    expect($html)->not->toContain('<html')->not->toContain('admin-nav');

    return $html;
}

test('los pedidos del administrador llegan solos, filtrados, con su contador y paginación limpia', function () {
    $this->actingAs($this->admin);
    foreach (range(1, 27) as $i) {
        pedidoAdmin($this->tienda, $this->cliente, 'entregado');
    }
    $curso = pedidoAdmin($this->tienda, $this->cliente, 'aceptado');

    // Por defecto, los que están en curso; sin filtros no se ofrece quitarlos.
    $html = piezaAdmin($this, '/admin/pedidos', 'resultados');
    expect($html)->toContain('data-cuenta="1 pedido"')->toContain($curso->codigo);

    // Todos: 28, en dos páginas; los enlaces nunca llevan ?parcial=.
    $html = piezaAdmin($this, '/admin/pedidos?estado=todos', 'resultados');
    expect($html)->toContain('data-cuenta="28 pedidos"')->toContain('data-parcial-nav data-precargar')
        ->toContain('page=2')->not->toContain('parcial=');
    expect(substr_count(piezaAdmin($this, '/admin/pedidos?estado=todos&page=2', 'resultados'), '<tr>'))->toBe(3 + 1);

    // La página completa trae el formulario en vivo, el contador y la zona.
    $this->get('/admin/pedidos')->assertOk()
        ->assertSee('data-parcial-filtros="resultados"', false)
        ->assertSee('data-parcial="resultados" data-parcial-vivo="pedidos"', false)
        ->assertSee('aria-live="polite">1 pedido', false)
        ->assertSee('class="sin-js">Filtrar', false)
        ->assertSee('data-quitar-filtros  hidden', false);
    $this->get('/admin/pedidos?estado=todos')->assertSee('data-quitar-filtros >Quitar filtros', false);
});

test('los pedidos del administrador distinguen el vacío por filtros del vacío sin pedidos', function () {
    $this->actingAs($this->admin);
    expect(piezaAdmin($this, '/admin/pedidos', 'resultados'))->toContain('No hay pedidos en curso en este momento.')->not->toContain('vacio-filtros');
    expect(piezaAdmin($this, '/admin/pedidos?buscar=NOEXISTE', 'resultados'))->toContain('vacio-filtros')->toContain('No hay pedidos con estos filtros.');
});

test('la ficha del negocio cambia de pestaña y filtra sus pedidos por zonas', function () {
    $this->actingAs($this->admin);
    $this->tienda->productos()->create(['nombre' => 'Martillo', 'precio' => 20000]);
    $entregado = pedidoAdmin($this->tienda, $this->cliente, 'entregado');
    $otraTienda = User::factory()->create()->negocio()->create(['nombre' => 'Otra', 'direccion' => 'Calle 3', 'barrio' => 'Centro']);
    $ajeno = pedidoAdmin($otraTienda, $this->cliente, 'entregado');

    // La pestaña llega con su contenido y las pestañas marcadas.
    $html = piezaAdmin($this, '/admin/negocios/'.$this->tienda->id.'?seccion=productos', 'seccion');
    expect($html)->toContain('Martillo')->toContain('data-parcial-nav="seccion"')->toContain('aria-current="page" >Productos (1)');

    // En la ficha se ven todos los del negocio por defecto (no cuenta como filtro) y nunca los de otro.
    $html = piezaAdmin($this, '/admin/negocios/'.$this->tienda->id.'?seccion=pedidos', 'resultados');
    expect($html)->toContain($entregado->codigo)->not->toContain($ajeno->codigo)->toContain('data-cuenta="1 pedido"');
    $this->get('/admin/negocios/'.$this->tienda->id.'?seccion=pedidos')->assertOk()
        ->assertSee('data-parcial="seccion" data-parcial-vivo="negocio reputacion"', false)
        ->assertSee('data-parcial="resultados" data-parcial-vivo="pedidos"', false)
        ->assertSee('data-quitar-filtros  hidden', false);
    expect(piezaAdmin($this, '/admin/negocios/'.$this->tienda->id.'?seccion=pedidos&estado=cancelado', 'resultados'))
        ->toContain('No hay pedidos con estos filtros.');

    // Una zona que esa pestaña no tiene no se sirve sola: llega la página completa.
    $this->get('/admin/negocios/'.$this->tienda->id.'?seccion=productos&parcial=resultados')->assertOk()->assertHeaderMissing('X-Parcial');
});

test('usuarios busca dentro del tipo, las pestañas conservan la búsqueda y el vacío ofrece quitarla', function () {
    $this->actingAs($this->admin);
    $repartidor = User::factory()->create(['name' => 'Rosa Repartidora']);
    $repartidor->assignRole('domiciliario');

    $html = piezaAdmin($this, '/admin/usuarios?rol=domiciliario&buscar=Rosa', 'usuarios');
    expect($html)->toContain('Rosa Repartidora')->toContain('data-cuenta="1 cuenta de tipo «Domiciliario»"')
        // Cambiar de pestaña mantiene lo que se busca.
        ->toContain('rol=usuario&amp;buscar=Rosa');

    $html = piezaAdmin($this, '/admin/usuarios?rol=usuario&buscar=Rosa', 'usuarios');
    expect($html)->toContain('vacio-filtros')->toContain('Quitar búsqueda')->not->toContain('Rosa Repartidora');
    expect(piezaAdmin($this, '/admin/usuarios?rol=domiciliario', 'usuarios'))->toContain('Rosa Repartidora');

    $this->get('/admin/usuarios')->assertOk()
        ->assertSee('data-parcial="usuarios" data-parcial-vivo="usuarios perfil"', false)
        ->assertSee('data-parcial-filtros="usuarios"', false);
});

test('usuarios se ordena y se filtra por fecha de registro, estado y cuentas de prueba', function () {
    $this->actingAs($this->admin);
    $crear = function (string $nombre, ?string $apellidos, string $fecha, array $extra = []): User {
        $u = User::factory()->create(['name' => $nombre, 'apellidos' => $apellidos]);
        $u->forceFill(['created_at' => $fecha] + $extra)->save();
        $u->assignRole('usuario');

        return $u;
    };
    $this->cliente->forceFill(['created_at' => '2026-01-01 08:00:00'])->save();
    $ana = $crear('Ana', 'Uriana', '2026-03-10 23:30:00');
    $crear('Beto', 'Solano - prueba', '2026-03-11 00:10:00');
    $crear('Carla - prueba', null, '2026-03-12 09:00:00', ['suspendido_at' => now()]);
    pedidoAdmin($this->tienda, $ana, 'entregado');
    $this->cliente->dispositivosConfianza()->create(['token' => 'x', 'nombre' => 'Teléfono', 'ultimo_uso_at' => '2026-04-01 10:00:00']);

    $nombres = fn (string $consulta) => $this->get('/admin/usuarios?rol=usuario'.$consulta)->assertOk()
        ->viewData('usuarios')->pluck('name')->all();

    // Orden: sin elegir nada, los más recientes primero.
    expect($nombres(''))->toBe(['Carla - prueba', 'Beto', 'Ana', 'Cliente Uno'])
        ->and($nombres('&orden=antiguos'))->toBe(['Cliente Uno', 'Ana', 'Beto', 'Carla - prueba'])
        ->and($nombres('&orden=nombre'))->toBe(['Ana', 'Beto', 'Carla - prueba', 'Cliente Uno'])
        ->and($nombres('&orden=nombre_desc'))->toBe(['Cliente Uno', 'Carla - prueba', 'Beto', 'Ana'])
        ->and($nombres('&orden=pedidos')[0])->toBe('Ana')
        ->and($nombres('&orden=entrada')[0])->toBe('Cliente Uno')
        // Fechas: los dos días cuentan completos.
        ->and($nombres('&desde=2026-03-10&hasta=2026-03-10'))->toBe(['Ana'])
        ->and($nombres('&desde=2026-03-11'))->toBe(['Carla - prueba', 'Beto'])
        // Estado y cuentas de prueba, con la marca en el nombre o en los apellidos.
        ->and($nombres('&estado=suspendidas'))->toBe(['Carla - prueba'])
        ->and($nombres('&estado=activas'))->toBe(['Beto', 'Ana', 'Cliente Uno'])
        ->and($nombres('&cuentas=prueba'))->toBe(['Carla - prueba', 'Beto'])
        ->and($nombres('&cuentas=reales'))->toBe(['Ana', 'Cliente Uno'])
        // La búsqueda también mira los apellidos.
        ->and($nombres('&buscar=Uriana'))->toBe(['Ana']);

    // Las pestañas conservan los filtros; quitarlos conserva la pestaña y el orden.
    $html = piezaAdmin($this, '/admin/usuarios?rol=usuario&orden=nombre&cuentas=reales', 'usuarios');
    expect($html)->toContain('rol=domiciliario&amp;cuentas=reales&amp;orden=nombre')
        ->toContain('rol=usuario&amp;orden=nombre" data-parcial-nav>Quitar filtros')
        ->toContain('Se registró el 10/03/2026');
    expect(piezaAdmin($this, '/admin/usuarios?rol=domiciliario&estado=suspendidas', 'usuarios'))
        ->toContain('coincide con estos filtros')->toContain('Quitar filtros');
    // Solo ordenar no es filtrar.
    expect(piezaAdmin($this, '/admin/usuarios?rol=usuario&orden=nombre', 'usuarios'))->not->toContain('Quitar filtros');
});

test('negocios filtra tarjetas y puntos del mapa en la misma zona', function () {
    $this->actingAs($this->admin);
    $this->tienda->forceFill(['lat' => 11.38, 'lng' => -72.24, 'activo' => true])->save();
    User::factory()->create()->negocio()->create(['nombre' => 'Panadería Luna', 'direccion' => 'Calle 5', 'barrio' => 'Centro', 'lat' => 11.37, 'lng' => -72.25]);

    $html = piezaAdmin($this, '/admin/negocios?buscar=Ferre', 'resultados');
    expect($html)->toContain('Ferretería Sol')->not->toContain('Panadería Luna')
        ->toContain('id="negocios-map-data"')->toContain('data-actualiza="mapa-cuenta">1 negocios en el mapa · 1 en total')
        ->toContain('data-cuenta="1 negocio"');
    expect(piezaAdmin($this, '/admin/negocios?buscar=Nada', 'resultados'))->toContain('vacio-filtros')->toContain('No hay negocios con estos filtros.');

    $this->get('/admin/negocios')->assertOk()
        ->assertSee('data-actualizado="mapa-cuenta"', false)
        ->assertSee('data-parcial="resultados" data-parcial-vivo="negocio"', false);
});

test('reportes cambia de pestaña sin recargar, pagina y explica cada vacío', function () {
    $this->actingAs($this->admin);
    expect(piezaAdmin($this, '/admin/reportes', 'reportes'))->toContain('No hay reportes pendientes: todo está atendido.')
        ->toContain('data-cuenta="0 reportes pendientes"');

    foreach (range(1, 21) as $i) {
        PedidoReporte::registrar(pedidoAdmin($this->tienda, $this->cliente, 'entregado'), 'negocio', 'reporte_usuario', 'Motivo '.$i);
    }
    $html = piezaAdmin($this, '/admin/reportes', 'reportes');
    expect($html)->toContain('data-cuenta="21 reportes pendientes"')->toContain('admin-pestanas')
        ->toContain('aria-current="page" >Pendientes')->toContain('page=2')->not->toContain('parcial=')
        // Cada reporte lleva su formulario para resolverlo (panel-parcial.js no lo refresca a medio escribir).
        ->toContain('name="resolucion"');
    expect(piezaAdmin($this, '/admin/reportes?estado=resueltos', 'reportes'))->toContain('Todavía no hay reportes resueltos.');
});

test('la moderación de reseñas filtra y pagina por su zona, sin ?parcial= en los enlaces', function () {
    $this->actingAs($this->admin);
    $otro = User::factory()->create();
    foreach (range(1, 22) as $i) {
        $pedido = pedidoAdmin($this->tienda, $this->cliente, 'entregado');
        Resenas::guardar($pedido, ['estrellas' => 2, 'comentario' => 'Comentario '.$i], []);
        $resena = Resena::where('pedido_id', $pedido->id)->first();
        ResenaReporte::create(['resena_id' => $resena->id, 'user_id' => $otro->id, 'motivo' => 'spam']);
    }

    $html = piezaAdmin($this, '/admin/resenas', 'resultados');
    expect($html)->toContain('data-cuenta="22 reseñas reportadas"')->toContain('id="historial-resena-')
        ->toContain('data-parcial-nav data-precargar')->toContain('page=2')->not->toContain('parcial=');
    expect(piezaAdmin($this, '/admin/resenas?filtro=ocultas', 'resultados'))->toContain('No hay reseñas ocultas.')->toContain('data-cuenta="0 reseñas ocultas"');

    // En la ficha del negocio, la misma lista en su propia zona.
    expect(piezaAdmin($this, '/admin/negocios/'.$this->tienda->id.'?seccion=resenas', 'resultados'))->toContain('data-cuenta="22 reseñas"');
});

test('reputación, registro, barrios, ficha del usuario, gestión y resumen se piden por zonas', function () {
    $this->actingAs($this->admin);
    pedidoAdmin($this->tienda, $this->cliente, 'entregado');
    Barrio::create(['nombre' => 'San José', 'aprobado' => false]);

    expect(piezaAdmin($this, '/admin/reputacion?tipo=negocio', 'resultados'))->toContain('Ferretería Sol')->toContain('data-cuenta="1 negocio"');
    expect(piezaAdmin($this, '/admin/auditoria?buscar=nada', 'resultados'))->toContain('Ninguna acción coincide con «nada».');
    expect(piezaAdmin($this, '/admin/configuracion', 'barrios'))->toContain('San José')->not->toContain('tarifa_domicilio');
    expect(piezaAdmin($this, '/admin/usuarios/'.$this->cliente->id, 'pedidos'))->toContain(Pedido::first()->codigo);
    expect(piezaAdmin($this, '/admin/gestion?q=Ferre', 'negocios'))->toContain('Ferretería Sol')->toContain('data-cuenta="1 negocio"');
    expect(piezaAdmin($this, '/admin/gestion?q=Nada', 'negocios'))->toContain('No hay negocios con ese filtro.');
    expect(piezaAdmin($this, '/admin', 'resumen'))->toContain('Pedidos en curso')->toContain('data-parcial-nav>Actualizar');
});

test('sin ser administrador no llega ningún pedazo', function () {
    $this->get('/admin/pedidos?parcial=resultados')->assertRedirect('/login')->assertHeaderMissing('X-Parcial');
    $this->actingAs($this->cliente)->get('/admin/pedidos?parcial=resultados')->assertForbidden()->assertHeaderMissing('X-Parcial');
});

test('el canal en vivo del administrador se autoriza con la sesión y solo ese canal', function () {
    // Reverb de mentiras: firma igual que el real, sin conectarse a nada.
    config([
        'broadcasting.default' => 'reverb',
        'broadcasting.connections.reverb' => ['driver' => 'reverb', 'key' => 'clave', 'secret' => 'secreto', 'app_id' => '1', 'options' => ['host' => 'localhost', 'port' => 8080, 'scheme' => 'http', 'useTLS' => false]],
    ]);
    Broadcast::forgetDrivers();
    require base_path('routes/channels.php');
    $datos = fn (string $canal) => ['socket_id' => '123.456', 'channel_name' => $canal];

    $this->post('/admin/en-vivo/auth', $datos('private-admin'))->assertRedirect('/login');
    $this->actingAs($this->cliente)->post('/admin/en-vivo/auth', $datos('private-admin'))->assertForbidden();

    $this->actingAs($this->admin);
    $this->post('/admin/en-vivo/auth', $datos('private-admin'))->assertOk()->assertJsonStructure(['auth']);
    $this->post('/admin/en-vivo/auth', $datos('private-negocio.'.$this->tienda->id))->assertForbidden();
    $this->post('/admin/en-vivo/auth', $datos('private-usuario.'.$this->admin->id))->assertForbidden();
    // Suscribirse no es una acción del administrador: no queda en el registro.
    expect(DB::table('admin_acciones')->count())->toBe(0);

    // Una cuenta suspendida no escucha nada.
    $this->admin->forceFill(['suspendido_at' => now()])->save();
    $this->post('/admin/en-vivo/auth', $datos('private-admin'))->assertForbidden();

    // La página del panel trae la configuración del canal.
    $this->admin->forceFill(['suspendido_at' => null])->save();
    $this->get('/admin/pedidos')->assertSee('"canal":"admin"', false)->assertSee('name="csrf-token"', false);
});
