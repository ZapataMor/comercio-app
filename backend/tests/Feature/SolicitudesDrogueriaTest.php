<?php

use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\Solicitud;
use App\Models\TipoNegocio;
use App\Models\User;
use App\Notifications\AvisoSolicitud;
use App\Support\Busqueda;
use App\Support\ConsultaDrogueria;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

// Usa droguerías en sus ejemplos: están apagadas por defecto (ver DrogueriasApagadasTest).
beforeEach(fn () => config(['vitrina.droguerias' => true]));

// Consultas abiertas a droguerías: «Tengo cólicos» → las droguerías cercanas
// ofrecen → la persona elige en el orden de llegada → pedido normal.

beforeEach(function () {
    config(['firebase.projects.'.config('firebase.default', 'app').'.credentials' => 'testing']);
    Notification::fake();
});

/** Una droguería abierta en el centro de Maicao (o donde se diga), con su dueño. */
function drogueriaConsulta(string $nombre, array $cambios = []): Negocio
{
    $dueno = User::factory()->create();
    $negocio = $dueno->negocio()->create($cambios + ['nombre' => $nombre, 'activo' => true, 'lat' => 11.3790, 'lng' => -72.2400, 'barrio' => 'Centro']);
    $negocio->tiposNegocio()->attach(TipoNegocio::firstOrCreate(['slug' => 'drogueria'], ['nombre' => 'Droguería'])->id);

    return $negocio;
}

function duenoDe(Negocio $n): User
{
    return User::find($n->user_id);
}

/** Quien consulta, con su casa a pocas cuadras del centro. */
function clienteConsulta(): User
{
    $u = User::factory()->create(['name' => 'Ana', 'apellidos' => 'Ruiz', 'telefono' => '3001239876']);
    $u->clienteDirecciones()->create([
        'direccion' => 'Calle 12 #10-20', 'barrio' => 'Santa Isabel', 'lat' => 11.3800, 'lng' => -72.2420,
        'fotos' => ['frente' => 'f.jpg', 'izquierda' => 'i.jpg', 'derecha' => 'd.jpg'],
    ]);

    return $u;
}

function consultar(User $u, array $cambios = [])
{
    Sanctum::actingAs($u);

    return test()->postJson('/api/solicitudes', $cambios + [
        'tipo' => 'drogueria',
        'texto' => 'Tengo cólicos muy fuertes',
        'para' => 'adulto',
        'desde' => 'hoy',
        'direccion_id' => $u->clienteDirecciones()->first()->id,
        'acepto_datos' => true,
    ]);
}

function ofrecer(Negocio $n, int $solicitudId, array $lineas, ?string $mensaje = null)
{
    Sanctum::actingAs(duenoDe($n));

    return test()->putJson("/api/negocios/{$n->id}/solicitudes/{$solicitudId}/oferta", ['lineas' => $lineas, 'mensaje' => $mensaje]);
}

it('le llega solo a las droguerías abiertas y cercanas, sin decirles quién pregunta', function () {
    $cerca = drogueriaConsulta('Farmacia 1A');
    $cerrada = drogueriaConsulta('Droguería Cerrada', ['activo' => false]);
    $lejos = drogueriaConsulta('Droguería Riohacha', ['lat' => 11.5444, 'lng' => -72.9072]);
    $otroTipo = User::factory()->create()->negocio()->create(['nombre' => 'Panadería', 'activo' => true, 'lat' => 11.3790, 'lng' => -72.2400]);

    $s = consultar(clienteConsulta())->assertCreated()->json('solicitud');
    expect($s['negocios_avisados'])->toBe(1)->and($s['estado'])->toBe('abierta');

    Notification::assertSentTo(duenoDe($cerca), AvisoSolicitud::class);
    Notification::assertNotSentTo([duenoDe($cerrada), duenoDe($lejos), User::find($otroTipo->user_id)], AvisoSolicitud::class);

    Sanctum::actingAs(duenoDe($cerca));
    $bandeja = $this->getJson("/api/negocios/{$cerca->id}/solicitudes")->assertOk();
    $bandeja->assertJsonCount(1, 'por_responder')->assertJsonPath('por_responder.0.texto', 'Tengo cólicos muy fuertes')
        ->assertJsonPath('por_responder.0.barrio', 'Santa Isabel')
        ->assertJsonPath('por_responder.0.datos.para_texto', 'Adulto');
    expect(json_encode($bandeja->json()))->not->toContain('Ana')->not->toContain('3001239876');

    // Al que no le llegó, ni la ve.
    Sanctum::actingAs(duenoDe($lejos));
    $this->getJson("/api/negocios/{$lejos->id}/solicitudes/{$s['id']}")->assertNotFound();
    $this->getJson("/api/negocios/{$lejos->id}/solicitudes")->assertJsonCount(0, 'por_responder');
});

