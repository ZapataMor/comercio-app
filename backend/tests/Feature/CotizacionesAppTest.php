<?php

use App\Gestion\AccesosWeb;
use App\Gestion\Gestion;
use App\Events\CambioEnVivo;
use App\Models\AccesoWeb;
use App\Models\Cotizacion;
use App\Models\Negocio;
use App\Models\User;
use App\Notifications\CotizacionRecibida;
use App\Notifications\CotizacionRespondida;
use App\Support\EnVivo;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;

/*
 * Parte 5 de Pedidos a la medida: el cliente ve en la app las cotizaciones que
 * le mandan a su celular verificado, las aprueba (nace el trabajo) o las
 * rechaza, y sigue cómo va el trabajo. El negocio lo ve en el panel.
 */
beforeEach(function () {
    Carbon::setTestNow('2026-12-10 09:00:00');
    Notification::fake();
    config(['firebase.projects.app.credentials' => 'fake.json']);
    $this->dueno = User::factory()->create(['name' => 'Ismael']);
    $this->negocio = $this->dueno->negocio()->create(['nombre' => 'Latonería', 'direccion' => 'Calle 17', 'barrio' => 'Centro']);
    Gestion::activar($this->negocio);
    Gestion::definirModulos($this->negocio, ['medida']);
    $this->cliente = User::factory()->create(['name' => 'Jorge', 'telefono' => '3109876543', 'telefono_verificado_at' => now()]);
});

afterEach(fn () => Carbon::setTestNow());

function entrarPanelApp($test, User $user): void
{
    // Sanctum::actingAs deja la app como guardia por defecto: se vuelve a la web.
    auth()->shouldUse('web');
    if (auth()->check()) {
        $test->post('/negocio/salir');
    }
    auth()->forgetGuards();
    $test->get('/login')->assertOk();
    AccesosWeb::aprobar(AccesoWeb::latest('id')->first()->codigo, $user);
    $test->getJson('/login/estado')->assertJsonPath('estado', 'listo');
}

/** Crea (y si se pide, envía) una cotización desde el panel. */
function cotizacionPanel($test, string $titulo, ?string $celular = '3109876543', bool $enviar = true, array $extra = []): Cotizacion
{
    $test->post('/negocio/cotizaciones', array_merge([
        '_cotizacion' => 'nueva', 'cliente_nombre' => 'Jorge Mendoza', 'cliente_telefono' => $celular, 'titulo' => $titulo,
        'lineas' => [['descripcion' => 'Lámina', 'cantidad' => '2', 'precio' => '150000'], ['descripcion' => 'Instalación', 'cantidad' => '1', 'precio' => '80000']],
        'valida_hasta' => '2026-12-20',
    ], $extra))->assertSessionHasNoErrors();
    $c = Cotizacion::latest('id')->first();
    if ($enviar) {
        $test->post("/negocio/cotizaciones/{$c->id}/estado", ['accion' => 'enviar'])->assertSessionHas('ok');
    }

    return $c->fresh();
}

test('al enviarla le llega a la app del cliente con su celular verificado; sin cuenta, no', function () {
    entrarPanelApp($this, $this->dueno);
    $porton = cotizacionPanel($this, 'Portón');
    expect(session('ok'))->toContain('le llegó a la app de Jorge Mendoza');
    Notification::assertSentTo($this->cliente, CotizacionRecibida::class, fn ($n) => $n->cotizacion->is($porton));

    cotizacionPanel($this, 'Reja', '3001112233');
    expect(session('ok'))->toContain('ese celular no tiene cuenta en Vitrina');
    cotizacionPanel($this, 'Borrador', enviar: false);

    // El panel muestra que le llegó y si ya la abrió.
    $this->get('/negocio/cotizaciones')->assertSee('En su app, sin ver');

    Sanctum::actingAs($this->cliente);
    $this->getJson('/api/mis-cotizaciones')->assertOk()
        ->assertJsonCount(1, 'cotizaciones')
        ->assertJsonPath('cotizaciones.0.codigo', 'COT-0001')
        ->assertJsonPath('cotizaciones.0.total', 380000)
        ->assertJsonPath('cotizaciones.0.puede_responder', true)
        ->assertJsonPath('cotizaciones.0.negocio.nombre', 'Latonería');

    $this->getJson("/api/mis-cotizaciones/{$porton->id}")->assertOk()
        ->assertJsonPath('cotizacion.lineas.0.subtotal', 300000)
        ->assertJsonPath('cotizacion.garantia_texto', '12 meses');
    expect($porton->fresh()->vista_cliente_at)->not->toBeNull();

    // Otra persona (o el mismo celular sin verificar) no la ve.
    $otro = User::factory()->create(['telefono' => '3205554433', 'telefono_verificado_at' => now()]);
    Sanctum::actingAs($otro);
    $this->getJson('/api/mis-cotizaciones')->assertJsonCount(0, 'cotizaciones');
    $this->getJson("/api/mis-cotizaciones/{$porton->id}")->assertNotFound();
    $this->postJson("/api/mis-cotizaciones/{$porton->id}/aprobar")->assertNotFound();
});

