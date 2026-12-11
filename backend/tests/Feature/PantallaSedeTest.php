<?php

use App\Gestion\AccesosWeb;
use App\Gestion\Gestion;
use App\Gestion\PantallasSede;
use App\Models\AccesoWeb;
use App\Models\Negocio;
use App\Models\PantallaSede;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    Notification::fake();
    $this->dueno = User::factory()->create(['name' => 'Ismael']);
    $this->negocio = $this->dueno->negocio()->create(['nombre' => 'Grumar', 'direccion' => 'Calle 10', 'barrio' => 'Centro']);
    Gestion::activar($this->negocio);
    Gestion::definirModulos($this->negocio, ['personal', 'sedes']);
    $this->principal = $this->negocio->sedes()->where('principal', true)->first();
    $this->taller = $this->negocio->sedes()->create(['nombre' => 'Taller', 'tipo' => 'fabrica']);

    $turno = ['entrada' => '07:30', 'salida' => '17:30'];
    $this->andres = User::factory()->create(['name' => 'Andrés']);
    $this->negocio->miembros()->attach($this->andres->id, [
        'rol' => 'trabajador', 'activo' => true, 'sede_id' => $this->taller->id, ...array_fill_keys(Negocio::PERMISOS, false),
        'horario' => json_encode(array_fill_keys(['1', '2', '3', '4', '5', '6'], $turno)),
    ]);
    $this->travelTo(Carbon::parse('2026-11-30 07:20')); // lunes
});

function entrarPanelPantalla($test, User $user): void
{
    $test->get('/login')->assertOk();
    AccesosWeb::aprobar(AccesoWeb::latest('id')->first()->codigo, $user);
    $test->getJson('/login/estado')->assertJsonPath('estado', 'listo');
}

/** Abre la pantalla del taller como lo hace el dueño desde el panel y devuelve el token de la cookie. */
function abrirPantallaTaller($test): string
{
    entrarPanelPantalla($test, $test->dueno);
    $r = $test->post('/negocio/trabajadores/pantallas', ['sede_id' => $test->taller->id, 'nombre' => 'Tablet del taller'])
        ->assertRedirect('/pantalla');
    $cookie = $r->getCookie(PantallasSede::COOKIE);
    expect($cookie)->not->toBeNull()->and($cookie->isHttpOnly())->toBeTrue()->and($cookie->getExpiresTime())->toBeGreaterThan(now()->addYear()->getTimestamp());

    return $cookie->getValue();
}

test('al abrir la pantalla se cierra la sesión del panel y el equipo solo ve el código', function () {
    abrirPantallaTaller($this);
    $pantalla = PantallaSede::sole();
    expect($pantalla->sede_id)->toBe($this->taller->id)->and($pantalla->nombre)->toBe('Tablet del taller');

    // El panel ya no está abierto en ese equipo.
    $this->get('/negocio')->assertRedirect();
    // Con la cookie, la pantalla muestra el código; sin ella, que no está activa.
    $this->withCookie(PantallasSede::COOKIE, $pantalla->token_hash)->get('/pantalla')->assertStatus(410)->assertSee('no está activa');
});

test('el código cambia cada ventana y vale el actual y el anterior', function () {
    [$pantalla] = PantallasSede::crear($this->negocio, $this->taller, $this->dueno);
    $qr = PantallasSede::contenidoQr($pantalla);
    expect($qr)->toMatch('/^vitrina-sede:\d+-[0-9A-F]{12}$/')
        ->and(PantallasSede::leer($qr)?->id)->toBe($pantalla->id);

    $this->travel(PantallasSede::VENTANA)->seconds();
    expect(PantallasSede::contenidoQr($pantalla))->not->toBe($qr)
        ->and(PantallasSede::leer($qr)?->id)->toBe($pantalla->id); // el anterior todavía sirve

    $this->travel(PantallasSede::VENTANA * 2)->seconds();
    expect(PantallasSede::leer($qr))->toBeNull()
        ->and(PantallasSede::leer('vitrina-sede:'.$pantalla->id.'-000000000000'))->toBeNull()
        ->and(PantallasSede::leer('otra-cosa'))->toBeNull();

    $pantalla->forceFill(['quitada_at' => now()])->save();
    expect(PantallasSede::leer(PantallasSede::contenidoQr($pantalla)))->toBeNull();
});

