<?php

use App\Models\Barrio;
use App\Models\Conductor;
use App\Models\Negocio;
use App\Models\Salida;
use App\Models\User;
use App\Models\Viaje;
use App\Models\ViajeEmergencia;
use App\Notifications\AvisoConductor;
use App\Notifications\AvisoViaje;
use App\Support\AjustesTransporte;
use App\Support\TarifaViaje;
use App\Support\UbicacionDomiciliario;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

// Transporte: viajes al estilo «propón tu precio» (pasajero ofrece, conductores aceptan o contraofertan).

beforeEach(function () {
    Role::findOrCreate('administrador', 'web');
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
    $u->conductor()->create(['vehiculo' => $vehiculo, 'marca' => 'AKT 125', 'color' => 'Negra', 'placa' => 'ABC12D', 'en_linea' => true])
        ->forceFill(['foto_persona' => 'conductores/cara.jpg', 'foto_vehiculo' => 'conductores/moto.jpg', 'aprobado_at' => now()] + documentosAlDia())->save();
    // Cerca del centro: sin ubicación no le llegan solicitudes.
    UbicacionDomiciliario::guardar($u, 11.3820, -72.2430);

    return $u;
}

/** Licencia, SOAT y técnico-mecánica vigentes (en la base, sin subirlos). */
function documentosAlDia(): array
{
    return [
        'foto_licencia' => 'conductores/licencia.jpg', 'licencia_vence' => today()->addYears(5),
        'foto_soat' => 'conductores/soat.jpg', 'soat_vence' => today()->addMonths(10),
        'foto_tecnomecanica' => 'conductores/tecno.jpg', 'tecnomecanica_vence' => today()->addMonths(10),
    ];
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

it('cotiza un viaje con precio sugerido para cada vehículo', function () {
    Sanctum::actingAs(pasajero());

    $res = $this->postJson('/api/viajes/cotizar', puntos())->assertOk();

    expect($res->json('distancia_m'))->toBeGreaterThan(2000)
        ->and($res->json('precios.moto'))->toBeGreaterThanOrEqual(3000)
        ->and($res->json('precios.carro'))->toBeGreaterThan($res->json('precios.moto'))
        ->and($res->json('precios.carga'))->toBeGreaterThan($res->json('precios.carro'))
        ->and($res->json('precios.motocarro'))->toBeGreaterThan($res->json('precios.moto'))
        ->and($res->json('precios.taxi'))->toBeGreaterThan($res->json('precios.motocarro'))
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

function datosConductor(array $cambios = []): array
{
    return $cambios + [
        'vehiculo' => 'moto', 'marca' => 'Yamaha FZ', 'color' => 'Azul', 'placa' => 'xyz 98e',
        'foto_persona' => UploadedFile::fake()->image('cara.jpg', 400, 400),
        'foto_vehiculo' => UploadedFile::fake()->image('moto.jpg', 600, 400),
        'foto_licencia' => UploadedFile::fake()->image('licencia.jpg', 600, 400),
        'licencia_vence' => today()->addYears(4)->toDateString(),
        'foto_soat' => UploadedFile::fake()->image('soat.jpg', 600, 400),
        'soat_vence' => today()->addMonths(8)->toDateString(),
        'foto_tecnomecanica' => UploadedFile::fake()->image('tecno.jpg', 600, 400),
        'tecnomecanica_vence' => today()->addMonths(6)->toDateString(),
    ];
}

/** Lo mismo, sin volver a subir ninguna foto. */
function sinFotosConductor(array $cambios = []): array
{
    return array_filter(datosConductor($cambios), fn ($v) => ! $v instanceof UploadedFile);
}

function admin(): User
{
    return User::factory()->create()->assignRole(Role::findOrCreate('administrador', 'web'));
}

it('el conductor se registra con sus fotos, el administrador lo aprueba y ya puede trabajar', function () {
    Storage::fake('local');
    $u = User::factory()->create(['apellidos' => 'Ruiz', 'telefono' => '3009998877']);
    Sanctum::actingAs($u);

    $this->getJson('/api/conductor')->assertOk()->assertJsonPath('conductor', null);
    $this->putJson('/api/conductor', ['vehiculo' => 'moto', 'marca' => 'Yamaha', 'color' => 'Azul', 'placa' => '12'])
        ->assertStatus(422)->assertJsonValidationErrors(['placa', 'foto_persona', 'foto_vehiculo', 'foto_licencia', 'licencia_vence', 'foto_soat', 'foto_tecnomecanica']);
    $this->putJson('/api/conductor', datosConductor())
        ->assertCreated()
        ->assertJsonPath('conductor.placa', 'XYZ98E')
        ->assertJsonPath('conductor.revision', 'pendiente')
        ->assertJsonPath('conductor.en_linea', false);
    $this->putJson('/api/conductor/en-linea', ['en_linea' => true])->assertStatus(409);
    $id = Conductor::sole()->id;
    $this->putJson("/api/admin/conductores/{$id}/aprobar")->assertForbidden();

    $admin = admin();
    Sanctum::actingAs($admin);
    $this->getJson('/api/admin/stats')->assertJsonPath('conductores_por_aprobar', 1);
    $this->getJson('/api/admin/conductores')->assertOk()->assertJsonCount(1, 'conductores')->assertJsonPath('conductores.0.placa', 'XYZ98E');
    $this->putJson("/api/admin/conductores/{$id}/rechazar", ['motivo' => 'No se ve la placa'])->assertOk();

    // Corrige (solo la foto del vehículo) y vuelve a la lista.
    Sanctum::actingAs($u);
    $this->getJson('/api/conductor')->assertJsonPath('conductor.revision', 'rechazado')->assertJsonPath('conductor.motivo', 'No se ve la placa');
    $this->putJson('/api/conductor', sinFotosConductor() + ['foto_vehiculo' => UploadedFile::fake()->image('moto2.jpg', 600, 400)])->assertOk()->assertJsonPath('conductor.revision', 'pendiente');
    expect(Storage::disk('local')->files('conductores'))->toHaveCount(5);

    Sanctum::actingAs($admin);
    $this->putJson("/api/admin/conductores/{$id}/aprobar")->assertOk();
    $this->putJson("/api/admin/conductores/{$id}/aprobar")->assertStatus(409);

    Sanctum::actingAs($u);
    $this->putJson('/api/conductor/en-linea', ['en_linea' => true])->assertOk()->assertJsonPath('compartir_ubicacion', true);
    $this->putJson('/api/ubicacion', ['lat' => 11.38, 'lng' => -72.24])->assertJsonPath('compartir', true);

    // Guardar sin cambios no lo saca de línea; cambiar la placa sí, hasta otra revisión.
    $sinFotos = sinFotosConductor();
    $this->putJson('/api/conductor', $sinFotos)->assertOk()->assertJsonPath('conductor.en_linea', true)->assertJsonPath('conductor.revision', 'aprobado');
    $this->putJson('/api/conductor', ['placa' => 'AAA11B'] + $sinFotos)->assertOk()
        ->assertJsonPath('conductor.en_linea', false)->assertJsonPath('conductor.revision', 'pendiente');
    $this->putJson('/api/ubicacion', ['lat' => 11.38, 'lng' => -72.24])->assertJsonPath('compartir', false);

    $this->deleteJson('/api/conductor')->assertOk()->assertJsonPath('conductor', null);
    expect(Conductor::count())->toBe(0)->and(Storage::disk('local')->files('conductores'))->toBe([]);
});

it('acepta la placa de motocarro solo para motocarros', function () {
    Storage::fake('local');
    Sanctum::actingAs(User::factory()->create(['apellidos' => 'Ruiz', 'telefono' => '3009998877']));
    $this->putJson('/api/conductor', datosConductor(['placa' => '123ABC']))->assertStatus(422)->assertJsonValidationErrors('placa');
    $this->putJson('/api/conductor', datosConductor(['placa' => '123ABC', 'vehiculo' => 'motocarro']))->assertCreated();
});

it('las fotos del conductor solo se ven con el enlace firmado', function () {
    Storage::fake('local');
    $u = User::factory()->create(['apellidos' => 'Ruiz', 'telefono' => '3009998877']);
    Sanctum::actingAs($u);
    $url = $this->putJson('/api/conductor', datosConductor())->assertCreated()->json('conductor.foto_persona');

    expect($url)->toStartWith('/api/conductores/');
    $this->get($url)->assertOk();
    $this->get(strtok($url, '?'))->assertForbidden();
    $this->get(str_replace('/persona?', '/vehiculo?', $url))->assertForbidden();
    $this->travel(3)->days();
    $this->get($url)->assertForbidden();
});

it('quitarle la aprobación a un conductor lo saca de línea y tumba sus ofertas', function () {
    $p = pasajero();
    $c = conductor();
    $viaje = pedirViaje($p);
    Sanctum::actingAs($c);
    $this->putJson("/api/conductor/solicitudes/{$viaje['id']}/oferta", ['precio' => $viaje['precio_ofrecido'], 'minutos' => 5])->assertOk();

    $this->actingAs(admin(), 'web')->get('/admin/conductores?estado=aprobados')->assertOk()->assertSee('ABC12D');
    $this->post('/admin/acciones/rechazar-conductor/'.$c->conductor->id, ['motivo' => 'Quejas de pasajeros'])->assertSessionHas('ok');

    Sanctum::actingAs($p);
    $this->getJson('/api/viajes/actual')->assertJsonCount(0, 'viaje.ofertas');
    Sanctum::actingAs($c->fresh());
    $this->getJson('/api/conductor/solicitudes')->assertJsonCount(0, 'solicitudes')->assertJsonPath('conductor.en_linea', false);
    $this->putJson("/api/conductor/solicitudes/{$viaje['id']}/oferta", ['precio' => $viaje['precio_ofrecido'], 'minutos' => 5])->assertStatus(409);
});

it('saca de línea al conductor que olvidó desconectarse, pero no al que lleva a alguien', function () {
    $olvidado = conductor();
    $activo = conductor();
    $llevando = conductor();
    Viaje::create(puntos() + ['pasajero_id' => pasajero()->id, 'conductor_id' => $llevando->id, 'vehiculo' => 'moto', 'estado' => 'en_curso',
        'destino_texto' => 'San José', 'distancia_m' => 2000, 'duracion_s' => 300, 'precio_sugerido' => 4000, 'precio_ofrecido' => 4000]);
    $this->travel(31)->minutes();
    UbicacionDomiciliario::guardar($activo, 11.38, -72.24);

    $this->artisan('conductores:desconectar-olvidados')->assertSuccessful();

    expect($olvidado->conductor()->first()->en_linea)->toBeFalse()
        ->and($olvidado->fresh()->ubicacion_at)->toBeNull()
        ->and($activo->conductor()->first()->en_linea)->toBeTrue()
        ->and($llevando->conductor()->first()->en_linea)->toBeTrue();
});

it('avisa solo a los conductores cercanos, con ubicación, y una vez por minuto al subir la oferta', function () {
    config(['firebase.projects.'.config('firebase.default', 'app').'.credentials' => 'testing']);
    Notification::fake();
    $cerca = conductor();
    $lejos = conductor();
    UbicacionDomiciliario::guardar($lejos, 11.5444, -72.9072);
    $sinGps = conductor();
    UbicacionDomiciliario::borrar($sinGps);
    $viaje = pedirViaje(pasajero());
    Notification::assertSentToTimes($cerca, AvisoViaje::class, 1);

    $this->putJson("/api/viajes/{$viaje['id']}/precio", ['precio' => $viaje['precio_ofrecido'] + 500])->assertOk();
    $this->putJson("/api/viajes/{$viaje['id']}/precio", ['precio' => $viaje['precio_ofrecido'] + 1000])->assertOk();
    Notification::assertSentToTimes($cerca, AvisoViaje::class, 2);
    Notification::assertNotSentTo([$lejos, $sinGps], AvisoViaje::class);

    Sanctum::actingAs($sinGps);
    $this->getJson('/api/conductor/solicitudes')->assertJsonCount(0, 'solicitudes')->assertJsonPath('sin_ubicacion', true);
});

it('nadie más ve ni toca un viaje ajeno', function () {
    $viaje = pedirViaje(pasajero());

    Sanctum::actingAs(pasajero());
    $this->getJson("/api/viajes/{$viaje['id']}")->assertNotFound();
    $this->putJson("/api/viajes/{$viaje['id']}/cancelar")->assertNotFound();
    $this->putJson("/api/viajes/{$viaje['id']}/precio", ['precio' => 50000])->assertNotFound();
    expect(Viaje::find($viaje['id'])->estado)->toBe('buscando');
});

it('en un viaje automático el primer conductor que acepta el precio se queda con él', function () {
    Notification::fake();
    $p = pasajero();
    $c = conductor();
    $otro = conductor();
    $viaje = pedirViaje($p, ['automatico' => true]);
    expect($viaje['automatico'])->toBeTrue();

    // Proponer más no lo asigna: eso lo decide el pasajero.
    Sanctum::actingAs($otro);
    $this->putJson("/api/conductor/solicitudes/{$viaje['id']}/oferta", ['precio' => $viaje['precio_ofrecido'] + 1000, 'minutos' => 3])
        ->assertOk()->assertJsonPath('viaje.estado', 'buscando');

    Sanctum::actingAs($c);
    $this->putJson("/api/conductor/solicitudes/{$viaje['id']}/oferta", ['precio' => $viaje['precio_ofrecido'], 'minutos' => 5])
        ->assertOk()->assertJsonPath('viaje.estado', 'aceptado')->assertJsonPath('viaje.pasajero.telefono', '3001112233');
    expect(Viaje::find($viaje['id']))->conductor_id->toBe($c->id)->precio_final->toBe($viaje['precio_ofrecido']);
    Notification::assertSentTo($p, AvisoViaje::class);

    // El otro llega tarde, y quien ya va ocupado no puede tomar un segundo viaje.
    Sanctum::actingAs($otro);
    $this->putJson("/api/conductor/solicitudes/{$viaje['id']}/oferta", ['precio' => $viaje['precio_ofrecido'], 'minutos' => 3])->assertConflict();
    $segundo = pedirViaje(pasajero(), ['automatico' => true]);
    Sanctum::actingAs($c);
    $this->putJson("/api/conductor/solicitudes/{$segundo['id']}/oferta", ['precio' => $segundo['precio_ofrecido'], 'minutos' => 3])->assertConflict();
});

it('sin automático (versiones viejas de la app) el pasajero sigue eligiendo', function () {
    $viaje = pedirViaje(pasajero());
    Sanctum::actingAs(conductor());
    $this->putJson("/api/conductor/solicitudes/{$viaje['id']}/oferta", ['precio' => $viaje['precio_ofrecido'], 'minutos' => 5])
        ->assertOk()->assertJsonPath('viaje.estado', 'buscando')->assertJsonPath('viaje.automatico', false);
});

it('ofrece destinos de un toque: mi casa, los últimos y los sitios conocidos', function () {
    $this->getJson('/api/viajes/destinos')->assertOk()
        ->assertJsonPath('casa', null)->assertJsonPath('recientes', [])->assertJsonPath('lugares.0.nombre', 'Hospital');

    $p = pasajero();
    $p->clienteDirecciones()->create(['direccion' => 'Calle 1', 'barrio' => 'Centro', 'es_principal' => true, 'lat' => 11.39, 'lng' => -72.25]);
    $base = ['vehiculo' => 'moto', 'origen_lat' => 11.38, 'origen_lng' => -72.24, 'distancia_m' => 1, 'duracion_s' => 1, 'precio_sugerido' => 1, 'precio_ofrecido' => 1, 'estado' => 'terminado'];
    $terminal = config('viajes.lugares.1');
    foreach ([['Donde Rosa', 11.365, -72.235], ['Punto en el mapa', 11.36, -72.22], ['La terminal', $terminal['lat'], $terminal['lng']], ['Donde mi hermana Rosa', 11.3651, -72.2351]] as [$texto, $lat, $lng]) {
        Viaje::create($base + ['pasajero_id' => $p->id, 'destino_texto' => $texto, 'destino_lat' => $lat, 'destino_lng' => $lng]);
    }
    Sanctum::actingAs($p);
    $this->getJson('/api/viajes/destinos')->assertOk()
        ->assertJsonPath('casa.detalle', 'Centro')
        ->assertJsonCount(1, 'recientes')->assertJsonPath('recientes.0.nombre', 'Donde mi hermana Rosa');
});

it('busca un destino por nombre entre sitios, barrios y negocios públicos', function () {
    Barrio::create(['nombre' => 'El Carmen', 'aprobado' => true]);
    Barrio::create(['nombre' => 'Sin Punto Carmen', 'aprobado' => true]);
    $datos = ['user_id' => pasajero()->id, 'categoria' => 'Panadería', 'direccion' => 'Calle 12', 'barrio' => 'El Carmen', 'activo' => true, 'lat' => 11.377, 'lng' => -72.248];
    Negocio::forceCreate($datos + ['nombre' => 'Panadería La Espiga'] + ['aprobado_at' => now()]);
    Negocio::forceCreate($datos + ['nombre' => 'Panadería Escondida'] + ['aprobado_at' => null]);

    $nombres = fn (string $q) => collect($this->getJson('/api/viajes/destinos?buscar='.urlencode($q))->assertOk()->json('resultados'))->pluck('nombre');
    expect($nombres('el hospital')->all())->toContain('Hospital')
        ->and($nombres('barrio el carmen')->all())->toContain('El Carmen')->not->toContain('Sin Punto Carmen')
        ->and($nombres('panaderia')->all()[0])->toBe('Panadería La Espiga')
        ->and($nombres('panaderia')->all())->not->toContain('Panadería Escondida')
        ->and($nombres('%')->all())->toBe([]);
});

// ---------- Panel del administrador: Tarifas de transporte ----------

function adminTransporte(): User
{
    Role::findOrCreate('administrador', 'web');

    return User::factory()->create()->assignRole('administrador');
}

function formTarifas(array $moto = [], array $noche = []): array
{
    $tarifas = AjustesTransporte::tarifas();
    $tarifas['moto'] = $moto + $tarifas['moto'];

    return ['municipios' => 1, 'tarifas' => $tarifas, 'noche' => $noche + ['activo' => 0, 'pct' => 20, 'desde' => '21:00', 'hasta' => '05:00']];
}

it('el administrador cambia las tarifas y valen para los viajes nuevos, no para los ya pedidos', function () {
    $p = pasajero();
    $viejo = pedirViaje($p);
    $this->actingAs($p, 'web')->get('/admin/transporte')->assertForbidden();

    $this->actingAs(adminTransporte(), 'web')->get('/admin/transporte')->assertOk()->assertSee('Motocarro')->assertSee('Hospital San José');
    $this->put('/admin/transporte/tarifas', formTarifas(['minima' => 3200]))->assertSessionHasErrors('tarifas.moto.minima');
    $this->put('/admin/transporte/tarifas', formTarifas(['base' => -1]))->assertSessionHasErrors('tarifas.moto.base');
    $this->flushSession();
    $this->actingAs(adminTransporte(), 'web')->put('/admin/transporte/tarifas', formTarifas(['base' => 50000, 'minima' => 60000]))->assertSessionHas('ok');

    expect(TarifaViaje::sugerido('moto', 1000, 60))->toBe(60000)
        ->and(TarifaViaje::ofertaMinima('moto', 60000))->toBe(60000)
        ->and(TarifaViaje::sugerido('taxi', 1000, 60))->toBe(7000)
        ->and(Viaje::find($viejo['id'])->precio_sugerido)->toBe($viejo['precio_sugerido']);
    // Queda en el registro de acciones, en palabras, y la página lo muestra.
    $this->get('/admin/auditoria')->assertOk()->assertSee('mínima $60.000');
});

it('el recargo nocturno solo suma entre sus horas, también pasando la medianoche', function () {
    AjustesTransporte::guardarTarifas(AjustesTransporte::tarifas(), ['activo' => true, 'pct' => 20, 'desde' => '21:00', 'hasta' => '05:00']);
    $alas = fn (string $hora) => AjustesTransporte::recargo(now()->setTimeFromTimeString($hora));
    expect([$alas('20:59'), $alas('21:00'), $alas('00:30'), $alas('04:59'), $alas('05:00')])->toBe([0, 20, 20, 20, 0]);

    $this->travelTo(now()->setTime(23, 0));
    expect(TarifaViaje::sugerido('taxi', 1000, 60))->toBe(8500); // 7.000 + 20 % = 8.400, de 500 en 500
    Sanctum::actingAs(pasajero());
    $this->postJson('/api/viajes/cotizar', puntos())->assertOk()->assertJsonPath('recargo_noche_pct', 20);
    $this->travelTo(now()->setTime(12, 0));
    expect(TarifaViaje::sugerido('taxi', 1000, 60))->toBe(7000);

    AjustesTransporte::guardarTarifas(AjustesTransporte::tarifas(), ['activo' => true, 'pct' => 20, 'desde' => '01:00', 'hasta' => '05:00']);
    expect([$alas('23:00'), $alas('02:00')])->toBe([0, 20]);
});

it('el administrador cambia los sitios de un toque y la app los recibe', function () {
    $sitio = ['nombre' => 'Estadio', 'detalle' => 'Estadio San José', 'icono' => 'bandera', 'lat' => '11.38748', 'lng' => '-72.23795'];
    $this->actingAs(adminTransporte(), 'web');
    $this->put('/admin/transporte/lugares', ['lugares' => []])->assertSessionHasErrors('lugares');
    $this->put('/admin/transporte/lugares', ['lugares' => [['lat' => '4.6'] + $sitio]])->assertSessionHasErrors('lugares.0.lat');
    $this->put('/admin/transporte/lugares', ['lugares' => [$sitio, ['nombre' => 'estadio'] + $sitio]])->assertSessionHasErrors('lugares.0.nombre');
    $this->flushSession();
    $this->actingAs(adminTransporte(), 'web')->put('/admin/transporte/lugares', ['lugares' => [$sitio]])->assertSessionHas('ok');

    $this->getJson('/api/viajes/destinos')->assertOk()->assertJsonCount(1, 'lugares')
        ->assertJsonPath('lugares.0.nombre', 'Estadio')->assertJsonPath('lugares.0.lat', 11.38748);
});

it('un viaje para otra persona: el conductor la recoge y la llama a ella, y ve quién lo pidió', function () {
    Notification::fake();
    $p = pasajero();
    Sanctum::actingAs($p);
    $this->postJson('/api/viajes', puntos(['vehiculo' => 'moto', 'destino_texto' => 'Terminal', 'precio' => 10000, 'para_nombre' => 'Rosa Pérez', 'para_telefono' => '123']))
        ->assertJsonValidationErrors('para_telefono');
    $this->postJson('/api/viajes', puntos(['vehiculo' => 'moto', 'destino_texto' => 'Terminal', 'precio' => 10000, 'para_nombre' => 'Rosa Pérez']))
        ->assertJsonValidationErrors('para_telefono');
    $viaje = pedirViaje($p, ['automatico' => true, 'para_nombre' => 'Rosa Pérez', 'para_telefono' => '3009998877']);
    expect($viaje['para'])->toBe(['nombre' => 'Rosa Pérez', 'telefono' => '3009998877']);

    // Antes de aceptar: solo el primer nombre, sin celulares.
    $c = conductor();
    Sanctum::actingAs($c);
    $this->getJson('/api/conductor/solicitudes')->assertOk()
        ->assertJsonPath('solicitudes.0.pasajero.nombre', 'Rosa')->assertJsonPath('solicitudes.0.pasajero.telefono', null)
        ->assertJsonPath('solicitudes.0.pasajero.pidio.telefono', null)->assertJsonPath('solicitudes.0.para', null);
    $this->putJson("/api/conductor/solicitudes/{$viaje['id']}/oferta", ['precio' => $viaje['precio_ofrecido'], 'minutos' => 5])->assertOk()
        ->assertJsonPath('viaje.pasajero.nombre', 'Rosa Pérez')->assertJsonPath('viaje.pasajero.telefono', '3009998877')
        ->assertJsonPath('viaje.pasajero.pidio.telefono', '3001112233');
    Notification::assertSentTo($p, AvisoViaje::class, fn ($n) => str_contains($n->titulo, 'va por Rosa'));
});

it('emergencia: avisa una sola vez al administrador, que la atiende en el panel', function () {
    Notification::fake();
    $admin = adminTransporte();
    $p = pasajero();
    $c = conductor();
    $viaje = pedirViaje($p, ['automatico' => true]);
    $this->postJson("/api/viajes/{$viaje['id']}/emergencia")->assertConflict();
    Sanctum::actingAs($c);
    $this->putJson("/api/conductor/solicitudes/{$viaje['id']}/oferta", ['precio' => $viaje['precio_ofrecido'], 'minutos' => 5])->assertOk();

    Sanctum::actingAs(pasajero());
    $this->postJson("/api/viajes/{$viaje['id']}/emergencia")->assertNotFound();
    Sanctum::actingAs($p);
    $this->getJson("/api/viajes/{$viaje['id']}")->assertJsonPath('viaje.policia.telefono', '3203039689');
    $this->postJson("/api/viajes/{$viaje['id']}/emergencia")->assertOk();
    $this->postJson("/api/viajes/{$viaje['id']}/emergencia")->assertOk();
    Notification::assertSentToTimes($admin, AvisoConductor::class, 1);
    $e = ViajeEmergencia::sole();
    expect($e->conductor_id)->toBe($c->id)->and($e->lat)->not->toBeNull();

    $this->actingAs($admin, 'web')->get('/admin')->assertOk()->assertSee('1 emergencia');
    $this->get('/admin/emergencias')->assertOk()->assertSee('3001112233')->assertSee($c->conductor->placa);
    $this->post("/admin/acciones/atender-emergencia/{$e->id}", ['motivo' => 'La llamé: está bien'])->assertSessionHas('ok');
    expect($e->fresh()->atendida_at)->not->toBeNull();
    $this->get('/admin/emergencias')->assertSee('La llamé: está bien')->assertDontSee('Ya la atendí');

    // Terminar el viaje no quita la ayuda enseguida.
    Sanctum::actingAs($p);
    Viaje::whereKey($viaje['id'])->update(['estado' => 'terminado', 'terminado_at' => now()->subMinutes(10)]);
    $this->postJson("/api/viajes/{$viaje['id']}/emergencia")->assertOk();
    expect(ViajeEmergencia::count())->toBe(2);
    Viaje::whereKey($viaje['id'])->update(['terminado_at' => now()->subHours(2)]);
    $this->postJson("/api/viajes/{$viaje['id']}/emergencia")->assertConflict();
});

it('a otro municipio se va en taxi, carro o camión, y el administrador lo puede apagar', function () {
    Http::fake(['*' => Http::response([], 500)]);
    $riohacha = config('viajes.municipios.0');
    $lejos = puntos(['destino_lat' => $riohacha['lat'], 'destino_lng' => $riohacha['lng']]);
    $this->getJson('/api/viajes/destinos')->assertJsonPath('municipios.0.nombre', 'Riohacha')->assertJsonPath('municipios.0.municipio', true);
    expect($this->getJson('/api/viajes/destinos?buscar=riohacha')->json('resultados.0.nombre'))->toBe('Riohacha');

    Sanctum::actingAs(pasajero());
    $cot = $this->postJson('/api/viajes/cotizar', $lejos)->assertOk()->assertJsonPath('no_disponibles', ['moto', 'motocarro'])->json();
    // Sin servidor de rutas se estima por carretera (son unos 79 km), no por calles.
    expect($cot['distancia_m'])->toBeGreaterThan(75000)->toBeLessThan(95000);
    $this->postJson('/api/viajes', $lejos + ['vehiculo' => 'moto', 'destino_texto' => 'Riohacha', 'precio' => $cot['precios']['moto']])->assertJsonValidationErrors('vehiculo');
    $this->postJson('/api/viajes', $lejos + ['vehiculo' => 'taxi', 'destino_texto' => 'Riohacha', 'precio' => $cot['precios']['taxi']])->assertCreated();
    $this->postJson('/api/viajes/cotizar', puntos())->assertOk()->assertJsonPath('no_disponibles', []);

    AjustesTransporte::guardarMunicipios(false);
    $this->postJson('/api/viajes/cotizar', $lejos)->assertJsonValidationErrors('destino_lat');
    $this->postJson('/api/viajes/cotizar', puntos())->assertOk();
    $this->getJson('/api/viajes/destinos')->assertJsonPath('municipios', []);
});

it('sin licencia, SOAT o técnico-mecánica al día no se registra, y con el vehículo nuevo no pide la técnico-mecánica', function () {
    Storage::fake('local');
    Sanctum::actingAs(User::factory()->create(['apellidos' => 'Ruiz', 'telefono' => '3009998877']));
    $this->putJson('/api/conductor', datosConductor(['soat_vence' => today()->subDay()->toDateString()]))
        ->assertJsonValidationErrors(['soat_vence' => 'El SOAT ya venció']);
    $this->putJson('/api/conductor', datosConductor(['licencia_vence' => '2207-01-01']))->assertJsonValidationErrors(['licencia_vence' => 'Revisa el año']);
    $sinTecno = array_diff_key(datosConductor(), ['foto_tecnomecanica' => 1, 'tecnomecanica_vence' => 1]);
    $this->putJson('/api/conductor', $sinTecno)->assertJsonValidationErrors(['foto_tecnomecanica', 'tecnomecanica_vence']);
    $this->putJson('/api/conductor', $sinTecno + ['tecnomecanica_nueva' => true])->assertCreated()
        ->assertJsonPath('conductor.revision', 'pendiente')
        ->assertJsonPath('conductor.documentos.2.estado', 'no_aplica')
        ->assertJsonPath('conductor.documentos.1.estado', 'vigente');
    expect(Conductor::porRevisar()->count())->toBe(1);
});

it('un aprobado renueva el SOAT sin dejar de trabajar, y el administrador lo revisa después', function () {
    Notification::fake();
    Storage::fake('local');
    $c = conductor();
    $admin = admin();
    Sanctum::actingAs($c);
    $renovar = sinFotosConductor(['vehiculo' => 'moto', 'marca' => 'AKT 125', 'color' => 'Negra', 'placa' => 'ABC12D',
        'licencia_vence' => $c->conductor->licencia_vence->toDateString(), 'tecnomecanica_vence' => $c->conductor->tecnomecanica_vence->toDateString(),
        'soat_vence' => today()->addYear()->toDateString()]);
    // Una fecha nueva sin la foto nueva no se puede revisar.
    $this->putJson('/api/conductor', $renovar)->assertStatus(422);
    $this->putJson('/api/conductor', $renovar + ['foto_soat' => UploadedFile::fake()->image('soat2.jpg', 600, 400)])->assertOk()
        ->assertJsonPath('conductor.revision', 'aprobado')->assertJsonPath('conductor.en_linea', true)
        ->assertJsonPath('conductor.documentos_por_revisar', true)->assertJsonPath('message', 'Recibimos tus documentos. Puedes seguir trabajando mientras los revisamos.');
    Notification::assertSentTo($admin, AvisoConductor::class, fn ($n) => str_contains($n->cuerpo, 'SOAT'));

    $this->actingAs($admin, 'web')->get('/admin/conductores?estado=documentos')->assertOk()->assertSee('ABC12D')->assertSee('Documentos revisados');
    $this->post('/admin/acciones/documentos-conductor/'.$c->conductor->id)->assertSessionHas('ok');
    expect($c->conductor->fresh()->documentos_revisar_at)->toBeNull();
});

it('con un documento vencido no trabaja: se le avisa antes, sale de línea y el administrador no lo aprueba', function () {
    Notification::fake();
    $c = conductor();
    $p = pasajero();
    $c->conductor->forceFill(['soat_vence' => today()->addDays(7)])->save();
    $this->artisan('conductores:revisar-documentos')->assertOk();
    Notification::assertSentTo($c, AvisoConductor::class, fn ($n) => $n->titulo === 'Tu SOAT vence en 7 días 📄');

    // Venció ayer: hoy ya no vale.
    $c->conductor->forceFill(['soat_vence' => today()->subDay()])->save();
    pedirViaje($p);
    Sanctum::actingAs($c);
    $this->getJson('/api/conductor/solicitudes')->assertJsonCount(0, 'solicitudes')->assertJsonPath('conductor.puede_trabajar', false);
    $this->artisan('conductores:revisar-documentos')->assertOk();
    Notification::assertSentTo($c, AvisoConductor::class, fn ($n) => $n->titulo === 'Tu SOAT venció 📄');
    expect($c->conductor->fresh()->en_linea)->toBeFalse();
    $this->putJson('/api/conductor/en-linea', ['en_linea' => true])->assertStatus(409)->assertJsonPath('message', 'Tu SOAT venció. Sube el nuevo en «Editar» para seguir trabajando.');

    // Al que ya estaba registrado sin documentos se le piden.
    $c->conductor->forceFill(['foto_licencia' => null, 'licencia_vence' => null, 'soat_vence' => today()->addYear()])->save();
    $this->putJson('/api/conductor/en-linea', ['en_linea' => true])->assertStatus(409)->assertJsonPath('message', 'Sube la foto de tu Licencia de conducción en «Editar» para poder trabajar.');

    $c->conductor->forceFill(['aprobado_at' => null, 'foto_licencia' => 'conductores/licencia.jpg', 'licencia_vence' => today()->subDays(3)])->save();
    Sanctum::actingAs(admin());
    $this->putJson("/api/admin/conductores/{$c->conductor->id}/aprobar")->assertStatus(409);
});

it('las fotos de los documentos las ven el conductor y el administrador, nunca el pasajero', function () {
    Storage::fake('local');
    $u = User::factory()->create(['apellidos' => 'Ruiz', 'telefono' => '3009998877']);
    Sanctum::actingAs($u);
    $url = $this->putJson('/api/conductor', datosConductor())->assertCreated()->json('conductor.documentos.1.foto');
    expect($url)->toContain('/foto/soat');
    $this->get($url)->assertOk();
    $this->get(strtok($url, '?'))->assertForbidden();

    $c = conductor();
    $viaje = pedirViaje(pasajero(), ['automatico' => true]);
    Sanctum::actingAs($c);
    $json = $this->putJson("/api/conductor/solicitudes/{$viaje['id']}/oferta", ['precio' => $viaje['precio_ofrecido'], 'minutos' => 5])->assertOk()->getContent();
    expect($json)->not->toContain('/foto/soat')->not->toContain('/foto/licencia');
});

it('la familia sigue el viaje en vivo con el enlace, sin teléfonos, y el enlace se vence', function () {
    $p = pasajero();
    $c = conductor();
    $viaje = pedirViaje($p, ['automatico' => true]);
    Sanctum::actingAs($c);
    $this->putJson("/api/conductor/solicitudes/{$viaje['id']}/oferta", ['precio' => $viaje['precio_ofrecido'], 'minutos' => 5])->assertOk();
    Sanctum::actingAs($p);
    $enlace = $this->getJson("/api/viajes/{$viaje['id']}")->assertOk()->json('viaje.seguimiento');
    expect($enlace)->toMatch('#/viaje/[A-Za-z0-9]{32}[a-f0-9]{16}$#');
    $ruta = parse_url($enlace, PHP_URL_PATH);

    // Sin cuenta: ve al conductor y su placa, nunca los celulares.

    $this->app['auth']->forgetGuards();
    $pagina = $this->get($ruta)->assertOk()->assertSee('El conductor va a recogerlo')->assertSee('Carlos Pérez')->assertSee('ABC12D')
        ->assertHeader('X-Robots-Tag', 'noindex');
    expect($pagina->getContent())->not->toContain('3004445566')->not->toContain((string) $p->telefono);
    $this->getJson($ruta.'/estado')->assertOk()->assertJsonPath('en_camino', true)->assertJsonPath('conductor.lat', 11.382)
        ->assertJsonMissingPath('conductor.telefono');

    Viaje::find($viaje['id'])->update(['estado' => 'terminado', 'terminado_at' => now()]);
    $this->getJson($ruta.'/estado')->assertJsonPath('titulo', 'Llegó a su destino')->assertJsonPath('conductor', null);
    $this->travel(61)->minutes();
    $this->get($ruta)->assertStatus(410)->assertSee('Este enlace ya no está activo');
    $this->getJson($ruta.'/estado')->assertStatus(410);
    $this->get('/viaje/'.str_repeat('a', 32))->assertStatus(410);
});

it('el enlace dice quién lo comparte y muestra los datos del otro', function () {
    $p = User::factory()->create(['name' => 'Laura Sofía', 'apellidos' => 'Díaz', 'telefono' => '3001110022']);
    $c = conductor();
    $viaje = pedirViaje($p, ['automatico' => true]);
    Sanctum::actingAs($c);
    $this->putJson("/api/conductor/solicitudes/{$viaje['id']}/oferta", ['precio' => $viaje['precio_ofrecido'], 'minutos' => 5])->assertOk();
    $ruta = function (User $u) use ($viaje) {
        Sanctum::actingAs($u);

        return parse_url($this->getJson("/api/viajes/{$viaje['id']}")->json('viaje.seguimiento'), PHP_URL_PATH);
    };
    $delPasajero = $ruta($p);
    $delConductor = $ruta($c);
    expect($delPasajero)->not->toBe($delConductor);

    $this->get($delPasajero)->assertOk()->assertSee('Laura Sofía está compartiendo su ubicación contigo por seguridad')->assertSee('Carlos Pérez')->assertDontSee('Lleva a');
    // Del pasajero, solo el primer nombre: no fue él quien lo mandó.
    $this->get($delConductor)->assertOk()->assertSee("{$c->name} está compartiendo su ubicación contigo por seguridad")
        ->assertSee('Lleva a')->assertSee('Laura')->assertDontSee('Laura Sofía')->assertDontSee('Díaz')->assertDontSee('3001110022');

    // El de antes (sin firma) y uno con la firma inventada abren, sin decir quién ni a quién lleva.
    foreach ([substr($delConductor, 0, -16), substr($delConductor, 0, -16).str_repeat('0', 16)] as $otro) {
        $this->get($otro)->assertOk()->assertDontSee('compartiendo')->assertDontSee('Lleva a')->assertDontSee('Laura');
        $this->getJson($otro.'/estado')->assertOk();
    }

    Viaje::find($viaje['id'])->update(['para_nombre' => 'Rosa Epiayú', 'para_telefono' => '3009990011']);
    $this->get($delPasajero)->assertSee('Laura Sofía está compartiendo contigo el viaje de Rosa por seguridad');
    $this->get($delConductor)->assertSee('Rosa')->assertDontSee('Epiayú')->assertDontSee('3009990011');
    Viaje::find($viaje['id'])->update(['estado' => 'terminado', 'terminado_at' => now()]);
    $this->get($delConductor)->assertSee("{$c->name} compartió su ubicación contigo por seguridad")->assertSee('Llevó a');
});

it('mientras busca conductor no hay enlace de seguimiento', function () {
    $viaje = pedirViaje(pasajero());
    expect($viaje['seguimiento'])->toBeNull();
});

test('la sesión dice si es conductor y si ya lo aprobaron, para que la app arranque en sus viajes', function () {
    $sesion = fn (User $u) => $this->actingAs($u, 'sanctum')->putJson('/api/perfil', ['name' => $u->name, 'apellidos' => 'Pérez', 'email' => $u->email, 'telefono' => $u->telefono])->assertOk();

    $sesion(pasajero())->assertJsonFragment(['conductor' => false, 'conductor_aprobado' => false]);

    $u = conductor();
    $sesion($u->fresh())->assertJsonFragment(['conductor' => true, 'conductor_aprobado' => true]);

    $u->conductor()->update(['aprobado_at' => null]);
    $sesion($u->fresh())->assertJsonFragment(['conductor' => true, 'conductor_aprobado' => false]);
});

/** Un viaje pedido para mañana a esa hora. */
function agendar(User $p, string $hora = '05:00'): array
{
    return pedirViaje($p, ['para' => today()->addDay()->toDateString().' '.$hora]);
}

it('para más tarde: un conductor lo toma, sale por la persona y sigue como cualquier viaje', function () {
    $this->travelTo(now()->setTime(15, 0));
    config(['firebase.projects.app.credentials' => 'prueba.json']);
    Notification::fake();
    $p = pasajero();
    $c = conductor();
    $c->conductor()->update(['en_linea' => false]);
    $v = agendar($p);
    expect($v['estado'])->toBe('agendado')->and($v['conductor'])->toBeNull();
    // No ocupa: puede pedir uno para ahora, pero no otro a la misma hora.
    $this->getJson('/api/viajes/actual')->assertJsonPath('viaje', null);
    $this->getJson('/api/viajes/agendados')->assertJsonCount(1, 'viajes');
    $this->postJson('/api/viajes', puntos() + ['vehiculo' => 'moto', 'destino_texto' => 'Otro sitio', 'precio' => $v['precio_ofrecido'], 'para' => today()->addDay()->toDateString().' 05:15'])->assertConflict();

    // Lo ve sin estar en línea; otro llega tarde.
    Sanctum::actingAs($c);
    $this->getJson('/api/conductor/agendados')->assertJsonCount(1, 'libres')->assertJsonPath('libres.0.pasajero.telefono', null);
    $this->putJson("/api/conductor/agendados/{$v['id']}/tomar")->assertOk()->assertJsonPath('viaje.pasajero.telefono', $p->telefono);
    $this->getJson('/api/conductor/agendados')->assertJsonCount(0, 'libres')->assertJsonCount(1, 'mios');
    Sanctum::actingAs(conductor());
    $this->putJson("/api/conductor/agendados/{$v['id']}/tomar")->assertConflict();

    Sanctum::actingAs($c);
    $this->putJson("/api/conductor/agendados/{$v['id']}/salir")->assertConflict();
    $this->travelTo(today()->addDay()->setTime(4, 5));
    $this->artisan('viajes:agendados')->assertSuccessful();
    $this->artisan('viajes:agendados')->assertSuccessful();
    Notification::assertSentTo($c, AvisoViaje::class, fn ($n) => str_contains($n->titulo, '5:00 a. m.'));
    $this->putJson("/api/conductor/agendados/{$v['id']}/salir")->assertOk()->assertJsonPath('viaje.estado', 'aceptado');
    $this->putJson("/api/conductor/viajes/{$v['id']}/llegue")->assertOk();
    $this->travelTo(now()->addHour());
    $this->artisan('viajes:agendados')->assertSuccessful();
    expect(Viaje::find($v['id'])->estado)->toBe('en_sitio');
});

it('si el conductor no sale a tiempo se busca otro, y si no hay nadie se le cuenta', function () {
    $this->travelTo(now()->setTime(15, 0));
    config(['firebase.projects.app.credentials' => 'prueba.json']);
    $p = pasajero();
    $c = conductor();
    $v = agendar($p);
    Sanctum::actingAs($c);
    $this->putJson("/api/conductor/agendados/{$v['id']}/tomar")->assertOk();
    $this->travelTo(today()->addDay()->setTime(4, 41));
    $this->artisan('viajes:agendados')->assertSuccessful();
    $viaje = Viaje::find($v['id']);
    expect($viaje->estado)->toBe('buscando')->and($viaje->conductor_id)->toBeNull()->and($viaje->expira_at->format('H:i'))->toBe('05:00');
    // El que quedó mal no lo vuelve a ver.
    UbicacionDomiciliario::guardar($c, 11.3820, -72.2430);
    $this->getJson('/api/conductor/solicitudes')->assertJsonCount(0, 'solicitudes');

    Notification::fake();
    $this->travelTo(today()->setTime(5, 1));
    $this->artisan('viajes:agendados')->assertSuccessful();
    expect($viaje->fresh()->estado)->toBe('cancelado');
    Notification::assertSentToTimes($p, AvisoViaje::class, 1);
});

it('el conductor puede soltarlo, el pasajero subir la oferta y cancelar', function () {
    $this->travelTo(now()->setTime(15, 0));
    $p = pasajero();
    $c = conductor();
    $v = agendar($p);
    Sanctum::actingAs($c);
    $this->putJson("/api/conductor/agendados/{$v['id']}/tomar")->assertOk();
    $this->putJson("/api/viajes/{$v['id']}/cancelar")->assertOk();
    $this->getJson('/api/conductor/agendados')->assertJsonCount(0, 'libres')->assertJsonCount(0, 'mios');
    Sanctum::actingAs($p);
    $this->putJson("/api/viajes/{$v['id']}/precio", ['precio' => $v['precio_ofrecido'] + 1000])->assertOk()->assertJsonPath('viaje.estado', 'agendado');
    $this->putJson("/api/viajes/{$v['id']}/cancelar")->assertOk()->assertJsonPath('viaje.estado', 'cancelado');
    // Ni para dentro de media hora ni para dentro de un mes.
    foreach ([now()->addMinutes(30), now()->addMonth()] as $mal) {
        $this->postJson('/api/viajes/cotizar', puntos() + ['para' => $mal->format('Y-m-d H:i')])->assertJsonValidationErrors('para');
    }
});

it('de noche cuesta más también si se agenda de día', function () {
    $this->travelTo(now()->setTime(15, 0));
    AjustesTransporte::guardarTarifas(AjustesTransporte::tarifas(), ['activo' => true, 'pct' => 20, 'desde' => '21:00', 'hasta' => '05:00']);
    Sanctum::actingAs(pasajero());
    $this->postJson('/api/viajes/cotizar', puntos())->assertJsonPath('recargo_noche_pct', 0);
    $this->postJson('/api/viajes/cotizar', puntos() + ['para' => today()->format('Y-m-d').' 23:00'])->assertJsonPath('recargo_noche_pct', 20);
});

it('una parada en el camino suma al recorrido y al precio, y todos la ven', function () {
    $this->travelTo(now()->setTime(15, 0));
    config(['firebase.projects.app.credentials' => 'prueba.json']);
    Notification::fake();
    $c = conductor();
    UbicacionDomiciliario::guardar($c, 11.3820, -72.2430);
    $p = pasajero();
    Sanctum::actingAs($p);
    $parada = ['parada_lat' => 11.3900, 'parada_lng' => -72.2300];
    $directo = $this->postJson('/api/viajes/cotizar', puntos())->json();
    $con = $this->postJson('/api/viajes/cotizar', puntos($parada))->assertOk()->json();
    expect($con['distancia_m'])->toBeGreaterThan($directo['distancia_m'])->and($con['precios']['taxi'])->toBeGreaterThan($directo['precios']['taxi']);
    // Pegada a la recogida, no; con solo una coordenada, tampoco.
    $this->postJson('/api/viajes/cotizar', puntos(['parada_lat' => 11.3826, 'parada_lng' => -72.2432]))->assertJsonValidationErrors('parada_lat');
    $this->postJson('/api/viajes/cotizar', puntos(['parada_lat' => 11.39]))->assertJsonValidationErrors('parada_lng');
    // Una parada en Riohacha también es ir a otro municipio.
    expect($this->postJson('/api/viajes/cotizar', puntos(['parada_lat' => 11.5444, 'parada_lng' => -72.9072]))->json('no_disponibles'))->toContain('moto');

    // Ir por algo y volver al mismo sitio.
    $volver = ['destino_lat' => 11.3826, 'destino_lng' => -72.2432] + puntos($parada);
    $precio = $this->postJson('/api/viajes/cotizar', $volver)->json('precios.moto');
    $id = $this->postJson('/api/viajes', $volver + ['vehiculo' => 'moto', 'destino_texto' => 'Mi casa', 'parada_texto' => 'Droguería La 15', 'precio' => $precio])
        ->assertCreated()->assertJsonPath('viaje.parada.texto', 'Droguería La 15')->json('viaje.id');
    Notification::assertSentTo($c, AvisoViaje::class, fn ($n) => str_contains($n->cuerpo, 'con una parada'));
    Sanctum::actingAs($c);
    $this->getJson('/api/conductor/solicitudes')->assertJsonPath('solicitudes.0.parada.lat', 11.39);
    $viaje = Viaje::find($id);
    $viaje->update(['estado' => 'aceptado', 'conductor_id' => $c->id]);
    $this->get($viaje->fresh()->enlaceSeguimiento())->assertOk()->assertSee('Con una parada en Droguería La 15');
});

it('el conductor ve lo que ganó por día, comparado con la semana pasada, y a qué horas piden más', function () {
    // Un miércoles a las 3.
    $this->travelTo(now()->next('Wednesday')->setTime(15, 0));
    $c = conductor();
    $p = pasajero();
    $hizo = fn (Carbon\Carbon $cuando, int $precio) => Viaje::create(puntos() + [
        'pasajero_id' => $p->id, 'conductor_id' => $c->id, 'vehiculo' => 'moto', 'estado' => 'terminado', 'destino_texto' => 'Centro', 'distancia_m' => 1000, 'duracion_s' => 300,
        'precio_sugerido' => $precio, 'precio_ofrecido' => $precio, 'precio_final' => $precio, 'terminado_at' => $cuando,
    ])->forceFill(['created_at' => $cuando->copy()->setTime(7, 10)])->save();
    $hizo(now(), 5000);
    $hizo(now(), 4000);
    $hizo(today()->subDays(2)->setTime(8, 0), 6000);
    $hizo(today()->subDays(7)->setTime(10, 0), 3000);
    // El jueves pasado: a estas alturas de la semana todavía no lo llevaba.
    $hizo(today()->subDays(6)->setTime(10, 0), 90000);
    // Un programado con dos cupos, y otro que nunca salió.
    foreach ([now()->subDay(), null] as $salio) {
        Salida::create(['conductor_id' => $c->id, 'vehiculo' => 'carro', 'origen' => 'Maicao', 'destino' => 'Riohacha', 'punto_encuentro' => 'Terminal', 'sale_at' => now()->subDay(), 'cupos' => 4,
            'precio_cupo' => 25000, 'estado' => 'terminada', 'inicio_at' => $salio, 'terminada_at' => now()])->reservas()->create(['pasajero_id' => $p->id, 'cupos' => 2]);
    }

    Sanctum::actingAs($c);
    $res = $this->getJson('/api/conductor/ganancias')->assertOk()->assertJsonCount(7, 'dias')->assertJsonCount(24, 'horas')
        ->assertJsonPath('ganado', 65000)->assertJsonPath('viajes', 4)->assertJsonPath('antes', 3000)->assertJsonPath('horas.7', 5);
    expect(array_column($res->json('dias'), 'ganado'))->toBe([6000, 50000, 9000, 0, 0, 0, 0]);
    $this->getJson('/api/conductor/ganancias?atras=1')->assertJsonPath('ganado', 93000);
    $this->getJson('/api/conductor/ganancias?periodo=mes')->assertJsonCount(now()->daysInMonth, 'dias');
    $this->getJson('/api/conductor/ganancias?periodo=siglo')->assertJsonValidationErrors('periodo');
    $this->getJson('/api/conductor')->assertJsonPath('conductor.hoy', ['viajes' => 2, 'ganado' => 9000]);
    Sanctum::actingAs($p);
    $this->getJson('/api/conductor/ganancias')->assertForbidden();
});
