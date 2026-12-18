<?php

use App\Http\Controllers\Api\VisitaNegocioController;
use App\Models\Negocio;
use App\Models\NegocioVisita;
use App\Models\User;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->dueno = User::factory()->create();
    $this->negocio = $this->dueno->negocio()->create(['nombre' => 'Tienda']);
    $this->url = '/api/negocios/'.$this->negocio->id;
});

test('cada entrada cuenta una visita y las personas distintas se cuentan una vez', function () {
    [$ana, $beto] = User::factory()->count(2)->create();

    Sanctum::actingAs($ana);
    $this->postJson($this->url.'/visita')->assertCreated()->assertJsonPath('contada', true);
    // Volver enseguida (ir al carrito y regresar) no infla el número.
    $this->postJson($this->url.'/visita')->assertOk()->assertJsonPath('contada', false);

    $this->travel(VisitaNegocioController::MINUTOS_ENTRE_VISITAS + 1)->minutes();
    $this->postJson($this->url.'/visita')->assertCreated();

    Sanctum::actingAs($beto);
    $this->postJson($this->url.'/visita')->assertCreated();

    Sanctum::actingAs($this->dueno);
    $this->getJson($this->url.'/visitas')->assertOk()
        ->assertJsonPath('visitas.total', ['visitas' => 3, 'personas' => 2])
        ->assertJsonPath('visitas.hoy.visitas', 3);
});

test('el equipo del negocio mirando su tienda no suma visitas', function () {
    $empleado = User::factory()->create();
    $this->negocio->miembros()->attach($empleado->id, ['rol' => 'trabajador', 'activo' => true]);

    foreach ([$this->dueno, $empleado] as $miembro) {
        Sanctum::actingAs($miembro);
        $this->postJson($this->url.'/visita')->assertOk()->assertJsonPath('contada', false);
    }

    expect(NegocioVisita::count())->toBe(0);
});

test('hoy, semana y mes solo cuentan las visitas de ese periodo', function () {
    $cliente = User::factory()->create();
    foreach ([0, 3, 20, 60] as $dias) {
        NegocioVisita::create(['negocio_id' => $this->negocio->id, 'user_id' => $cliente->id])
            ->forceFill(['created_at' => now()->subDays($dias)])->save();
    }

    Sanctum::actingAs($this->dueno);
    $this->getJson($this->url.'/visitas')->assertOk()
        ->assertJsonPath('visitas.hoy', ['visitas' => 1, 'personas' => 1])
        ->assertJsonPath('visitas.semana.visitas', 2)
        ->assertJsonPath('visitas.mes.visitas', 3)
        ->assertJsonPath('visitas.total.visitas', 4);
});

test('solo el administrador del negocio ve las visitas', function () {
    $empleado = User::factory()->create();
    $this->negocio->miembros()->attach($empleado->id, [
        'rol' => 'trabajador', 'activo' => true, ...array_fill_keys(Negocio::PERMISOS, false),
    ]);

    Sanctum::actingAs(User::factory()->create());
    $this->getJson($this->url.'/visitas')->assertForbidden();

    Sanctum::actingAs($empleado);
    $this->getJson($this->url.'/visitas')->assertForbidden();

    $this->negocio->miembros()->updateExistingPivot($empleado->id, ['administrador' => true]);
    $this->getJson($this->url.'/visitas')->assertOk();
});

test('no se registran visitas a un negocio desactivado', function () {
    $this->negocio->forceFill(['desactivado_at' => now()])->save();
    Sanctum::actingAs(User::factory()->create());
    $this->postJson($this->url.'/visita')->assertNotFound();
});

test('actividad diaria por negocio y fecha de entrega en las últimas 52 semanas', function () {
    $this->travelTo(now()->setDate(2026, 1, 1)->setTime(12, 0));
    $cliente = User::factory()->create();
    $otro = User::factory()->create()->negocio()->create(['nombre' => 'Otro']);
    $inicio = today()->startOfWeek(1)->subWeeks(51);
    foreach ([$inicio, $inicio->copy()->subSecond(), now(), now()] as $fecha) {
        NegocioVisita::create(['negocio_id' => $this->negocio->id, 'user_id' => $cliente->id])
            ->forceFill(['created_at' => $fecha])->save();
    }
    NegocioVisita::create(['negocio_id' => $otro->id, 'user_id' => $cliente->id]);
    foreach ([
        [$this->negocio, 'entregado', today()->subSecond()],
        [$this->negocio, 'entregado', now()],
        [$this->negocio, 'entregado', now()],
        [$this->negocio, 'entregado', $inicio->copy()->subSecond()],
        [$this->negocio, 'pendiente', null],
        [$this->negocio, 'cancelado', null],
        [$otro, 'entregado', now()],
    ] as [$negocio, $estado, $fecha]) {
        $negocio->pedidos()->create([
            'user_id' => $cliente->id, 'estado' => $estado, 'entregado_at' => $fecha,
            'metodo_pago' => 'efectivo', 'subtotal' => 6000, 'costo_domicilio' => 0,
            'total' => 6000, 'direccion_entrega' => 'Calle 1', 'telefono_contacto' => '300',
        ]);
    }

    Sanctum::actingAs($this->dueno);
    $actividad = $this->getJson($this->url.'/visitas')->assertOk()->json('visitas.actividad');
    expect($actividad['inicio'])->toBe($inicio->toDateString())
        ->and($actividad['hoy'])->toBe('2026-01-01')
        ->and($actividad['ventas'])->toEqual(['2025-12-31' => 1, '2026-01-01' => 2])
        ->and($actividad['vistas'])->toEqual([$inicio->toDateString() => 1, '2026-01-01' => 2]);
});
