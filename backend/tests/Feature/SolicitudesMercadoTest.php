<?php

use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\Solicitud;
use App\Models\TipoNegocio;
use App\Models\User;
use App\Notifications\AvisoSolicitud;
use App\Support\Busqueda;
use App\Support\ConsultaMercado;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;

// Listas de mercado a las tiendas de barrio: la persona arma su lista → las
// tiendas cercanas la cotizan (total, qué les falta, qué cambian de marca) →
// elige en el orden de llegada → pedido normal con lo que la tienda tenía.

beforeEach(function () {
    config(['firebase.projects.'.config('firebase.default', 'app').'.credentials' => 'testing']);
    Notification::fake();
});

function tiendaMercado(string $nombre, string $tipo = 'Minimercado', array $cambios = []): Negocio
{
    $dueno = User::factory()->create();
    $negocio = $dueno->negocio()->create($cambios + ['nombre' => $nombre, 'activo' => true, 'lat' => 11.3790, 'lng' => -72.2400, 'barrio' => 'Centro']);
    $negocio->tiposNegocio()->attach(TipoNegocio::firstOrCreate(['nombre' => $tipo], ['slug' => Str::slug($tipo)])->id);

    return $negocio;
}

function clienteMercado(): User
{
    $u = User::factory()->create(['name' => 'Luz', 'apellidos' => 'Pérez', 'telefono' => '3001112233']);
    $u->clienteDirecciones()->create([
        'direccion' => 'Calle 12 #10-20', 'barrio' => 'Santa Isabel', 'lat' => 11.3800, 'lng' => -72.2420,
        'fotos' => ['frente' => 'f.jpg', 'izquierda' => 'i.jpg', 'derecha' => 'd.jpg'],
    ]);

    return $u;
}

function pedirLista(User $u, array $cambios = [])
{
    Sanctum::actingAs($u);

    return test()->postJson('/api/solicitudes', $cambios + [
        'tipo' => 'mercado',
        'lista' => [
            ['nombre' => 'Arroz Diana 1 kg', 'cantidad' => 2],
            ['nombre' => 'huevos', 'cantidad' => 30],
            ['nombre' => 'Aceite', 'cantidad' => 1],
            ['nombre' => 'Huevos', 'cantidad' => 6],
        ],
        'nota' => 'Los huevos, rojos por favor',
        'acepta_reemplazos' => true,
        'direccion_id' => $u->clienteDirecciones()->first()->id,
        'acepto_datos' => true,
    ]);
}

function cotizar(Negocio $n, int $solicitudId, array $lineas)
{
    Sanctum::actingAs(User::find($n->user_id));

    return test()->putJson("/api/negocios/{$n->id}/solicitudes/{$solicitudId}/oferta", ['lineas' => $lineas]);
}

it('la lista llega a minimercados y supermercados cercanos, sin repetidos y sin decir quién la pide', function () {
    $mini = tiendaMercado('Tienda Don Pepe');
    $super = tiendaMercado('Súper El Ahorro', 'Supermercado');
    $drogueria = tiendaMercado('Farmacia 1A', 'Droguería');
    tiendaMercado('Tienda Cerrada', 'Minimercado', ['activo' => false]);

    $s = pedirLista(clienteMercado())->assertCreated()->json('solicitud');

    expect($s['tipo'])->toBe('mercado')
        ->and($s['negocios_avisados'])->toBe(2)
        // «huevos» y «Huevos» se suman en uno.
        ->and($s['datos']['lista'])->toBe([
            ['nombre' => 'Arroz Diana 1 kg', 'cantidad' => 2],
            ['nombre' => 'Huevos', 'cantidad' => 36],
            ['nombre' => 'Aceite', 'cantidad' => 1],
        ])
        ->and($s['texto'])->toBe('Arroz Diana 1 kg, Huevos y Aceite')
        ->and($s['datos']['acepta_reemplazos'])->toBeTrue()
        ->and($s['datos']['nota'])->toBe('Los huevos, rojos por favor');

    $solicitud = Solicitud::find($s['id']);
    expect($solicitud->expira_at->diffInMinutes(now(), true))->toBeGreaterThan(29);

    Notification::assertSentTo(User::find($mini->user_id), AvisoSolicitud::class,
        fn ($n) => $n->titulo === 'Lista de mercado cerca 🛒' && str_contains($n->cuerpo, '3 productos'));
    Notification::assertNotSentTo(User::find($drogueria->user_id), AvisoSolicitud::class);

    Sanctum::actingAs(User::find($super->user_id));
    $bandeja = $this->getJson("/api/negocios/{$super->id}/solicitudes")->assertOk();
    expect($bandeja->json('por_responder.0.texto'))->toBe('Arroz Diana 1 kg, Huevos y Aceite')
        ->and(json_encode($bandeja->json()))->not->toContain('Luz')->not->toContain('3001112233');
});