test('el trabajador marca escaneando el código y la pantalla lo saluda', function () {
    $token = abrirPantallaTaller($this);
    $estado = $this->withCredentials()->withCookie(PantallasSede::COOKIE, $token)->getJson('/pantalla/estado')->assertOk()
        ->assertJsonPath('ventana', PantallasSede::VENTANA)->assertJsonPath('marcas', [])->json();
    $this->withCookie(PantallasSede::COOKIE, $token)->get('/pantalla')->assertOk()->assertSee('Grumar')->assertSee('Taller');

    // Andrés trabaja en el taller, pero ese día estaba en la principal: la llegada queda donde escaneó.
    $this->negocio->miembros()->updateExistingPivot($this->andres->id, ['sede_id' => $this->principal->id]);
    Sanctum::actingAs($this->andres);
    $this->postJson('/api/llegada-con-codigo', ['codigo' => $estado['qr'], 'accion' => 'llegada'])->assertOk()
        ->assertJsonPath('negocio_id', $this->negocio->id)
        ->assertJsonPath('hoy.estado', 'trabajando')
        ->assertJsonPath('hoy.llegada', '7:20 a. m.');
    $llegada = $this->negocio->llegadas()->sole();
    expect($llegada->origen)->toBe('sede')->and($llegada->sede_id)->toBe($this->taller->id);

    auth()->forgetGuards();
    $this->withCredentials()->withCookie(PantallasSede::COOKIE, $token)->getJson('/pantalla/estado')
        ->assertJsonPath('marcas.0.nombre', 'Andrés')
        ->assertJsonPath('marcas.0.accion', 'llegada')
        ->assertJsonPath('marcas.0.hora', '7:20 a. m.');

    // Un código vencido no sirve.
    $this->travelTo(Carbon::parse('2026-11-30 17:35'));
    Sanctum::actingAs($this->andres);
    $this->postJson('/api/llegada-con-codigo', ['codigo' => $estado['qr'], 'accion' => 'salida'])->assertUnprocessable()
        ->assertJsonPath('errors.codigo.0', 'Ese código ya cambió o no es de una pantalla de Vitrina. Vuelve a escanearlo.');
    $qr = PantallasSede::contenidoQr(PantallaSede::sole());
    $this->postJson('/api/llegada-con-codigo', ['codigo' => $qr, 'accion' => 'salida'])->assertOk()->assertJsonPath('hoy.estado', 'termino');
    expect($llegada->fresh()->salida_origen)->toBe('sede');

    // Alguien que no trabaja en Grumar no puede marcar con su pantalla.
    Sanctum::actingAs(User::factory()->create());
    $this->postJson('/api/llegada-con-codigo', ['codigo' => $qr, 'accion' => 'llegada'])->assertForbidden();
});

test('si la sede pide el código, el botón ya no marca; sin pantallas vuelve a servir', function () {
    [$pantalla] = PantallasSede::crear($this->negocio, $this->taller, $this->dueno);
    $url = '/api/negocios/'.$this->negocio->id.'/mi-llegada';
    Sanctum::actingAs($this->andres);
    $this->getJson($url)->assertJsonPath('hoy.con_codigo', false);

    $this->taller->update(['llegada_con_qr' => true]);
    $this->getJson($url)->assertJsonPath('hoy.con_codigo', true);
    $this->postJson($url)->assertUnprocessable()
        ->assertJsonPath('errors.llegada.0', 'En tu sede se marca con el código de la pantalla: escanéalo desde la app.');

    // Quien no tiene sede fija sigue a la principal, que no lo pide.
    $this->negocio->miembros()->updateExistingPivot($this->andres->id, ['sede_id' => null]);
    $this->getJson($url)->assertJsonPath('hoy.con_codigo', false);
    $this->negocio->miembros()->updateExistingPivot($this->andres->id, ['sede_id' => $this->taller->id]);

    // Si quitan todas las pantallas, nadie se queda sin poder marcar.
    $pantalla->forceFill(['quitada_at' => now()])->save();
    $this->getJson($url)->assertJsonPath('hoy.con_codigo', false);
    $this->postJson($url)->assertOk();
});