test('aprobarla desde la app la vuelve trabajo, avisa al equipo y el panel lo muestra', function () {
    $cotizador = User::factory()->create(['name' => 'Óscar']);
    $vendedor = User::factory()->create(['name' => 'Luis']);
    foreach ([$cotizador, $vendedor] as $m) {
        $this->negocio->miembros()->attach($m->id, ['rol' => 'trabajador', 'activo' => true, ...array_fill_keys(Negocio::PERMISOS, false)]);
    }
    Gestion::guardarPermisos($this->negocio, $cotizador, ['medida.cotizar']);
    entrarPanelApp($this, $this->dueno);
    $porton = cotizacionPanel($this, 'Portón');

    Sanctum::actingAs($this->cliente);
    EnVivo::olvidar();
    Event::fake([CambioEnVivo::class]);
    $this->postJson("/api/mis-cotizaciones/{$porton->id}/aprobar")->assertOk()
        ->assertJsonPath('cotizacion.estado', 'aprobada')
        ->assertJsonPath('cotizacion.trabajo.estado', 'por_empezar')
        ->assertJsonPath('cotizacion.respondida_en_app', true);
    $porton->refresh();
    expect($porton->estado)->toBe('aprobada')->and($porton->trabajo_estado)->toBe('por_empezar')->and($porton->respondida_por)->toBe($this->cliente->id);
    Notification::assertSentTo([$this->dueno, $cotizador], CotizacionRespondida::class);
    Notification::assertNotSentTo($vendedor, CotizacionRespondida::class);
    // En vivo: el panel del negocio y la app del cliente se actualizan solos.
    $emitido = fn (string $tema, string $canal) => Event::dispatched(CambioEnVivo::class, fn ($e) => $e->tema === $tema && in_array($canal, $e->canales, true))->isNotEmpty();
    expect($emitido('medida', 'negocio.'.$this->negocio->id))->toBeTrue()
        ->and($emitido('cotizaciones', 'usuario.'.$this->cliente->id))->toBeTrue();

    // Ya respondida: no se puede otra vez.
    $this->postJson("/api/mis-cotizaciones/{$porton->id}/rechazar")->assertUnprocessable()->assertJsonValidationErrors('cotizacion');

    entrarPanelApp($this, $this->dueno);
    $this->get('/negocio/cotizaciones')->assertSee('Aprobada en la app');
    $this->get('/negocio/trabajos')->assertSee('Portón');

    // Cuando el negocio lo marca listo y lo entrega, al cliente le llega el aviso y lo ve en la app.
    $this->post("/negocio/trabajos/{$porton->id}/estado", ['accion' => 'listo']);
    $this->post("/negocio/trabajos/{$porton->id}/estado", ['accion' => 'entregar']);
    Notification::assertSentToTimes($this->cliente, CotizacionRecibida::class, 3);
    Sanctum::actingAs($this->cliente);
    $this->getJson('/api/mis-cotizaciones')->assertJsonPath('cotizaciones.0.trabajo.estado', 'entregado')
        ->assertJsonPath('cotizaciones.0.trabajo.garantia_hasta', '2027-12-10')
        ->assertJsonPath('cotizaciones.0.trabajo.en_garantia', true);
});

test('rechazarla con o sin motivo; vencida o en borrador no se responde', function () {
    entrarPanelApp($this, $this->dueno);
    $porton = cotizacionPanel($this, 'Portón');
    $reja = cotizacionPanel($this, 'Reja');
    $vieja = cotizacionPanel($this, 'Vieja');
    $vieja->forceFill(['valida_hasta' => '2026-12-01'])->save();

    Sanctum::actingAs($this->cliente);
    $this->postJson("/api/mis-cotizaciones/{$porton->id}/rechazar", ['motivo' => 'Me pareció cara.'])->assertOk()
        ->assertJsonPath('cotizacion.estado', 'rechazada')->assertJsonPath('cotizacion.motivo_rechazo', 'Me pareció cara.');
    $this->postJson("/api/mis-cotizaciones/{$reja->id}/rechazar")->assertOk();
    expect($reja->fresh()->motivo_rechazo)->toBe('El cliente no la aceptó (respondió desde la app).');

    $this->getJson("/api/mis-cotizaciones/{$vieja->id}")->assertJsonPath('cotizacion.estado', 'vencida')->assertJsonPath('cotizacion.puede_responder', false);
    $this->postJson("/api/mis-cotizaciones/{$vieja->id}/aprobar")->assertUnprocessable()
        ->assertJsonPath('errors.cotizacion.0', 'Esta cotización ya venció. Pídele al negocio que te la actualice.');

    // Si el negocio la devuelve a borrador para corregirla, desaparece de la app hasta que la reenvíe.
    entrarPanelApp($this, $this->dueno);
    $this->post("/negocio/cotizaciones/{$vieja->id}/estado", ['accion' => 'borrador']);
    $this->get('/negocio/cotizaciones')->assertSee('Rechazada en la app');
    Sanctum::actingAs($this->cliente);
    $this->getJson("/api/mis-cotizaciones/{$vieja->id}")->assertNotFound();
});

test('si el negocio apaga Pedidos a la medida, el cliente deja de verlas', function () {
    entrarPanelApp($this, $this->dueno);
    cotizacionPanel($this, 'Portón');
    Gestion::definirModulos($this->negocio, []);

    Sanctum::actingAs($this->cliente);
    $this->getJson('/api/mis-cotizaciones')->assertJsonCount(0, 'cotizaciones');
});
