<?php

use App\Models\Salida;
use App\Models\SalidaAviso;
use App\Models\SalidaSerie;
use App\Models\User;
use App\Notifications\AvisoSalida;
use App\Support\AjustesTransporte;
use App\Support\AprobacionConductores;
use App\Support\Salidas;
use App\Support\Viajes;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

// Transporte: viajes programados con cupos (el conductor publica; la gente aparta).

beforeEach(function () {
    Role::findOrCreate('administrador', 'web');
    $this->travelTo(now()->setTime(10, 0));
});

function celular(): string
{
    static $n = 3010000000;

    return (string) ++$n;
}

function chofer(string $vehiculo = 'carro', array $documentos = []): User
{
    $u = User::factory()->create(['name' => 'Carlos', 'apellidos' => 'Pérez', 'telefono' => celular()]);
    $u->conductor()->create(['vehiculo' => $vehiculo, 'marca' => 'Chevrolet Spark', 'color' => 'Rojo', 'placa' => 'ABC123'])->forceFill($documentos + [
        'foto_persona' => 'c/a.jpg', 'foto_vehiculo' => 'c/b.jpg', 'aprobado_at' => now(),
        'foto_licencia' => 'c/c.jpg', 'licencia_vence' => today()->addYears(5),
        'foto_soat' => 'c/d.jpg', 'soat_vence' => today()->addMonths(10),
        'foto_tecnomecanica' => 'c/e.jpg', 'tecnomecanica_vence' => today()->addMonths(10),
    ])->save();

    return $u;
}

function viajero(string $nombre = 'Laura'): User
{
    return User::factory()->create(['name' => $nombre, 'apellidos' => 'Gómez', 'telefono' => celular()]);
}

function datosSalida(array $cambios = []): array
{
    return $cambios + [
        'origen' => 'Maicao', 'destino' => 'Riohacha', 'punto_encuentro' => 'Terminal de transportes',
        'fecha' => today()->addDays(2)->toDateString(), 'hora' => '06:00', 'cupos' => 4, 'precio_cupo' => 25000,
    ];
}

function salidaDe(User $chofer, array $cambios = []): Salida
{
    return Salida::create($cambios + [
        'conductor_id' => $chofer->id, 'vehiculo' => $chofer->conductor()->value('vehiculo'), 'origen' => 'Maicao', 'destino' => 'Riohacha',
        'punto_encuentro' => 'Terminal', 'sale_at' => today()->addDays(2)->setTime(6, 0), 'cupos' => 4, 'precio_cupo' => 25000,
    ]);
}

function simularFirebase(): void
{
    config(['firebase.projects.app.credentials' => 'prueba.json']);
    Notification::fake();
}

it('el conductor publica un viaje y quien busca ve los cupos que le quedan', function () {
    Sanctum::actingAs(chofer());
    $id = $this->postJson('/api/salidas', datosSalida())->assertCreated()->json('salida.id');

    Sanctum::actingAs(viajero());
    $this->putJson("/api/salidas/{$id}/reserva", ['cupos' => 3])->assertOk()
        ->assertJsonPath('salida.restantes', 1)->assertJsonPath('salida.mi_reserva.cupos', 3);

    Sanctum::actingAs(viajero('Pedro'));
    $dia = today()->addDays(2)->toDateString();
    $this->getJson("/api/salidas?tipo=personas&destino=Riohacha&fecha={$dia}")->assertOk()
        ->assertJsonCount(1, 'salidas')->assertJsonPath('salidas.0.cupos', 4)->assertJsonPath('salidas.0.restantes', 1)
        ->assertJsonPath("dias.{$dia}", 1);
});