it('no publica una lista vacía ni sin tiendas cerca', function () {
    $u = clienteMercado();
    pedirLista($u, ['lista' => []])->assertUnprocessable()->assertJsonValidationErrors('lista');

    pedirLista($u)->assertUnprocessable()->assertJsonPath('codigo', 'sin_negocios')
        ->assertJsonPath('message', 'Ahora no hay tiendas abiertas cerca de esa dirección. Prueba más tarde o busca en el catálogo.');
});

it('la tienda ve, por cada producto de la lista, los de su catálogo que se le parecen', function () {
    $t = tiendaMercado('Tienda Don Pepe');
    $arroz = $t->productos()->create(['nombre' => 'Arroz Diana x 1000 g', 'precio' => 4500, 'disponible' => true]);
    $t->productos()->create(['nombre' => 'Arroz Roa x 500 g', 'precio' => 2300, 'disponible' => true]);
    $t->productos()->create(['nombre' => 'Huevos rojos AA x 30', 'precio' => 16000, 'disponible' => true]);
    $t->productos()->create(['nombre' => 'Jabón de loza', 'precio' => 3000, 'disponible' => true]);
    // «Pan» no debe traer la panela ni lo que diga «pan» en la descripción.
    $t->productos()->create(['nombre' => 'Panela x2', 'precio' => 4000, 'disponible' => true]);
    $t->productos()->create(['nombre' => 'Mantequilla', 'descripcion' => 'Para el pan', 'precio' => 5000, 'disponible' => true]);
    $pan = $t->productos()->create(['nombre' => 'Pan tajado', 'precio' => 6000, 'disponible' => true]);
    Busqueda::reindexar();

    $s = pedirLista(clienteMercado(), ['lista' => [
        ['nombre' => 'Arroz Diana 1 kg', 'cantidad' => 2],
        ['nombre' => 'Huevo', 'cantidad' => 30],
        ['nombre' => 'Aceite', 'cantidad' => 1],
        ['nombre' => 'Pan', 'cantidad' => 1],
    ]])->json('solicitud');
    Sanctum::actingAs(User::find($t->user_id));
    $porItem = $this->getJson("/api/negocios/{$t->id}/solicitudes/{$s['id']}")->assertOk()->json('solicitud.sugeridos_lista');

    expect($porItem)->toHaveCount(4)
        ->and($porItem[0]['nombre'])->toBe('Arroz Diana 1 kg')
        // Primero el de la misma marca.
        ->and($porItem[0]['productos'][0]['id'])->toBe($arroz->id)
        ->and(collect($porItem[0]['productos'])->pluck('nombre')->all())->toContain('Arroz Roa x 500 g')
        ->and($porItem[1]['productos'][0]['nombre'])->toBe('Huevos rojos AA x 30')
        // No tiene aceite.
        ->and($porItem[2]['productos'])->toBe([])
        ->and(collect($porItem[3]['productos'])->pluck('id')->all())->toBe([$pan->id]);
});

it('cotiza con lo que tiene: la persona ve cuánto cubre, qué le falta y qué cambió de marca', function () {
    $t = tiendaMercado('Tienda Don Pepe');
    $arroz = $t->productos()->create(['nombre' => 'Arroz Roa x 1000 g', 'precio' => 4300, 'disponible' => true]);
    $s = pedirLista(clienteMercado())->json('solicitud');

    cotizar($t, $s['id'], [
        ['item' => 1, 'nombre' => 'Huevos rojos', 'precio' => 550, 'cantidad' => 36],
        ['item' => 0, 'producto_id' => $arroz->id, 'precio' => 4300, 'cantidad' => 2, 'reemplazo' => true],
    ])->assertOk();

    Notification::assertSentTo(Solicitud::find($s['id'])->user, AvisoSolicitud::class,
        fn ($n) => $n->titulo === 'Llegó la primera oferta 🛒' && str_contains($n->cuerpo, 'tiene 2 de 3 productos'));

    Sanctum::actingAs(Solicitud::find($s['id'])->user);
    $oferta = $this->getJson("/api/solicitudes/{$s['id']}")->json('solicitud.ofertas.0');
    expect($oferta['cobertura'])->toBe(['tiene' => 2, 'de' => 3, 'faltan' => ['Aceite'], 'reemplazos' => 1])
        ->and($oferta['subtotal'])->toBe(550 * 36 + 4300 * 2)
        // En el orden de la lista.
        ->and($oferta['lineas'][0]['nombre'])->toBe('Arroz Roa x 1000 g')
        ->and($oferta['lineas'][0]['reemplazo'])->toBeTrue();

    // Elegirla deja un pedido con lo que la tienda tenía.
    $res = $this->postJson("/api/solicitudes/{$s['id']}/ofertas/{$oferta['id']}/elegir", [
        'metodo_pago' => 'efectivo', 'tipo_entrega' => 'domicilio', 'telefono_contacto' => '3001112233',
    ])->assertCreated()->assertJsonPath('message', '¡Listo! La tienda ya está preparando tu pedido.');
    $pedido = Pedido::find($res->json('pedido_id'));
    expect($pedido->items()->count())->toBe(2)
        ->and((float) $pedido->subtotal)->toBe((float) (550 * 36 + 4300 * 2))
        ->and($pedido->estado)->toBe('aceptado');
});

