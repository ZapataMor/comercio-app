<?php

use App\Models\Ajuste;
use App\Models\Barrio;
use App\Models\Cita;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\User;
use App\Notifications\CitaActualizada;
use App\Notifications\EstadoPedidoActualizado;
use App\Support\DestinosViaje;
use App\Support\LugaresCercanos;
use App\Support\UbicacionDomiciliario;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

// Negocios sin local: la persona trabaja bajo pedido desde su casa. No salen en
// ningún mapa y la dirección solo la ve quien va a recoger un pedido
// o tiene una cita confirmada.

beforeEach(function () {
    foreach (['administrador', 'usuario', 'domiciliario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
    config(['firebase.projects.app.credentials' => 'fake.json']);
    Notification::fake();
    Ajuste::guardar(Ajuste::TARIFA_DOMICILIO, 5000);
});

const CASA = ['direccion' => 'Calle 77 #8-91', 'barrio' => 'Los Olivos', 'lat' => 11.38, 'lng' => -72.24];

function casaUsuario(string $rol = 'usuario'): User
{
    $user = User::factory()->create(['telefono' => '3001234567']);
    $user->assignRole($rol);

    return $user;
}

/** @return array{0: User, 1: Negocio} */
function casaNegocio(array $datos = []): array
{
    $dueno = casaUsuario();

    return [$dueno, $dueno->negocio()->create(['nombre' => 'Tortas de Ana', 'activo' => true, 'desde_casa' => true, ...CASA, ...$datos])];
}

/** Pedido de una torta, ya en el estado indicado. */
function casaPedido(Negocio $negocio, User $cliente, string $tipo, string $estado, ?User $domiciliario = null): Pedido
{
    return Pedido::create([
        'negocio_id' => $negocio->id, 'user_id' => $cliente->id, 'domiciliario_id' => $domiciliario?->id,
        'estado' => $estado, 'tipo_entrega' => $tipo, 'metodo_pago' => 'efectivo',
        'subtotal' => 5000, 'costo_domicilio' => 0, 'total' => 5000,
        'direccion_entrega' => $tipo === 'recoger' ? Pedido::textoRecoger($negocio) : 'Calle 5 - Barrio Centro',
        'entrega_lat' => $tipo === 'recoger' ? null : 11.40, 'entrega_lng' => $tipo === 'recoger' ? null : -72.24,
        'telefono_contacto' => '3001234567',
    ]);
}

test('no sale en el mapa, ni al buscar en él, ni cerca de una propiedad, ni ubica su barrio', function () {
    [, $negocio] = casaNegocio();
    Barrio::create(['nombre' => 'Los Olivos', 'aprobado' => true]);
    Sanctum::actingAs(casaUsuario());

    $this->getJson('/api/negocios/mapa')->assertOk()->assertJsonCount(0, 'negocios');
    expect(DestinosViaje::buscar('Tortas de Ana')->pluck('nombre'))->not->toContain('Tortas de Ana')
        ->and(LugaresCercanos::de(CASA['lat'], CASA['lng']))->toBe([])
        ->and(Barrio::centro('Los Olivos'))->toBeNull();

    $negocio->update(['desde_casa' => false]);
    $this->getJson('/api/negocios/mapa')->assertJsonCount(1, 'negocios');
    expect(LugaresCercanos::de(CASA['lat'], CASA['lng']))->toHaveCount(1)
        ->and(Barrio::centro('Los Olivos'))->not->toBeNull();
});

test('el catálogo solo dice el barrio, nunca la dirección ni el punto', function () {
    [, $negocio] = casaNegocio();
    $negocio->productos()->create(['nombre' => 'Torta', 'precio' => 5000, 'tipo_venta' => 'cantidad', 'unidad_medida' => 'unidad', 'disponible' => true]);
    Sanctum::actingAs(casaUsuario());

    $this->getJson("/api/negocios/{$negocio->id}")->assertOk()
        ->assertJsonPath('negocio.desde_casa', true)
        ->assertJsonPath('negocio.barrio', 'Los Olivos')
        ->assertJsonPath('negocio.direccion', null)
        ->assertJsonPath('negocio.lat', null)
        ->assertJsonPath('negocio.lng', null);

    foreach (["/api/negocios/{$negocio->id}", '/api/negocios', '/api/negocios?vista=tarjetas', '/api/negocios?buscar=torta'] as $ruta) {
        $respuesta = $this->getJson($ruta)->assertOk();
        expect($respuesta->getContent())->toContain('Tortas de Ana')->not->toContain('Calle 77');
    }
    $this->getJson('/api/negocios?vista=tarjetas')->assertJsonPath('negocios.0.desde_casa', true);
});

test('el cliente ve dónde recoger solo mientras su pedido está listo', function () {
    [$dueno, $negocio] = casaNegocio();
    $torta = $negocio->productos()->create(['nombre' => 'Torta', 'precio' => 5000, 'tipo_venta' => 'cantidad', 'unidad_medida' => 'unidad', 'disponible' => true]);
    $cliente = casaUsuario();
    Sanctum::actingAs($cliente);
    $id = $this->postJson('/api/pedidos', [
        'negocio_id' => $negocio->id, 'items' => [['producto_id' => $torta->id, 'cantidad' => 1]],
        'metodo_pago' => 'efectivo', 'tipo_entrega' => 'recoger', 'telefono_contacto' => '3001234567',
    ])->assertCreated()->json('id');
    expect(Pedido::find($id)->direccion_entrega)->toBe('Recoger en la casa del vendedor');

    $escondida = function () use ($id, $cliente) {
        Sanctum::actingAs($cliente);
        $r = $this->getJson("/api/pedidos/{$id}")->assertOk()
            ->assertJsonPath('desde_casa', true)
            ->assertJsonPath('negocio_direccion', null)
            ->assertJsonPath('negocio_ubicacion', null);
        expect($r->getContent())->not->toContain('Calle 77');
    };

    $escondida();
    Sanctum::actingAs($dueno);
    $this->putJson("/api/negocios/{$negocio->id}/pedidos/{$id}/aceptar")->assertOk();
    $escondida();

    Sanctum::actingAs($dueno);
    $this->putJson("/api/negocios/{$negocio->id}/pedidos/{$id}/listo")->assertOk();
    Sanctum::actingAs($cliente);
    $codigo = $this->getJson("/api/pedidos/{$id}")->assertOk()
        ->assertJsonPath('negocio_direccion', 'Calle 77 #8-91')
        ->assertJsonPath('negocio_ubicacion.lat', 11.38)
        ->json('codigo_entrega');
    Notification::assertSentTo($cliente, EstadoPedidoActualizado::class, fn ($n) => $n->pedido->estado === 'listo'
        && str_contains($n->toFcm($cliente)->notification->body, 'dáselo al vendedor'));

    Sanctum::actingAs($dueno);
    $this->putJson("/api/negocios/{$negocio->id}/pedidos/{$id}/entregar-en-tienda", ['codigo' => $codigo])->assertOk();
    $escondida();
});

test('si el vendedor pasa a trabajar desde su casa, un pedido viejo tampoco la dice', function () {
    [, $negocio] = casaNegocio(['desde_casa' => false]);
    $cliente = casaUsuario();
    $pedido = casaPedido($negocio, $cliente, 'recoger', 'entregado');
    expect($pedido->direccion_entrega)->toContain('Calle 77');
    $negocio->update(['desde_casa' => true]);

    Sanctum::actingAs($cliente);
    expect($this->getJson("/api/pedidos/{$pedido->id}")->assertOk()->getContent())->not->toContain('Calle 77');
});

test('a domicilio, el cliente no ve la casa del vendedor ni al domiciliario saliendo de ella', function () {
    [, $negocio] = casaNegocio();
    $cliente = casaUsuario();
    $domiciliario = casaUsuario('domiciliario');
    $pedido = casaPedido($negocio, $cliente, 'domicilio', 'recogido', $domiciliario);
    UbicacionDomiciliario::guardar($domiciliario, 11.3801, -72.24);
    Sanctum::actingAs($cliente);
    $ver = fn () => $this->getJson("/api/pedidos/{$pedido->id}")->assertOk()->assertJsonPath('negocio_ubicacion', null)->assertJsonPath('negocio_direccion', null);

    $ver()->assertJsonPath('domiciliario_ubicacion', null);
    $pedido->update(['estado' => 'en_camino']);
    $ver()->assertJsonPath('domiciliario_ubicacion', null);

    UbicacionDomiciliario::guardar($domiciliario, 11.39, -72.24);
    $ver()->assertJsonPath('domiciliario_ubicacion.lat', 11.39);
});

test('el domiciliario ve la casa del vendedor desde que toma el pedido y hasta que termina', function () {
    [, $negocio] = casaNegocio();
    $domiciliario = casaUsuario('domiciliario');
    $domiciliario->forceFill(['en_turno' => true])->save();
    $pedido = casaPedido($negocio, casaUsuario(), 'domicilio', 'listo');
    Sanctum::actingAs($domiciliario);

    $this->getJson('/api/domiciliario/disponibles')->assertOk()
        ->assertJsonPath('pedidos.0.id', $pedido->id)
        ->assertJsonPath('pedidos.0.negocio.desde_casa', true)
        ->assertJsonPath('pedidos.0.negocio.direccion', 'Barrio Los Olivos · ves la dirección al tomarlo')
        ->assertJsonPath('pedidos.0.negocio.lat', null);

    $this->putJson("/api/domiciliario/pedidos/{$pedido->id}/tomar", ['minutos_recogida' => 10])->assertOk();
    $this->getJson('/api/domiciliario/entregas')->assertOk()
        ->assertJsonPath('pedidos.0.negocio.direccion', 'Calle 77 #8-91')
        ->assertJsonPath('pedidos.0.negocio.lat', 11.38);

    // Entregado, todavía tiene que llevarle el efectivo; después, solo el barrio.
    $pedido->refresh()->update(['estado' => 'entregado', 'entregado_at' => now()]);
    $this->getJson('/api/domiciliario/entregas')->assertJsonPath('pedidos.0.negocio.direccion', 'Calle 77 #8-91');
    $pedido->forceFill(['dinero_estado' => 'recibido'])->save();
    $this->getJson('/api/domiciliario/historial')->assertOk()
        ->assertJsonPath('pedidos.0.negocio.direccion', 'Barrio Los Olivos')
        ->assertJsonPath('pedidos.0.negocio.lat', null);
});

test('trabajar desde casa exige marcarla en el mapa y su equipo sí ve la dirección', function () {
    [$dueno, $negocio] = casaNegocio(['desde_casa' => false, 'lat' => null, 'lng' => null]);
    Sanctum::actingAs($dueno);

    $this->putJson("/api/negocios/{$negocio->id}", ['desde_casa' => true])->assertJsonValidationErrors('lat');
    $this->putJson("/api/negocios/{$negocio->id}", ['desde_casa' => true, 'lat' => 11.38, 'lng' => -72.24])->assertOk()
        ->assertJsonPath('negocio.desde_casa', true)
        ->assertJsonPath('negocio.direccion', 'Calle 77 #8-91')
        ->assertJsonPath('negocio.lat', 11.38);
    $this->putJson("/api/negocios/{$negocio->id}", ['lat' => null, 'lng' => null])->assertJsonValidationErrors('lat');
    // Lo demás se edita sin volver a mandar el punto.
    $this->putJson("/api/negocios/{$negocio->id}", ['descripcion' => 'Tortas por encargo'])->assertOk();

    $nuevo = ['nombre' => 'Postres', 'categoria' => 'Restaurante', 'direccion' => 'Calle 10 #5-20', 'barrio' => 'Centro', 'desde_casa' => true];
    $this->postJson('/api/negocios', $nuevo)->assertJsonValidationErrors('lat');
    $this->postJson('/api/negocios', $nuevo + ['lat' => 11.38, 'lng' => -72.24])->assertCreated()->assertJsonPath('negocio.desde_casa', true);
});

test('con cita, el cliente ve la casa desde que se confirma y hasta que termina', function () {
    Carbon::setTestNow('2026-11-09 08:00:00');
    [$dueno, $negocio] = casaNegocio(['horario' => ['lun' => ['abre' => '09:00', 'cierra' => '18:00']]]);
    $servicio = $negocio->servicios()->create(['nombre' => 'Manicure', 'descripcion' => 'Manos', 'duracion_minutos' => 60]);
    $cliente = casaUsuario();
    $ruta = "/api/negocios/{$negocio->id}";
    $hora = ['profesional_id' => $dueno->id, 'fecha' => '2026-11-09'];
    $misCitas = function (?string $direccion) use ($cliente) {
        Sanctum::actingAs($cliente);
        $this->getJson('/api/citas')->assertOk()->assertJsonPath('citas.0.desde_casa', true)
            ->assertJsonPath('citas.0.negocio_direccion', $direccion)
            ->assertJsonPath('citas.0.negocio_ubicacion', $direccion ? ['lat' => 11.38, 'lng' => -72.24] : null);
    };
    $responder = function (int $id, string $estado) use ($dueno, $ruta) {
        Sanctum::actingAs($dueno);

        return $this->putJson("{$ruta}/citas/{$id}", ['estado' => $estado, 'motivo' => 'No puedo'])->assertOk();
    };

    Sanctum::actingAs($cliente);
    $r = $this->postJson("{$ruta}/solicitudes-cita", [...$hora, 'servicio_id' => $servicio->id, 'hora' => '14:00'])->assertCreated();
    expect($r->getContent())->not->toContain('Calle 77');
    $id = $r->json('cita.id');
    $misCitas(null);

    // Solo se le manda al cliente: la agenda del negocio no la repite.
    expect($responder($id, 'confirmada')->getContent())->not->toContain('Calle 77');
    $misCitas('Calle 77 #8-91');
    Notification::assertSentTo($cliente, CitaActualizada::class, fn ($n) => $n->cita->estado === 'confirmada'
        && str_contains($n->toFcm($cliente)->notification->body, 'mira la dirección en Mis citas'));
    Notification::assertNotSentTo($cliente, CitaActualizada::class, fn ($n) => str_contains($n->toFcm($cliente)->notification->body, 'Calle 77'));

    // Otra hora: vuelve a esperar la confirmación.
    expect($this->putJson("/api/citas/{$id}/reprogramar", [...$hora, 'hora' => '15:00'])->assertOk()->getContent())->not->toContain('Calle 77');
    $misCitas(null);
    $responder($id, 'confirmada');
    $misCitas('Calle 77 #8-91');

    // Llegó y nadie la marcó como atendida: al terminar su hora deja de verla.
    Carbon::setTestNow('2026-11-09 15:05:00');
    Sanctum::actingAs($dueno);
    $this->postJson("{$ruta}/citas/{$id}/llegada")->assertOk();
    $misCitas('Calle 77 #8-91');
    Carbon::setTestNow('2026-11-09 16:01:00');
    $misCitas(null);
    Carbon::setTestNow();
});

test('la cita cancelada o en un local no trae la dirección', function (array $datos, string $estado) {
    [$dueno, $negocio] = casaNegocio($datos);
    $cliente = casaUsuario();
    $servicio = $negocio->servicios()->create(['nombre' => 'Manicure', 'descripcion' => 'Manos', 'duracion_minutos' => 60]);
    $negocio->hasMany(Cita::class)->create([
        'servicio_id' => $servicio->id, 'servicio_nombre' => 'Manicure', 'profesional_id' => $dueno->id,
        'cliente_id' => $cliente->id, 'cliente_nombre' => 'Clienta', 'estado' => $estado, 'origen' => 'app',
        'inicio' => now()->addDay(), 'fin' => now()->addDay()->addHour(),
    ]);
    Sanctum::actingAs($cliente);
    $this->getJson('/api/citas')->assertOk()->assertJsonCount(1, 'citas')
        ->assertJsonPath('citas.0.negocio_direccion', null)->assertJsonPath('citas.0.negocio_ubicacion', null);
})->with([
    'cancelada' => [[], 'cancelada'],
    'atendida' => [[], 'completada'],
    'en un local' => [['desde_casa' => false], 'confirmada'],
]);