it('la fecha, el destino y el tipo filtran; los días cuentan sin la fecha', function () {
    $carro = chofer();
    salidaDe($carro);
    salidaDe($carro, ['sale_at' => today()->addDays(3)->setTime(6, 0)]);
    salidaDe(chofer('carga'), ['destino' => 'Uribia']);

    $dos = today()->addDays(2)->toDateString();
    $tres = today()->addDays(3)->toDateString();
    $this->getJson("/api/salidas?tipo=personas&fecha={$dos}")->assertJsonCount(1, 'salidas')
        ->assertJsonPath("dias.{$dos}", 1)->assertJsonPath("dias.{$tres}", 1);
    $this->getJson('/api/salidas?tipo=carga')->assertJsonCount(1, 'salidas')->assertJsonPath('salidas.0.destino', 'Uribia');
    $this->getJson('/api/salidas?destino=Fonseca')->assertJsonCount(0, 'salidas');
});

it('nunca se apartan más cupos de los que hay, y los propios se pueden cambiar', function () {
    $s = salidaDe(chofer());
    $laura = viajero();
    Sanctum::actingAs($laura);
    $this->putJson("/api/salidas/{$s->id}/reserva", ['cupos' => 2])->assertOk();
    Sanctum::actingAs(viajero('Pedro'));
    $this->putJson("/api/salidas/{$s->id}/reserva", ['cupos' => 3])->assertJsonValidationErrors(['cupos' => 'Solo quedan 2 cupos.']);
    $this->putJson("/api/salidas/{$s->id}/reserva", ['cupos' => 2])->assertOk()->assertJsonPath('salida.restantes', 0);
    Sanctum::actingAs(viajero('Ana'));
    $this->putJson("/api/salidas/{$s->id}/reserva", ['cupos' => 1])->assertJsonValidationErrors(['cupos' => 'Este viaje ya se llenó.']);
    // Lleno, quien ya tenía dos puede quedarse con uno, pero no con tres.
    Sanctum::actingAs($laura);
    $this->putJson("/api/salidas/{$s->id}/reserva", ['cupos' => 3])->assertUnprocessable();
    $this->putJson("/api/salidas/{$s->id}/reserva", ['cupos' => 1])->assertOk()->assertJsonPath('salida.restantes', 1);
});

it('soltar los cupos los devuelve, y después se puede volver a apartar', function () {
    simularFirebase();
    $chofer = chofer();
    $s = salidaDe($chofer);
    Sanctum::actingAs(viajero());
    $this->putJson("/api/salidas/{$s->id}/reserva", ['cupos' => 4])->assertOk();
    $this->deleteJson("/api/salidas/{$s->id}/reserva")->assertOk()->assertJsonPath('salida.restantes', 4);
    $this->putJson("/api/salidas/{$s->id}/reserva", ['cupos' => 1])->assertOk();
    expect($s->reservas()->count())->toBe(1);
    Notification::assertSentToTimes($chofer, AvisoSalida::class, 3);
});

it('el carro solo sale a otra ciudad; el camión también dentro de la misma, y pide decir qué se lleva', function () {
    Sanctum::actingAs(chofer());
    $this->postJson('/api/salidas', datosSalida(['destino' => 'Maicao']))->assertJsonValidationErrors('destino');
    Sanctum::actingAs(chofer('carga'));
    $id = $this->postJson('/api/salidas', datosSalida(['destino' => 'Maicao', 'cupos' => 10]))->assertCreated()->json('salida.id');
    Sanctum::actingAs(viajero());
    $this->putJson("/api/salidas/{$id}/reserva", ['cupos' => 2])->assertJsonValidationErrors('notas');
    $this->putJson("/api/salidas/{$id}/reserva", ['cupos' => 2, 'notas' => 'Una nevera'])->assertOk();
});