test('el dueño ve sus pantallas, elige cómo se marca en cada sede y las quita', function () {
    [$pantalla] = PantallasSede::crear($this->negocio, $this->taller, $this->dueno, 'Tablet del taller');
    entrarPanelPantalla($this, $this->dueno);
    $this->get('/negocio/trabajadores?pestana=llegadas')->assertOk()
        ->assertSee('Pantalla de la sede')->assertSee('Tablet del taller')->assertSee('Todavía no se ha abierto')
        ->assertSee('Abrir la pantalla en este equipo');

    $this->put('/negocio/trabajadores/sedes/'.$this->taller->id.'/codigo', ['pedir' => '1'])->assertRedirect()
        ->assertSessionHas('ok', 'Listo: en Taller la llegada y la salida se marcan escaneando el código de la pantalla.');
    expect($this->taller->fresh()->llegada_con_qr)->toBeTrue();

    $this->delete('/negocio/trabajadores/pantallas/'.$pantalla->id)->assertRedirect()
        ->assertSessionHas('ok', 'Listo: «Tablet del taller» ya no muestra el código. Sin pantallas, todos marcan con el botón de la app.');
    expect($pantalla->fresh()->quitada_at)->not->toBeNull();
});

test('no se quita la pantalla de otro negocio', function () {
    $otroNegocio = User::factory()->create()->negocio()->create(['nombre' => 'Otro', 'direccion' => 'x', 'barrio' => 'y']);
    Gestion::activar($otroNegocio);
    Gestion::definirModulos($otroNegocio, ['personal']);
    [$ajena] = PantallasSede::crear($otroNegocio, $otroNegocio->sedes()->first(), $this->dueno);

    entrarPanelPantalla($this, $this->dueno);
    // La pantalla de otro negocio no se puede quitar desde aquí.
    $this->delete('/negocio/trabajadores/pantallas/'.$ajena->id)->assertNotFound();
    expect($ajena->fresh()->quitada_at)->toBeNull();
});

test('si la cámara no lee el QR, marca escribiendo el código corto de la pantalla', function () {
    [$pantalla] = PantallasSede::crear($this->negocio, $this->taller, $this->dueno);
    $escrito = PantallasSede::codigoEscrito($pantalla);
    expect($escrito)->toMatch('/^[A-HJKMNP-Z2-9]{6}$/');

    // La pantalla lo muestra en dos grupos.
    $token = abrirPantallaTaller($this);
    $otra = PantallaSede::latest('id')->first();
    $this->withCredentials()->withCookie(PantallasSede::COOKIE, $token)->getJson('/pantalla/estado')
        ->assertJsonPath('escrito', substr(PantallasSede::codigoEscrito($otra), 0, 3).' '.substr(PantallasSede::codigoEscrito($otra), 3));

    // Escrito con minúsculas, espacios o guion también sirve; y vale hasta un minuto.
    $this->travel(PantallasSede::VENTANA * 2)->seconds();
    auth()->forgetGuards();
    Sanctum::actingAs($this->andres);
    $conGuion = strtolower(substr($escrito, 0, 3)).'-'.substr($escrito, 3);
    $this->postJson('/api/llegada-con-codigo', ['codigo' => $conGuion, 'accion' => 'llegada'])->assertOk()
        ->assertJsonPath('hoy.estado', 'trabajando');
    $llegada = $this->negocio->llegadas()->sole();
    expect($llegada->origen)->toBe('sede')->and($llegada->sede_id)->toBe($this->taller->id);

    // Uno viejo o inventado no sirve.
    $this->travel(PantallasSede::VENTANA * 3)->seconds();
    $this->postJson('/api/llegada-con-codigo', ['codigo' => $escrito, 'accion' => 'salida'])->assertUnprocessable()
        ->assertJsonPath('errors.codigo.0', 'Ese código no coincide o ya cambió. Escribe el que se ve ahora en la pantalla.');
    $this->postJson('/api/llegada-con-codigo', ['codigo' => 'ABC', 'accion' => 'salida'])->assertUnprocessable();

    // Alguien que no trabaja en Grumar no puede usar el código de su pantalla.
    Sanctum::actingAs(User::factory()->create());
    $this->postJson('/api/llegada-con-codigo', ['codigo' => PantallasSede::codigoEscrito($pantalla), 'accion' => 'llegada'])
        ->assertUnprocessable();
});