it('sin droguerías abiertas cerca lo dice y no publica nada', function () {
    drogueriaConsulta('Droguería Cerrada', ['activo' => false]);

    consultar(clienteConsulta())->assertStatus(422)->assertJsonPath('codigo', 'sin_negocios');
    expect(Solicitud::count())->toBe(0);
});

it('ante una señal de alarma pide llamar al 123 antes de publicar', function () {
    drogueriaConsulta('Farmacia 1A');
    $u = clienteConsulta();

    consultar($u, ['texto' => 'Tengo dolor en el pecho y me falta el aire'])->assertStatus(422)
        ->assertJsonPath('codigo', 'senal_alarma')->assertJsonPath('alerta.telefonos.0.numero', '123');
    expect(Solicitud::count())->toBe(0);

    // Si ya lo vio y quiere publicar igual, se publica (y queda anotado).
    consultar($u, ['texto' => 'Tengo dolor en el pecho y me falta el aire', 'confirmo_alerta' => true])->assertCreated();
    expect(Solicitud::first()->alerta_confirmada)->toBeTrue();
});

it('sin aceptar que las droguerías lean la consulta no se publica', function () {
    drogueriaConsulta('Farmacia 1A');
    consultar(clienteConsulta(), ['acepto_datos' => false])->assertStatus(422)->assertJsonValidationErrors('acepto_datos');
});

it('sugiere los productos del catálogo de la droguería que sirven para lo que cuenta', function () {
    $n = drogueriaConsulta('Farmacia 1A');
    $buscapina = $n->productos()->create(['nombre' => 'Buscapina Fem x 10', 'precio' => 7000]);
    $n->productos()->create(['nombre' => 'Acetaminofén 500 mg', 'precio' => 3000]);
    $n->productos()->create(['nombre' => 'Crema dental', 'precio' => 5000]);
    $s = consultar(clienteConsulta())->json('solicitud');

    Sanctum::actingAs(duenoDe($n));
    $sugeridos = collect($this->getJson("/api/negocios/{$n->id}/solicitudes/{$s['id']}")->assertOk()->json('solicitud.sugeridos'));

    expect($sugeridos->pluck('nombre'))->toContain('Buscapina Fem x 10', 'Acetaminofén 500 mg')->not->toContain('Crema dental');
    expect($sugeridos->firstWhere('id', $buscapina->id)['precio'])->toBe(7000);

    // Y busca en su catálogo lo que no salió sugerido.
    $this->getJson("/api/negocios/{$n->id}/solicitudes/{$s['id']}?buscar=crema")->assertOk()
        ->assertJsonCount(1, 'encontrados')->assertJsonPath('encontrados.0.nombre', 'Crema dental');
});

it('reconoce los síntomas comunes y las urgencias', function () {
    expect(ConsultaDrogueria::terminos('Me duele mucho la cabeza'))->toContain(Busqueda::normalizar('dolex'))
        ->and(ConsultaDrogueria::terminos('Tengo gripa'))->toContain(Busqueda::normalizar('antigripal'))
        ->and(ConsultaDrogueria::alerta('Tengo cólicos'))->toBeNull()
        ->and(ConsultaDrogueria::alerta('mi hijo se desmayó'))->not->toBeNull()
        ->and(ConsultaDrogueria::alerta('quiero morir')['telefonos'][0]['numero'])->toBe('192');
});

it('las ofertas le llegan en el orden en que llegaron, no por precio, y nadie ve las de los demás', function () {
    $primera = drogueriaConsulta('Farmacia 1A');
    $segunda = drogueriaConsulta('Farmacia La Frontera');
    $u = clienteConsulta();
    $s = consultar($u)->json('solicitud');

    $dolex = $primera->productos()->create(['nombre' => 'Dolex Fem', 'precio' => 10000]);
    ofrecer($primera, $s['id'], [['producto_id' => $dolex->id, 'precio' => 10000, 'cantidad' => 1]], 'Una cada 8 horas.')->assertOk();
    $this->travel(1)->minutes();
    ofrecer($segunda, $s['id'], [['nombre' => 'Buscapina Fem', 'precio' => 7000, 'cantidad' => 1]])->assertOk();
    Notification::assertSentTo($u, AvisoSolicitud::class);

    Sanctum::actingAs($u);
    $ofertas = $this->getJson("/api/solicitudes/{$s['id']}")->assertOk()->json('solicitud.ofertas');
    expect(collect($ofertas)->pluck('negocio.nombre')->all())->toBe(['Farmacia 1A', 'Farmacia La Frontera'])
        ->and($ofertas[0]['orden'])->toBe(1)
        ->and($ofertas[0]['mensaje'])->toBe('Una cada 8 horas.')
        ->and($ofertas[0]['lineas'][0]['nombre'])->toBe('Dolex Fem')
        ->and($ofertas[0]['total'])->toBe(10000 + (int) $ofertas[0]['costo_domicilio']);

    // La segunda solo sabe cuántas ofertas van.
    Sanctum::actingAs(duenoDe($segunda));
    $vista = $this->getJson("/api/negocios/{$segunda->id}/solicitudes/{$s['id']}")->assertOk()->json('solicitud');
    expect($vista['ofertas'])->toBe(2)->and(json_encode($vista))->not->toContain('Dolex');
});

