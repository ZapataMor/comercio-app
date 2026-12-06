<?php

use App\Models\Conductor;
use App\Models\User;
use App\Models\Viaje;
use App\Support\UbicacionDomiciliario;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;

// Transporte: viajes al estilo «propón tu precio» (pasajero ofrece, conductores aceptan o contraofertan).

beforeEach(function () {
    // Sin servidor de rutas: la distancia se estima con la línea recta.
    Http::fake(['*' => Http::response(['code' => 'Error'], 500)]);
});

function pasajero(): User
{
    return User::factory()->create(['name' => 'Laura', 'apellidos' => 'Gómez', 'telefono' => '3001112233']);
}

function conductor(string $vehiculo = 'moto', array $cambios = []): User
{
    $u = User::factory()->create(['name' => 'Carlos', 'apellidos' => 'Pérez', 'telefono' => '3004445566'] + $cambios);
    $u->conductor()->create(['vehiculo' => $vehiculo, 'marca' => 'AKT 125', 'color' => 'Negra', 'placa' => 'ABC12D', 'en_linea' => true]);

    return $u;
}

/** Centro de Maicao → barrio a ~2 km. */
function puntos(array $cambios = []): array
{
    return $cambios + [
        'origen_lat' => 11.3826, 'origen_lng' => -72.2432,
        'destino_lat' => 11.3650, 'destino_lng' => -72.2350,
    ];
}

function pedirViaje(User $p, array $cambios = []): array
{
    Sanctum::actingAs($p);
    $cot = test()->postJson('/api/viajes/cotizar', puntos())->assertOk()->json();

    return test()->postJson('/api/viajes', puntos() + [
        'vehiculo' => 'moto',
        'origen_texto' => 'Parque principal',
        'destino_texto' => 'Barrio San José',
        'precio' => $cot['precios']['moto'],
    ] + $cambios)->assertCreated()->json('viaje');
}

it('cotiza un viaje con precio sugerido para moto, carro y carga', function () {
    Sanctum::actingAs(pasajero());

    $res = $this->postJson('/api/viajes/cotizar', puntos())->assertOk();

    expect($res->json('distancia_m'))->toBeGreaterThan(2000)
        ->and($res->json('precios.moto'))->toBeGreaterThanOrEqual(3000)
        ->and($res->json('precios.carro'))->toBeGreaterThan($res->json('precios.moto'))
        ->and($res->json('precios.carga'))->toBeGreaterThan($res->json('precios.carro'))
        ->and($res->json('precios.moto') % 500)->toBe(0)
        ->and($res->json('minimos.moto'))->toBeLessThan($res->json('precios.moto'));
});