it('no publica quien no puede: moto, sin aprobar, con el SOAT vencido para ese día o a la misma hora', function () {
    Sanctum::actingAs(chofer('moto'));
    $this->postJson('/api/salidas', datosSalida())->assertUnprocessable();
    Sanctum::actingAs(chofer('carro', ['aprobado_at' => null]));
    $this->postJson('/api/salidas', datosSalida())->assertConflict();
    Sanctum::actingAs(chofer('carro', ['soat_vence' => today()->addDay()]));
    $this->postJson('/api/salidas', datosSalida())->assertJsonValidationErrors('fecha');
    Sanctum::actingAs(viajero());
    $this->postJson('/api/salidas', datosSalida())->assertForbidden();

    Sanctum::actingAs(chofer());
    $this->postJson('/api/salidas', datosSalida(['cupos' => 8]))->assertJsonValidationErrors('cupos');
    $this->postJson('/api/salidas', datosSalida(['fecha' => today()->toDateString(), 'hora' => '10:10']))->assertJsonValidationErrors('hora');
    $this->postJson('/api/salidas', datosSalida(['fecha' => today()->addDays(61)->toDateString()]))->assertJsonValidationErrors('fecha');
    $this->postJson('/api/salidas', datosSalida())->assertCreated();
    $this->postJson('/api/salidas', datosSalida(['hora' => '06:30']))->assertConflict();
});

it('con los otros municipios apagados no se publican ni se ven', function () {
    $s = salidaDe($c = chofer());
    AjustesTransporte::guardarMunicipios(false);
    $this->getJson('/api/salidas')->assertJsonCount(0, 'salidas');
    Sanctum::actingAs($c);
    $this->postJson('/api/salidas', datosSalida(['hora' => '12:00']))->assertJsonValidationErrors('destino');
});

it('los celulares solo los ven el conductor y quien apartó; sin cuenta no van placa ni fotos', function () {
    $chofer = chofer();
    $s = salidaDe($chofer);
    $this->getJson("/api/salidas/{$s->id}")->assertOk()->assertJsonPath('salida.conductor.nombre', 'Carlos')
        ->assertJsonPath('salida.conductor.placa', null)->assertJsonPath('salida.conductor.foto_persona', null)->assertJsonPath('salida.conductor.telefono', null);

    $laura = viajero();
    Sanctum::actingAs($laura);
    $this->getJson("/api/salidas/{$s->id}")->assertJsonPath('salida.conductor.placa', 'ABC123')->assertJsonPath('salida.conductor.telefono', null);
    $this->putJson("/api/salidas/{$s->id}/reserva", ['cupos' => 1])->assertJsonPath('salida.conductor.telefono', $chofer->telefono);

    Sanctum::actingAs(viajero('Pedro'));
    $this->getJson("/api/salidas/{$s->id}")->assertJsonPath('salida.pasajeros', [])->assertJsonPath('salida.mi_reserva', null);
    Sanctum::actingAs($chofer);
    $this->getJson("/api/salidas/{$s->id}")->assertJsonPath('salida.pasajeros.0.telefono', $laura->telefono);
});

it('sin iniciar sesión no se ven el precio ni el punto de encuentro', function () {
    $s = salidaDe(chofer());
    foreach (["/api/salidas/{$s->id}" => 'salida', '/api/salidas' => 'salidas.0'] as $ruta => $donde) {
        $this->getJson($ruta)->assertOk()->assertJsonPath("{$donde}.destino", 'Riohacha')->assertJsonPath("{$donde}.restantes", 4)
            ->assertJsonPath("{$donde}.precio_cupo", null)->assertJsonPath("{$donde}.punto_encuentro", null)->assertJsonPath("{$donde}.limitado", true);
    }
    Sanctum::actingAs(viajero());
    $this->getJson("/api/salidas/{$s->id}")->assertJsonPath('salida.precio_cupo', 25000)->assertJsonPath('salida.punto_encuentro', 'Terminal')
        ->assertJsonMissingPath('salida.limitado');
});