it('no deja cotizar otra marca si la persona no acepta reemplazos, ni productos que no están en la lista', function () {
    $t = tiendaMercado('Tienda Don Pepe');
    $s = pedirLista(clienteMercado(), ['acepta_reemplazos' => false])->json('solicitud');

    cotizar($t, $s['id'], [['item' => 0, 'nombre' => 'Arroz Roa', 'precio' => 4300, 'cantidad' => 2, 'reemplazo' => true]])
        ->assertUnprocessable()->assertJsonValidationErrors('lineas');
    cotizar($t, $s['id'], [['item' => 7, 'nombre' => 'Gaseosa', 'precio' => 3000, 'cantidad' => 1]])
        ->assertUnprocessable()->assertJsonValidationErrors('lineas.0.item');
    cotizar($t, $s['id'], [['nombre' => 'Arroz', 'precio' => 4300, 'cantidad' => 2]])
        ->assertUnprocessable()->assertJsonValidationErrors('lineas.0.item');
    cotizar($t, $s['id'], [
        ['item' => 0, 'nombre' => 'Arroz', 'precio' => 4300, 'cantidad' => 2],
        ['item' => 0, 'nombre' => 'Arroz otra vez', 'precio' => 4000, 'cantidad' => 2],
    ])->assertUnprocessable()->assertJsonValidationErrors('lineas.0.item');
});

it('el Inicio de la tienda sabe que recibe listas de mercado', function () {
    $t = tiendaMercado('Tienda Don Pepe');
    pedirLista(clienteMercado())->assertCreated();

    Sanctum::actingAs(User::find($t->user_id));
    $this->getJson('/api/negocios/mios/consultas')->assertOk()
        ->assertJsonPath('negocios.0.tipos', ['mercado'])
        ->assertJsonPath('negocios.0.por_responder', 1);
});

it('quita medidas y números al buscar en el catálogo', function () {
    expect(ConsultaMercado::terminos('Arroz Diana x 500g 2 kilos'))->toHaveCount(2)
        ->and(ConsultaMercado::terminos('1 kg'))->toBe([])
        ->and(ConsultaMercado::resumen([['nombre' => 'Arroz'], ['nombre' => 'Huevos'], ['nombre' => 'Aceite'], ['nombre' => 'Sal'], ['nombre' => 'Café']]))
        ->toBe('Arroz, Huevos, Aceite y 2 más');
});

it('cobra un panal cuando piden 30 huevos, no 30 panales', function () {
    $q = fn (string $pedido, int $cantidad, string $producto) => array_values(ConsultaMercado::paquetes($pedido, $cantidad, $producto));

    expect($q('Huevos', 30, 'Huevos AA x30'))->toBe([1, 30])
        ->and($q('Huevos', 40, 'Huevos rojos AA x 30'))->toBe([2, 30])
        ->and($q('Papel higiénico', 2, 'Papel higiénico x12'))->toBe([2, null])
        ->and($q('Huevos x30', 30, 'Huevos AA x30'))->toBe([30, null])
        ->and($q('Arroz', 50, 'Arroz Roa x 50 g'))->toBe([50, null])
        ->and($q('Leche', 4, 'Leche entera 1 L'))->toBe([4, null]);
});