it('elegir una oferta deja un pedido ya aceptado y les avisa a todos', function () {
    $elegida = drogueriaConsulta('Farmacia 1A');
    $otra = drogueriaConsulta('Farmacia La Frontera');
    $u = clienteConsulta();
    $s = consultar($u)->json('solicitud');
    ofrecer($elegida, $s['id'], [['nombre' => 'Dolex Fem', 'precio' => 10000, 'cantidad' => 2]])->assertOk();
    ofrecer($otra, $s['id'], [['nombre' => 'Buscapina Fem', 'precio' => 7000, 'cantidad' => 1]])->assertOk();
    $ofertas = collect(Solicitud::find($s['id'])->ofertas)->keyBy('negocio_id');

    Sanctum::actingAs($u);
    $res = $this->postJson("/api/solicitudes/{$s['id']}/ofertas/{$ofertas[$elegida->id]->id}/elegir", [
        'metodo_pago' => 'efectivo', 'tipo_entrega' => 'domicilio', 'telefono_contacto' => '3001239876', 'paga_con' => 50000,
    ])->assertCreated();

    $pedido = Pedido::find($res->json('pedido_id'));
    expect($pedido->negocio_id)->toBe($elegida->id)
        ->and($pedido->estado)->toBe('aceptado')
        ->and((float) $pedido->subtotal)->toBe(20000.0)
        ->and($pedido->items()->first()->nombre)->toBe('Dolex Fem')
        ->and((float) $pedido->paga_con)->toBe(50000.0)
        ->and($pedido->direccion_entrega)->toContain('Calle 12 #10-20')
        ->and($res->json('solicitud.estado'))->toBe('elegida');
    expect($ofertas[$otra->id]->fresh()->estado)->toBe('no_elegida');

    Notification::assertSentTo(duenoDe($elegida), AvisoSolicitud::class, fn ($n) => $n->tipo === 'solicitud_elegida' && $n->pedidoId === $pedido->id);
    Notification::assertSentTo(duenoDe($otra), AvisoSolicitud::class, fn ($n) => $n->titulo === 'Eligieron otra oferta');

    // Ya no se puede elegir otra, ni ofrecer.
    $this->postJson("/api/solicitudes/{$s['id']}/ofertas/{$ofertas[$otra->id]->id}/elegir", [
        'metodo_pago' => 'efectivo', 'tipo_entrega' => 'domicilio', 'telefono_contacto' => '3001239876',
    ])->assertStatus(409);
    ofrecer($otra, $s['id'], [['nombre' => 'Otra', 'precio' => 5000, 'cantidad' => 1]])->assertStatus(409);

    Sanctum::actingAs(duenoDe($elegida));
    $this->getJson("/api/negocios/{$elegida->id}/solicitudes")->assertJsonPath('respondidas.0.estado', 'te_eligieron')
        ->assertJsonPath('respondidas.0.pedido_id', $pedido->id);
});

it('solo recibe hasta el máximo de ofertas', function () {
    config(['solicitudes.max_ofertas' => 1]);
    $a = drogueriaConsulta('A');
    $b = drogueriaConsulta('B');
    $s = consultar(clienteConsulta())->json('solicitud');

    ofrecer($a, $s['id'], [['nombre' => 'Dolex', 'precio' => 5000, 'cantidad' => 1]])->assertOk();
    ofrecer($b, $s['id'], [['nombre' => 'Dolex', 'precio' => 4000, 'cantidad' => 1]])->assertStatus(409);
    // Cambiar la propia sí se puede.
    ofrecer($a, $s['id'], [['nombre' => 'Dolex', 'precio' => 4500, 'cantidad' => 1]])->assertOk()->assertJsonPath('message', 'Cambiamos tu oferta.');
});

it('al vencer se cierra y ya no se puede ofrecer ni elegir', function () {
    $n = drogueriaConsulta('Farmacia 1A');
    $u = clienteConsulta();
    $s = consultar($u)->json('solicitud');
    ofrecer($n, $s['id'], [['nombre' => 'Dolex', 'precio' => 5000, 'cantidad' => 1]])->assertOk();

    $this->travel(21)->minutes();
    Sanctum::actingAs($u);
    $this->getJson("/api/solicitudes/{$s['id']}")->assertJsonPath('solicitud.estado', 'vencida')
        ->assertJsonPath('solicitud.ofertas.0.estado', 'no_elegida');
    ofrecer($n, $s['id'], [['nombre' => 'Dolex', 'precio' => 5000, 'cantidad' => 1]])->assertStatus(409);
});