it('el viaje avanza: sale, ya no se sueltan cupos, y termina', function () {
    $chofer = chofer();
    $laura = viajero();
    $s = salidaDe($chofer);
    Sanctum::actingAs($laura);
    $this->putJson("/api/salidas/{$s->id}/reserva", ['cupos' => 1])->assertOk();
    $this->putJson("/api/salidas/{$s->id}/salir")->assertNotFound();

    Sanctum::actingAs($chofer);
    $this->putJson("/api/salidas/{$s->id}/salir")->assertConflict();
    $this->travelTo($s->sale_at->copy()->subMinutes(10));
    $this->putJson("/api/salidas/{$s->id}/salir")->assertOk()->assertJsonPath('salida.estado', 'en_camino');
    $this->putJson("/api/salidas/{$s->id}/cancelar")->assertConflict();
    $this->getJson('/api/salidas')->assertJsonCount(0, 'salidas');
    Sanctum::actingAs($laura);
    $this->deleteJson("/api/salidas/{$s->id}/reserva")->assertConflict();
    Sanctum::actingAs($chofer);
    $this->putJson("/api/salidas/{$s->id}/terminar")->assertOk()->assertJsonPath('salida.estado', 'terminada');
});

it('si el conductor cancela o pierde la aprobación, se les avisa a quienes apartaron', function () {
    simularFirebase();
    $chofer = chofer();
    [$una, $otra] = [salidaDe($chofer), salidaDe($chofer, ['sale_at' => today()->addDays(4)->setTime(6, 0)])];
    $laura = viajero();
    Sanctum::actingAs($laura);
    $this->putJson("/api/salidas/{$una->id}/reserva", ['cupos' => 1])->assertOk();
    $this->putJson("/api/salidas/{$otra->id}/reserva", ['cupos' => 1])->assertOk();

    Sanctum::actingAs($chofer);
    $this->putJson("/api/salidas/{$una->id}/cancelar", ['motivo' => 'Se dañó el carro.'])->assertOk();
    AprobacionConductores::rechazar($chofer->conductor()->first(), 'Placa borrosa');
    expect($otra->fresh()->estado)->toBe('cancelada');
    Notification::assertSentToTimes($laura, AvisoSalida::class, 2);
    Sanctum::actingAs($laura);
    $this->getJson('/api/salidas/mias')->assertJsonCount(2, 'apartadas')->assertJsonPath('apartadas.0.motivo_cancelacion', 'Se dañó el carro.');
});

it('no cambia de placa con viajes programados', function () {
    $chofer = chofer();
    salidaDe($chofer);
    Sanctum::actingAs($chofer);
    $this->putJson('/api/conductor', [
        'vehiculo' => 'carro', 'marca' => 'Chevrolet Spark', 'color' => 'Rojo', 'placa' => 'XYZ987',
        'licencia_vence' => today()->addYears(5)->toDateString(), 'soat_vence' => today()->addMonths(10)->toDateString(),
        'tecnomecanica_vence' => today()->addMonths(10)->toDateString(),
    ])->assertConflict();
});

it('recuerda una sola vez y cierra los que el conductor olvidó', function () {
    simularFirebase();
    $chofer = chofer();
    $s = salidaDe($chofer);
    $laura = viajero();
    $s->reservas()->create(['pasajero_id' => $laura->id, 'cupos' => 1]);
    expect(Salidas::recordar())->toBe(0);
    $this->travelTo($s->sale_at->copy()->subHour());
    expect(Salidas::recordar())->toBe(1)->and(Salidas::recordar())->toBe(0);
    Notification::assertSentToTimes($laura, AvisoSalida::class, 1);
    $this->travelTo($s->sale_at->copy()->addHours(19));
    $this->artisan('salidas:al-dia')->assertSuccessful();
    expect($s->fresh()->estado)->toBe('terminada');
});

