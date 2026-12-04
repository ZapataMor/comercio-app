<?php

use App\Models\Cita;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\PedidoReporte;
use App\Models\Resena;
use App\Models\TareaTrabajo;
use App\Models\User;
use Database\Seeders\GrumarPanelDemoSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Support\Facades\Notification;

// Datos de prueba del panel web de Grumar: pedidos, citas y tareas que se
// pueden volver a sembrar sin duplicar ni tocar lo demás del negocio.

beforeEach(function () {
    Notification::fake();
    // Los clientes de prueba llevan el rol de usuario.
    $this->seed(RoleSeeder::class);
    $this->dueno = User::factory()->create(['name' => 'Ismael']);
    $this->negocio = $this->dueno->negocio()->create(['nombre' => 'Grumar', 'direccion' => 'Calle 10', 'barrio' => 'Centro']);
    $this->negocio->productos()->create(['nombre' => 'Reja en hierro', 'precio' => 180000]);
    $this->negocio->productos()->create(['nombre' => 'Puerta metálica', 'precio' => 450000]);
    $this->negocio->servicios()->create(['nombre' => 'Visita para tomar medidas', 'descripcion' => 'En la casa del cliente', 'precio' => 0, 'duracion_minutos' => 30]);
    foreach (['Ayudante', 'Soldador'] as $nombre) {
        $t = User::factory()->create(['name' => $nombre]);
        $this->negocio->miembros()->attach($t->id, ['rol' => 'trabajador', 'activo' => true]);
    }
});

test('siembra pedidos de la semana, citas próximas y tareas hechas, y se puede repetir sin duplicar', function () {
    // Algo que ya tenía Grumar y que el seeder no debe tocar.
    $ajeno = Pedido::create([
        'negocio_id' => $this->negocio->id, 'user_id' => User::factory()->create()->id, 'estado' => 'entregado', 'metodo_pago' => 'efectivo',
        'subtotal' => 1000, 'costo_domicilio' => 0, 'total' => 1000, 'direccion_entrega' => 'Calle 1', 'telefono_contacto' => '3000000000',
    ]);
    $propia = $this->negocio->tareas()->create(['user_id' => $this->dueno->id, 'titulo' => 'Pagar el arriendo']);

    foreach ([1, 2] as $vez) {
        $this->seed(GrumarPanelDemoSeeder::class);

        $pedidos = Pedido::where('negocio_id', $this->negocio->id)->where('id', '!=', $ajeno->id)->get();
        expect($pedidos)->toHaveCount(36)
            // Más de 30: hay página 2. Hoy hay en curso; hay entregados y cancelados.
            ->and($pedidos->filter(fn ($p) => $p->created_at->isToday())->pluck('estado')->every(fn ($e) => in_array($e, Pedido::EN_CURSO, true)))->toBeTrue()
            ->and($pedidos->where('estado', 'entregado')->count())->toBeGreaterThan(20)
            ->and($pedidos->where('estado', 'cancelado')->count())->toBeGreaterThan(0)
            ->and($pedidos->every(fn ($p) => $p->items()->exists() && (float) $p->total === (float) $p->subtotal + 5000))->toBeTrue();

        $citas = Cita::where('negocio_id', $this->negocio->id)->get();
        expect($citas->filter(fn ($c) => $c->inicio->gte(today())))->toHaveCount(36)
            ->and($citas->pluck('profesional_id')->unique())->toHaveCount(3)
            ->and(TareaTrabajo::where('negocio_id', $this->negocio->id)->where('estado', 'hecha')->count())->toBe(6)
            ->and(TareaTrabajo::where('negocio_id', $this->negocio->id)->whereNotNull('pedido_id')->count())->toBe(1);

        // Reseñas de la tienda (una por pedido entregado) y de sus productos: más de 30.
        $entregados = $pedidos->where('estado', 'entregado')->pluck('id');
        $resenas = Resena::where('negocio_id', $this->negocio->id)->get();
        expect($resenas->whereNull('producto_id')->pluck('pedido_id')->sort()->values()->all())->toBe($entregados->sort()->values()->all())
            ->and($resenas->count())->toBeGreaterThan(30)
            // El promedio de la tienda se cuenta con las reseñas que hay, no con las de la vez anterior.
            ->and($this->negocio->fresh()->resenas_total)->toBe($entregados->count())
            ->and((float) $this->negocio->fresh()->resenas_promedio)->toBe(round((float) $resenas->whereNull('producto_id')->avg('estrellas'), 1));

        // Para el administrador: un reporte por pedido terminado, más de 20 pendientes y 8 atendidos.
        $reportes = PedidoReporte::whereIn('pedido_id', $pedidos->pluck('id'))->get();
        expect($reportes)->toHaveCount($pedidos->reject(fn ($p) => in_array($p->estado, Pedido::EN_CURSO, true))->count())
            ->and($reportes->whereNull('resuelto_at')->count())->toBeGreaterThan(20)
            ->and($reportes->whereNotNull('resuelto_at')->count())->toBe(8)
            // Seis reseñas reportadas, nunca por su autor.
            ->and(Resena::reportadas()->count())->toBe(6)
            ->and(Resena::reportadas()->with('reportes')->get()->every(fn ($r) => $r->reportes->doesntContain('user_id', $r->user_id)))->toBeTrue();
    }

    expect(Pedido::find($ajeno->id))->not->toBeNull()->and(TareaTrabajo::find($propia->id))->not->toBeNull();
});

test('sin Grumar no siembra nada', function () {
    Negocio::query()->update(['nombre' => 'Otro']);
    $this->seed(GrumarPanelDemoSeeder::class);
    expect(Pedido::count())->toBe(0)->and(Cita::count())->toBe(0);
});