it('una persona tiene máximo dos consultas abiertas', function () {
    drogueriaConsulta('Farmacia 1A');
    $u = clienteConsulta();
    consultar($u)->assertCreated();
    consultar($u)->assertCreated();
    consultar($u)->assertStatus(409);

    // Cancelando una, puede hacer otra.
    $this->putJson('/api/solicitudes/'.Solicitud::first()->id.'/cancelar')->assertOk()->assertJsonPath('solicitud.estado', 'cancelada');
    consultar($u)->assertCreated();
});

it('«No lo tengo» la saca de la bandeja, y retirar la oferta la quita de la lista de la persona', function () {
    $n = drogueriaConsulta('Farmacia 1A');
    $u = clienteConsulta();
    $s = consultar($u)->json('solicitud');

    Sanctum::actingAs(duenoDe($n));
    $this->putJson("/api/negocios/{$n->id}/solicitudes/{$s['id']}/descartar")->assertOk();
    $this->getJson("/api/negocios/{$n->id}/solicitudes")->assertJsonCount(0, 'por_responder');
    $this->getJson('/api/negocios/mios/consultas')->assertJsonPath('negocios.0.por_responder', 0);

    ofrecer($n, $s['id'], [['nombre' => 'Dolex', 'precio' => 5000, 'cantidad' => 1]])->assertOk();
    $this->deleteJson("/api/negocios/{$n->id}/solicitudes/{$s['id']}/oferta")->assertOk();

    Sanctum::actingAs($u);
    $this->getJson("/api/solicitudes/{$s['id']}")->assertJsonCount(0, 'solicitud.ofertas')->assertJsonPath('solicitud.negocios_sin', 0);
});

it('los reportes quitan la oferta y, si se juntan, el negocio deja de recibir consultas', function () {
    config(['solicitudes.reportes_para_pausar' => 2]);
    $n = drogueriaConsulta('Farmacia Abusiva');

    foreach (range(1, 2) as $i) {
        $u = clienteConsulta();
        $s = consultar($u)->json('solicitud');
        ofrecer($n, $s['id'], [['nombre' => 'Dolex', 'precio' => 900000, 'cantidad' => 1]])->assertOk();
        $oferta = Solicitud::find($s['id'])->ofertas()->first();
        Sanctum::actingAs($u);
        $this->postJson("/api/solicitudes/{$s['id']}/ofertas/{$oferta->id}/reportar", ['motivo' => 'Precio absurdo'])
            ->assertOk()->assertJsonCount(0, 'solicitud.ofertas');
    }

    consultar(clienteConsulta())->assertStatus(422)->assertJsonPath('codigo', 'sin_negocios');
});

it('la foto de la fórmula la ven quien consulta y las droguerías a las que les llegó', function () {
    Storage::fake('local');
    $n = drogueriaConsulta('Farmacia 1A');
    $lejos = drogueriaConsulta('Droguería Riohacha', ['lat' => 11.5444, 'lng' => -72.9072]);
    $u = clienteConsulta();
    $s = consultar($u, ['formula' => UploadedFile::fake()->image('formula.jpg')])->assertCreated()->json('solicitud');
    expect($s['tiene_formula'])->toBeTrue();

    $this->get("/api/solicitudes/{$s['id']}/formula")->assertOk();
    Sanctum::actingAs(duenoDe($n));
    $this->get("/api/solicitudes/{$s['id']}/formula")->assertOk();
    Sanctum::actingAs(duenoDe($lejos));
    $this->get("/api/solicitudes/{$s['id']}/formula")->assertForbidden();
});

it('no se ofrece con el negocio cerrado ni sin permiso de pedidos', function () {
    $n = drogueriaConsulta('Farmacia 1A');
    $s = consultar(clienteConsulta())->json('solicitud');
    $n->update(['activo' => false]);

    ofrecer($n, $s['id'], [['nombre' => 'Dolex', 'precio' => 5000, 'cantidad' => 1]])->assertStatus(409);

    Sanctum::actingAs(User::factory()->create());
    $this->putJson("/api/negocios/{$n->id}/solicitudes/{$s['id']}/oferta", ['lineas' => [['nombre' => 'Dolex', 'precio' => 5000, 'cantidad' => 1]]])
        ->assertForbidden();
});

it('al eliminar la cuenta se borran sus consultas', function () {
    drogueriaConsulta('Farmacia 1A');
    $u = clienteConsulta();
    consultar($u)->assertCreated();

    App\Support\EliminarCuenta::ejecutar($u);
    expect(Solicitud::where('user_id', $u->id)->count())->toBe(0);
});