it('al terminar se califican los dos y cuenta en sus estrellas; antes no se puede', function () {
    $chofer = chofer();
    $laura = viajero();
    $s = salidaDe($chofer);
    $r = $s->reservas()->create(['pasajero_id' => $laura->id, 'cupos' => 2]);
    Sanctum::actingAs($laura);
    $this->putJson("/api/salidas/{$s->id}/calificar", ['estrellas' => 4])->assertConflict();
    $s->update(['estado' => 'terminada', 'inicio_at' => now(), 'terminada_at' => now()]);
    $this->putJson("/api/salidas/{$s->id}/calificar", ['estrellas' => 6])->assertJsonValidationErrors('estrellas');
    $this->putJson("/api/salidas/{$s->id}/calificar", ['estrellas' => 4])->assertOk()
        ->assertJsonPath('salida.mi_reserva.mis_estrellas', 4)->assertJsonPath('salida.conductor.estrellas', fn ($e) => (float) $e === 4.0)->assertJsonPath('salida.conductor.viajes', 1);

    Sanctum::actingAs(viajero('Pedro'));
    $this->putJson("/api/salidas/{$s->id}/calificar", ['estrellas' => 1])->assertNotFound();
    Sanctum::actingAs($chofer);
    $this->putJson("/api/salidas/{$s->id}/calificar", ['estrellas' => 5])->assertNotFound();
    $this->putJson("/api/salidas/{$s->id}/calificar", ['estrellas' => 5, 'reserva_id' => $r->id])->assertOk()
        ->assertJsonPath('salida.pasajeros.0.mis_estrellas', 5);
    expect(Viajes::estadisticas([$laura->id], 'pasajero')[$laura->id])->toBe(['estrellas' => 5.0, 'viajes' => 1]);
});

it('«Avísame si sale uno» avisa una vez cuando se publica, y el conductor ve cuántos esperan', function () {
    simularFirebase();
    $laura = viajero();
    $pedro = viajero('Pedro');
    $dia = today()->addDays(2)->toDateString();
    Sanctum::actingAs($laura);
    $this->postJson('/api/salidas/avisos', ['tipo' => 'personas'])->assertJsonValidationErrors('destino');
    $this->postJson('/api/salidas/avisos', ['tipo' => 'personas', 'destino' => 'Riohacha', 'fecha' => today()->subDay()->toDateString()])->assertJsonValidationErrors('fecha');
    foreach ([1, 2] as $_) {
        $this->postJson('/api/salidas/avisos', ['tipo' => 'personas', 'origen' => 'Maicao', 'destino' => 'Riohacha', 'fecha' => $dia])->assertOk()->assertJsonCount(1, 'avisos');
    }
    $this->postJson('/api/salidas/avisos', ['tipo' => 'personas', 'destino' => 'Riohacha'])->assertOk()->assertJsonCount(2, 'avisos');
    // Pedro espera otro día y un camión: este viaje no le sirve.
    Sanctum::actingAs($pedro);
    $this->postJson('/api/salidas/avisos', ['tipo' => 'personas', 'destino' => 'Riohacha', 'fecha' => today()->addDays(3)->toDateString()])->assertOk();
    $id = $this->postJson('/api/salidas/avisos', ['tipo' => 'carga', 'destino' => 'Riohacha'])->json('avisos.1.id');

    Sanctum::actingAs($chofer = chofer());
    $this->getJson('/api/salidas/mias')->assertJsonCount(3, 'esperan')->assertJsonFragment(['origen' => 'Maicao', 'destino' => 'Riohacha', 'fecha' => $dia, 'personas' => 1]);
    $this->postJson('/api/salidas', datosSalida())->assertCreated();
    Notification::assertSentToTimes($laura, AvisoSalida::class, 1);
    Notification::assertNotSentTo($pedro, AvisoSalida::class);

    Sanctum::actingAs($laura);
    $this->deleteJson("/api/salidas/avisos/{$id}")->assertOk()->assertJsonCount(2, 'avisos');
    Sanctum::actingAs($pedro);
    $this->deleteJson("/api/salidas/avisos/{$id}")->assertOk()->assertJsonCount(1, 'avisos');
    $this->travelTo(today()->addDays(4)->setTime(4, 0));
    $this->getJson('/api/salidas')->assertJsonCount(0, 'avisos');
    $this->artisan('salidas:limpiar-avisos')->assertSuccessful();
    expect(SalidaAviso::count())->toBe(1);
});