it('el viaje completo: pedir, ofertar, elegir, llegar, terminar y calificar', function () {
    $p = pasajero();
    $c = conductor();
    $otro = conductor();
    $viaje = pedirViaje($p);
    expect($viaje['estado'])->toBe('buscando')->and($viaje['soy'])->toBe('pasajero');

    // Los conductores la ven y ofrecen: uno acepta el precio, el otro pide más.
    Sanctum::actingAs($c);
    $this->getJson('/api/conductor/solicitudes')->assertOk()->assertJsonCount(1, 'solicitudes')
        ->assertJsonPath('solicitudes.0.pasajero.nombre', 'Laura')
        ->assertJsonPath('solicitudes.0.pasajero.telefono', null);
    $this->putJson("/api/conductor/solicitudes/{$viaje['id']}/oferta", ['precio' => $viaje['precio_ofrecido'], 'minutos' => 4])->assertOk();
    Sanctum::actingAs($otro);
    $this->putJson("/api/conductor/solicitudes/{$viaje['id']}/oferta", ['precio' => $viaje['precio_ofrecido'] - 500, 'minutos' => 2])
        ->assertStatus(422)->assertJsonValidationErrors('precio');
    $this->putJson("/api/conductor/solicitudes/{$viaje['id']}/oferta", ['precio' => $viaje['precio_ofrecido'] + 1000, 'minutos' => 2])->assertOk();

    // El pasajero ve las dos, la más barata primero, sin el celular del conductor.
    Sanctum::actingAs($p);
    $ofertas = $this->getJson('/api/viajes/actual')->assertOk()->json('viaje.ofertas');
    expect($ofertas)->toHaveCount(2)
        ->and($ofertas[0]['precio'])->toBe($viaje['precio_ofrecido'])
        ->and($ofertas[0]['conductor']['placa'])->toBe('ABC12D')
        ->and($ofertas[0]['conductor']['telefono'])->toBeNull();

    $this->postJson("/api/viajes/{$viaje['id']}/ofertas/{$ofertas[0]['id']}/aceptar")->assertOk()
        ->assertJsonPath('viaje.estado', 'aceptado')
        ->assertJsonPath('viaje.precio_final', $viaje['precio_ofrecido'])
        ->assertJsonPath('viaje.conductor.telefono', '3004445566');

    // El otro ya no la ve; el elegido la tiene como su viaje.
    Sanctum::actingAs($otro);
    $this->getJson('/api/conductor/solicitudes')->assertOk()->assertJsonCount(0, 'solicitudes');
    Sanctum::actingAs($c);
    $this->getJson('/api/conductor')->assertOk()->assertJsonPath('viaje_actual.id', $viaje['id'])
        ->assertJsonPath('viaje_actual.pasajero.telefono', '3001112233');
    $this->putJson("/api/conductor/viajes/{$viaje['id']}/terminar")->assertStatus(409);
    $this->putJson("/api/conductor/viajes/{$viaje['id']}/llegue")->assertOk()->assertJsonPath('viaje.estado', 'en_sitio');
    $this->putJson("/api/conductor/viajes/{$viaje['id']}/iniciar")->assertOk()->assertJsonPath('viaje.estado', 'en_curso');

    // Ya en camino el pasajero no puede cancelar.
    Sanctum::actingAs($p);
    $this->putJson("/api/viajes/{$viaje['id']}/cancelar")->assertStatus(409);

    Sanctum::actingAs($c);
    $this->putJson("/api/conductor/viajes/{$viaje['id']}/terminar")->assertOk()->assertJsonPath('viaje.estado', 'terminado');
    $this->putJson("/api/viajes/{$viaje['id']}/calificar", ['estrellas' => 5])->assertOk();

    Sanctum::actingAs($p);
    // Sigue a la vista hasta calificar.
    $this->getJson('/api/viajes/actual')->assertJsonPath('viaje.estado', 'terminado');
    $this->putJson("/api/viajes/{$viaje['id']}/calificar", ['estrellas' => 4])->assertOk()->assertJsonPath('viaje.mis_estrellas', 4);
    $this->getJson('/api/viajes/actual')->assertJsonPath('viaje', null);
    $this->getJson('/api/viajes/historial')->assertJsonCount(1, 'viajes');

    Sanctum::actingAs($c);
    $this->getJson('/api/conductor')->assertJsonPath('conductor.estrellas', 4)
        ->assertJsonPath('conductor.viajes', 1)
        ->assertJsonPath('conductor.hoy.ganado', $viaje['precio_ofrecido']);
});

it('no deja ofrecer muy poco ni pedir dos viajes a la vez', function () {
    $p = pasajero();
    Sanctum::actingAs($p);
    $this->postJson('/api/viajes', puntos() + ['vehiculo' => 'moto', 'destino_texto' => 'San José', 'precio' => 1000])
        ->assertStatus(422)->assertJsonValidationErrors('precio');

    pedirViaje($p);
    $this->postJson('/api/viajes', puntos() + ['vehiculo' => 'moto', 'destino_texto' => 'San José', 'precio' => 9000])
        ->assertStatus(409);
});

it('subir la tarifa renueva la búsqueda y retira las ofertas más bajas', function () {
    $p = pasajero();
    $c = conductor();
    $viaje = pedirViaje($p);
    Sanctum::actingAs($c);
    $this->putJson("/api/conductor/solicitudes/{$viaje['id']}/oferta", ['precio' => $viaje['precio_ofrecido'], 'minutos' => 5])->assertOk();

    Sanctum::actingAs($p);
    $this->putJson("/api/viajes/{$viaje['id']}/precio", ['precio' => $viaje['precio_ofrecido'] - 500])->assertStatus(422);
    $this->putJson("/api/viajes/{$viaje['id']}/precio", ['precio' => $viaje['precio_ofrecido'] + 1000])->assertOk()
        ->assertJsonPath('viaje.precio_ofrecido', $viaje['precio_ofrecido'] + 1000)
        ->assertJsonCount(0, 'viaje.ofertas');
});