it('dice cuántas tiendas abiertas hay cerca y qué venden, sin decir cuáles son', function () {
    $t = tiendaMercado('Tienda Don Pepe');
    $t->productos()->create(['nombre' => 'Arroz Diana 1 kg', 'precio' => 4500, 'disponible' => true]);
    $t->productos()->create(['nombre' => 'Aceite 1 L', 'precio' => 9000, 'disponible' => true]);
    $t->productos()->create(['nombre' => 'Agotado', 'precio' => 4500, 'disponible' => false]);
    $otra = tiendaMercado('Mercado Ya', 'Supermercado');
    $otra->productos()->create(['nombre' => 'Arroz Diana 1 kg', 'precio' => 4600, 'disponible' => true]);
    tiendaMercado('Cerrada', 'Minimercado', ['activo' => false]);
    $u = clienteMercado();
    Sanctum::actingAs($u);
    $ruta = '/api/solicitudes/mercado/cerca?direccion_id=';

    $r = $this->getJson($ruta.$u->clienteDirecciones()->first()->id)->assertOk();
    expect($r->json())->toBe(['tiendas' => 2, 'productos' => ['Arroz Diana 1 kg', 'Aceite 1 L']]);
    // La dirección de otra persona no sirve.
    $this->getJson($ruta.clienteMercado()->clienteDirecciones()->first()->id)->assertNotFound();
});

it('el seeder de mercado deja la lista de Laura cotizada por tres tiendas y no la duplica', function () {
    $this->seed([Database\Seeders\RoleSeeder::class, Database\Seeders\MercadoDemoSeeder::class, Database\Seeders\MercadoDemoSeeder::class]);
    $lista = Solicitud::where('tipo', 'mercado')->sole();

    expect($lista->ofertas()->count())->toBe(3)
        // El panal de 30, una sola vez.
        ->and($lista->ofertas()->max('subtotal'))->toBeLessThan(100000);
});

it('pedir «huevos» encuentra el huevo suelto y pone primero el panal que alcanza', function () {
    $t = tiendaMercado('Tienda Don Pepe');
    $t->productos()->create(['nombre' => 'Huevo AA', 'precio' => 700, 'disponible' => true]);
    $t->productos()->create(['nombre' => 'Huevos AA x30', 'precio' => 17500, 'disponible' => true]);
    Busqueda::reindexar();
    $sugeridos = fn (int $cantidad) => collect(ConsultaMercado::sugeridos($t, new Solicitud([
        'datos' => ['lista' => [['nombre' => 'Huevos', 'cantidad' => $cantidad]]],
    ]))[0]['productos']);

    expect($sugeridos(30)->map(fn ($p) => [$p['nombre'], $p['cantidad'], $p['trae']])->all())
        ->toBe([['Huevos AA x30', 1, 30], ['Huevo AA', 30, null]])
        ->and($sugeridos(6)->pluck('nombre')->first())->toBe('Huevo AA')
        ->and($sugeridos(6)->first())->not->toHaveKey('puntos');
});

it('avisa una sola vez que la lista se va a cerrar, y solo si hay ofertas sin elegir', function () {
    $t = tiendaMercado('Tienda Don Pepe');
    $u = clienteMercado();
    $id = pedirLista($u)->json('solicitud.id');
    $sinOfertas = pedirLista($otro = clienteMercado())->json('solicitud.id');
    cotizar($t, $id, [['item' => 0, 'nombre' => 'Arroz', 'precio' => 4500, 'cantidad' => 2]])->assertOk();
    $avisos = fn (User $quien) => Notification::sent($quien, AvisoSolicitud::class, fn ($n) => str_starts_with($n->titulo, 'Tu lista se cierra'));

    // Aún falta mucho.
    $this->artisan('solicitudes:avisar-cierre')->assertSuccessful();
    expect($avisos($u))->toHaveCount(0);

    $this->travel(26)->minutes();
    $this->artisan('solicitudes:avisar-cierre')->assertSuccessful();
    $this->artisan('solicitudes:avisar-cierre')->assertSuccessful();
    expect($avisos($u))->toHaveCount(1)
        ->and($avisos($u)->first()->titulo)->toBe('Tu lista se cierra en 4 minutos 🛒')
        ->and($avisos($u)->first()->cuerpo)->toBe('Tienes 1 oferta esperando. Mírala y decide.')
        ->and($avisos($otro))->toHaveCount(0);
});

it('no avisa del cierre si ya eligió o canceló', function () {
    $t = tiendaMercado('Tienda Don Pepe');
    $u = clienteMercado();
    $id = pedirLista($u)->json('solicitud.id');
    cotizar($t, $id, [['item' => 0, 'nombre' => 'Arroz', 'precio' => 4500, 'cantidad' => 2]])->assertOk();
    Sanctum::actingAs($u);
    $this->putJson("/api/solicitudes/{$id}/cancelar")->assertOk();

    $this->travel(27)->minutes();
    expect(App\Support\Solicitudes::avisarCierre())->toBe(0);
});