it('el viaje dice cuándo vuelve el mismo conductor', function () {
    $chofer = chofer();
    $ida = salidaDe($chofer);
    // Ni el de otro conductor ni uno que sale antes son su regreso.
    salidaDe(chofer(), ['origen' => 'Riohacha', 'destino' => 'Maicao', 'sale_at' => today()->addDays(3)]);
    salidaDe($chofer, ['origen' => 'Riohacha', 'destino' => 'Maicao', 'sale_at' => today()->addDay()->setTime(6, 0)]);
    $this->getJson("/api/salidas/{$ida->id}")->assertOk()->assertJsonPath('salida.regreso', null);
    $vuelta = salidaDe($chofer, ['origen' => 'Riohacha', 'destino' => 'Maicao', 'sale_at' => today()->addDays(2)->setTime(16, 0)]);
    $this->getJson("/api/salidas/{$ida->id}")->assertJsonPath('salida.regreso.id', $vuelta->id)->assertJsonPath('salida.regreso.restantes', 4);
});

it('un viaje que se repite se publica solo en sus días, sin duplicar, y se puede parar', function () {
    simularFirebase();
    // Un lunes, para contar los días.
    $this->travelTo(now()->next('Monday')->setTime(10, 0));
    $laura = viajero();
    Sanctum::actingAs($laura);
    $this->postJson('/api/salidas/avisos', ['tipo' => 'personas', 'destino' => 'Riohacha'])->assertOk();
    $chofer = chofer();
    // Un viaje suyo a la misma hora el miércoles: ese día no se repite.
    $otro = salidaDe($chofer, ['sale_at' => today()->addDays(2)->setTime(6, 30)]);

    Sanctum::actingAs($chofer);
    $this->postJson('/api/salidas', datosSalida(['dias' => [8]]))->assertUnprocessable();
    // Hoy a las 6 ya pasó: empieza el viernes (el miércoles choca con el otro, y se dice).
    $this->postJson('/api/salidas', datosSalida(['fecha' => today()->toDateString(), 'dias' => [3, 5]]))->assertConflict();
    $res = $this->postJson('/api/salidas', datosSalida(['fecha' => today()->toDateString(), 'dias' => [5, 1]]))->assertCreated()
        ->assertJsonPath('salida.serie.dias', [1, 5]);
    expect(substr($res->json('salida.sale_at'), 0, 10))->toBe(today()->addDays(4)->toDateString());
    $serie = SalidaSerie::sole();
    expect($serie->salidas()->count())->toBe(4);
    Notification::assertSentToTimes($laura, AvisoSalida::class, 1);

    // El conductor cancela uno: no vuelve a salir. A la semana entra el viernes que sigue.
    $this->putJson('/api/salidas/'.$res->json('salida.id').'/cancelar')->assertOk();
    $this->artisan('salidas:repetir')->assertSuccessful();
    expect($serie->salidas()->count())->toBe(4);
    $this->travelTo(now()->addDays(7));
    $this->artisan('salidas:repetir')->assertSuccessful();
    expect($serie->salidas()->count())->toBe(5);
    Notification::assertSentToTimes($laura, AvisoSalida::class, 1);

    // Al parar quedan solo los que ya tienen gente.
    $conGente = $serie->salidas()->abiertas()->orderBy('sale_at')->first();
    $conGente->reservas()->create(['pasajero_id' => $laura->id, 'cupos' => 1]);
    Sanctum::actingAs($laura);
    $this->deleteJson("/api/salidas/series/{$serie->id}")->assertNotFound();
    Sanctum::actingAs($chofer);
    $this->deleteJson("/api/salidas/series/{$serie->id}")->assertOk();
    expect($serie->salidas()->abiertas()->pluck('id')->all())->toBe([$conGente->id])->and($otro->fresh())->not->toBeNull();
    $this->artisan('salidas:repetir')->assertSuccessful();
    expect($serie->salidas()->abiertas()->count())->toBe(1);
});