it('si el conductor cancela, el viaje vuelve a buscar con la misma oferta', function () {
    $p = pasajero();
    $c = conductor();
    $viaje = pedirViaje($p);
    Sanctum::actingAs($c);
    $oferta = $this->putJson("/api/conductor/solicitudes/{$viaje['id']}/oferta", ['precio' => $viaje['precio_ofrecido'], 'minutos' => 5])->json('viaje.mi_oferta.id');
    Sanctum::actingAs($p);
    $this->postJson("/api/viajes/{$viaje['id']}/ofertas/{$oferta}/aceptar")->assertOk();

    Sanctum::actingAs($c);
    $this->putJson("/api/viajes/{$viaje['id']}/cancelar")->assertOk()->assertJsonPath('viaje.estado', 'buscando');
    // No le vuelve a ofrecer al mismo pasajero.
    $this->getJson('/api/conductor/solicitudes')->assertJsonCount(0, 'solicitudes');

    Sanctum::actingAs($p);
    $this->getJson('/api/viajes/actual')->assertJsonPath('viaje.estado', 'buscando')
        ->assertJsonPath('viaje.conductor', null)
        ->assertJsonPath('viaje.precio_ofrecido', $viaje['precio_ofrecido']);
});

it('una solicitud que nadie toma se cierra sola', function () {
    $p = pasajero();
    $viaje = pedirViaje($p);
    $this->travel(11)->minutes();

    Sanctum::actingAs(conductor());
    $this->getJson('/api/conductor/solicitudes')->assertJsonCount(0, 'solicitudes');
    Sanctum::actingAs($p);
    $this->getJson("/api/viajes/{$viaje['id']}")->assertJsonPath('viaje.estado', 'cancelado')
        ->assertJsonPath('viaje.cancelado_por', 'sistema');
    // Ya puede pedir otro.
    pedirViaje($p);
});

it('el conductor solo ve solicitudes de su vehículo y cerca de donde está', function () {
    $p = pasajero();
    pedirViaje($p);

    $carro = conductor('carro');
    Sanctum::actingAs($carro);
    $this->getJson('/api/conductor/solicitudes')->assertJsonCount(0, 'solicitudes');

    $lejos = conductor();
    UbicacionDomiciliario::guardar($lejos, 11.5444, -72.9072); // Riohacha
    Sanctum::actingAs($lejos);
    $this->getJson('/api/conductor/solicitudes')->assertJsonCount(0, 'solicitudes');

    $cerca = conductor();
    UbicacionDomiciliario::guardar($cerca, 11.3800, -72.2400);
    Sanctum::actingAs($cerca);
    $res = $this->getJson('/api/conductor/solicitudes')->assertJsonCount(1, 'solicitudes');
    expect($res->json('solicitudes.0.km_hasta_recogida'))->toBeLessThan(1);

    // Fuera de línea no ve nada.
    $this->putJson('/api/conductor/en-linea', ['en_linea' => false])->assertOk();
    $this->getJson('/api/conductor/solicitudes')->assertJsonCount(0, 'solicitudes');
});

it('registrarse como conductor valida la placa y queda en línea', function () {
    $u = User::factory()->create(['telefono' => '3009998877']);
    Sanctum::actingAs($u);

    $this->getJson('/api/conductor')->assertOk()->assertJsonPath('conductor', null);
    $this->putJson('/api/conductor', ['vehiculo' => 'moto', 'marca' => 'Yamaha', 'color' => 'Azul', 'placa' => '12'])
        ->assertStatus(422)->assertJsonValidationErrors('placa');
    $this->putJson('/api/conductor', ['vehiculo' => 'moto', 'marca' => 'Yamaha FZ', 'color' => 'Azul', 'placa' => 'xyz 98e'])
        ->assertCreated()
        ->assertJsonPath('conductor.placa', 'XYZ98E')
        ->assertJsonPath('conductor.en_linea', true)
        ->assertJsonPath('compartir_ubicacion', true);

    // La ubicación se guarda mientras está en línea.
    $this->putJson('/api/ubicacion', ['lat' => 11.38, 'lng' => -72.24])->assertJsonPath('compartir', true);
    $this->putJson('/api/conductor/en-linea', ['en_linea' => false])->assertOk();
    $this->putJson('/api/ubicacion', ['lat' => 11.38, 'lng' => -72.24])->assertJsonPath('compartir', false);

    $this->deleteJson('/api/conductor')->assertOk()->assertJsonPath('conductor', null);
    expect(Conductor::count())->toBe(0);
});

it('nadie más ve ni toca un viaje ajeno', function () {
    $viaje = pedirViaje(pasajero());

    Sanctum::actingAs(pasajero());
    $this->getJson("/api/viajes/{$viaje['id']}")->assertNotFound();
    $this->putJson("/api/viajes/{$viaje['id']}/cancelar")->assertNotFound();
    $this->putJson("/api/viajes/{$viaje['id']}/precio", ['precio' => 50000])->assertNotFound();
    expect(Viaje::find($viaje['id'])->estado)->toBe('buscando');
});