it('desde que salen, la familia sigue el viaje programado en vivo con un enlace', function () {
    $c = chofer();
    $laura = viajero();
    $c->forceFill(['ubicacion_lat' => 10.1, 'ubicacion_lng' => -73.1, 'ubicacion_at' => now()->subDays(2)])->save();
    $s = salidaDe($c, ['sale_at' => now()->addMinutes(30)]);
    $s->reservas()->create(['pasajero_id' => $laura->id, 'cupos' => 1]);
    $enlace = fn (User $u) => $this->actingAs($u, 'sanctum')->getJson("/api/salidas/{$s->id}")->assertOk()->json('salida.seguimiento');

    // Antes de salir no hay enlace ni se comparte la ubicación.
    expect($enlace($laura))->toBeNull();
    $this->actingAs($c, 'sanctum')->putJson('/api/ubicacion', ['lat' => 11.4, 'lng' => -72.4])->assertJsonPath('compartir', false);
    $c->forceFill(['ubicacion_lat' => 10.1, 'ubicacion_lng' => -73.1, 'ubicacion_at' => now()->subDays(2)])->save();

    $this->putJson("/api/salidas/{$s->id}/salir")->assertOk();
    $url = $enlace($laura);
    expect($url)->toMatch('#/viaje/[A-Za-z0-9]{32}[a-f0-9]{16}$#');
    $delConductor = $enlace($c);
    $this->actingAs(viajero('Otra'), 'sanctum')->getJson("/api/salidas/{$s->id}")->assertNotFound();
    $ruta = parse_url($url, PHP_URL_PATH);

    // La ubicación de hace dos días no se muestra; la de ahora sí.
    $this->getJson($ruta.'/estado')->assertOk()->assertJsonPath('titulo', 'Va camino a Riohacha')->assertJsonPath('conductor', null)->assertJsonPath('destino.lat', 11.544938);
    $this->actingAs($c, 'sanctum')->putJson('/api/ubicacion', ['lat' => 11.4, 'lng' => -72.4])->assertJsonPath('compartir', true);
    $this->app['auth']->forgetGuards();
    $this->getJson($ruta.'/estado')->assertJsonPath('conductor.lat', 11.4);
    $pagina = $this->get($ruta)->assertOk()->assertSee('Va camino a Riohacha')->assertSee('Carlos Pérez')->assertSee('ABC123');
    expect($pagina->getContent())->toContain("{$laura->name} está compartiendo su ubicación contigo por seguridad")->not->toContain($c->telefono)->not->toContain($laura->telefono)->not->toContain('Lleva a');
    // El del conductor dice cuántos van, no quiénes.
    $this->get(parse_url($delConductor, PHP_URL_PATH))->assertOk()->assertSee('1 pasajero')->assertDontSee($laura->name);

    // Al llegar deja de compartirse; el enlace se vence en una hora.
    $this->actingAs($c, 'sanctum')->putJson("/api/salidas/{$s->id}/terminar")->assertOk();
    expect($c->fresh()->ubicacion_at)->toBeNull();
    $this->getJson($ruta.'/estado')->assertJsonPath('titulo', 'Llegó a Riohacha')->assertJsonPath('en_camino', false);
    $this->travel(61)->minutes();
    $this->get($ruta)->assertStatus(410);
});

it('si el conductor olvida terminar el viaje, no se le sigue todo el día', function () {
    $c = chofer();
    $s = salidaDe($c, ['sale_at' => now(), 'estado' => 'en_camino', 'inicio_at' => now()]);
    $ruta = parse_url($s->enlaceSeguimiento(), PHP_URL_PATH);
    $this->travel(5)->hours();
    $this->get($ruta)->assertOk();
    $this->travel(61)->minutes();
    $this->get($ruta)->assertStatus(410);
    $this->actingAs($c, 'sanctum')->putJson('/api/ubicacion', ['lat' => 11.4, 'lng' => -72.4])->assertJsonPath('compartir', false);
});
