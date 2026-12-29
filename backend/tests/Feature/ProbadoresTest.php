<?php

use App\Models\User;
use App\Support\EliminarCuenta;
use App\Support\Historial;
use App\Support\Probadores;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Spatie\Permission\Models\Role;

// Asistencia de los probadores (App\Support\Probadores, /admin/probadores). Temporal.

beforeEach(function () {
    foreach (['administrador', 'usuario', 'domiciliario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
    $this->travelTo('2026-12-30 15:00:00');
    $this->admin = User::factory()->create(['name' => 'Operadora']);
    $this->admin->assignRole('administrador');
    $this->ana = User::factory()->create(['name' => 'Ana', 'apellidos' => 'Pérez', 'created_at' => '2026-12-28 22:00:00']);
    $this->ana->assignRole('usuario');
});

function sesionDe(User $user, string $creada, ?string $uso = null): void
{
    $user->createToken('api')->accessToken->forceFill(['created_at' => $creada, 'last_used_at' => $uso])->save();
}

/** @return array{estado: string, manual: bool, detalle: string, siguiente: ?string} */
function diaDe(User $user, string $fecha): array
{
    $dia = CarbonImmutable::parse($fecha);

    return Probadores::tabla($dia, $dia)['filas']->first(fn ($f) => $f['persona']->is($user))['celdas'][$fecha];
}

test('solo salen las cuentas reales, y solo las ve el administrador', function () {
    User::factory()->create(['name' => 'Tienda', 'apellidos' => 'Uno - prueba']);
    User::factory()->create(['name' => 'Tienda dos - prueba', 'apellidos' => null]);
    User::factory()->create(['name' => 'Borrada', 'eliminado_at' => now()]);
    User::factory()->create(['name' => 'Beto', 'apellidos' => null]);

    expect(Probadores::enTabla()->pluck('name')->all())->toBe(['Ana', 'Beto']);
    $this->actingAs($this->ana)->get('/admin/probadores')->assertForbidden();
    $this->actingAs($this->admin)->get('/admin/probadores')->assertOk()->assertSee('Ana Pérez')->assertDontSee('Tienda dos')->assertSee('28/12')->assertSee('30/12');
});

test('marca solo a quien hizo algo o abrió la app', function () {
    $beto = User::factory()->create(['name' => 'Beto', 'created_at' => '2026-12-29 08:00:00']);
    sesionDe($this->ana, '2026-12-28 22:00:00', '2026-12-29 23:55:00');
    sesionDe($this->admin, '2026-12-28 22:00:00');
    Probadores::anotarAperturas();
    Probadores::anotarAperturas();
    expect(DB::table('probador_aperturas')->count())->toBe(2);

    expect(diaDe($this->ana, '2026-12-28')['estado'])->toBe('si');
    expect(diaDe($this->ana, '2026-12-29'))->toMatchArray(['estado' => 'si', 'detalle' => 'Abrió la app, sin acciones en el historial']);
    // Hoy no ha terminado: ni ✓ ni ✗.
    expect(diaDe($this->ana, '2026-12-30')['estado'])->toBe('vacio');
    // Lo de la web no es entrar a la app.
    Historial::registrar($this->ana->id, 'negocios', 'Cambió su tienda', 'web');
    expect(diaDe($this->ana, '2026-12-30')['estado'])->toBe('vacio');
    Historial::registrar($this->ana->id, 'pedidos', 'Hizo un pedido', 'app');
    expect(diaDe($this->ana, '2026-12-30'))->toMatchArray(['estado' => 'si', 'detalle' => 'Entró a la app e hizo 1 cosa']);

    expect(diaDe($beto, '2026-12-28'))->toMatchArray(['estado' => 'antes', 'siguiente' => null]);
    expect(diaDe($beto, '2026-12-29')['estado'])->toBe('no');
    // Antes de que se detectara solo, sin señal no se sabe.
    $vieja = User::factory()->create(['name' => 'Vieja', 'created_at' => '2026-12-15 08:00:00']);
    expect(diaDe($vieja, '2026-12-28')['estado'])->toBe('vacio');
});

test('un clic cambia el día y otro lo devuelve a lo automático', function () {
    $marcar = fn (string $fecha, string $marca) => $this->actingAs($this->admin)->postJson('/admin/probadores/marcar', ['usuario' => $this->ana->id, 'fecha' => $fecha, 'marca' => $marca]);

    // Ayer salió ✗ sola: el clic la pasa a ✓ y suma en los totales.
    expect(diaDe($this->ana, '2026-12-29'))->toMatchArray(['estado' => 'no', 'siguiente' => 'si']);
    $marcar('2026-12-29', 'si')->assertOk()->assertJson(['total' => 1, 'delDia' => 1])->assertSee('prob-manual');
    expect(diaDe($this->ana, '2026-12-29'))->toMatchArray(['estado' => 'si', 'manual' => true, 'siguiente' => 'auto']);
    $marcar('2026-12-29', 'auto')->assertOk()->assertJson(['total' => 0, 'delDia' => 0]);
    expect(DB::table('probador_marcas')->count())->toBe(0);

    // Sin datos: ✓, ✗ y otra vez vacío.
    foreach ([['si', 'si', 'no'], ['no', 'no', 'auto'], ['auto', 'vacio', 'si']] as [$marca, $estado, $siguiente]) {
        $marcar('2026-12-30', $marca)->assertOk();
        expect(diaDe($this->ana, '2026-12-30'))->toMatchArray(['estado' => $estado, 'siguiente' => $siguiente]);
    }

    // Mañana todavía no se marca, ni las cuentas que no están en la tabla.
    $marcar('2026-12-31', 'si')->assertSessionHasErrors('fecha');
    $this->postJson('/admin/probadores/marcar', ['usuario' => $this->admin->id, 'fecha' => '2026-12-29', 'marca' => 'si'])->assertNotFound();
    expect(DB::table('admin_acciones')->where('accion', 'admin.probadores.marcar')->count())->toBe(5);
});

test('una ✗ puesta antes de que entrara se cae sola; una corrección se queda', function () {
    Probadores::marcar($this->ana, CarbonImmutable::today(), 'no');
    expect(diaDe($this->ana, '2026-12-30')['estado'])->toBe('no');
    $this->travel(2)->hours();
    Historial::registrar($this->ana->id, 'pedidos', 'Hizo un pedido', 'app');
    expect(diaDe($this->ana, '2026-12-30'))->toMatchArray(['estado' => 'si', 'manual' => false]);

    $this->travel(5)->minutes();
    Probadores::marcar($this->ana, CarbonImmutable::today(), 'no');
    $this->travel(5)->minutes();
    Historial::registrar($this->ana->id, 'pedidos', 'Hizo otro pedido', 'app');
    expect(diaDe($this->ana, '2026-12-30'))->toMatchArray(['estado' => 'no', 'manual' => true, 'siguiente' => 'auto']);
});

test('se quita de la tabla y vuelve, y al eliminar la cuenta no queda nada', function () {
    $this->actingAs($this->admin)->post("/admin/probadores/{$this->ana->id}/quitar")->assertSessionHas('ok');
    expect(Probadores::enTabla()->count())->toBe(0);
    $this->get('/admin/probadores')->assertSee('Fuera de la tabla (1)')->assertSee('Volver a poner');
    $this->post("/admin/probadores/{$this->ana->id}/volver")->assertSessionHas('ok');
    expect(Probadores::enTabla()->count())->toBe(1);

    Notification::fake();
    sesionDe($this->ana, '2026-12-28 22:00:00');
    Probadores::anotarAperturas();
    Probadores::marcar($this->ana, CarbonImmutable::today(), 'si');
    EliminarCuenta::ejecutar($this->ana);
    expect(DB::table('probador_aperturas')->count() + DB::table('probador_marcas')->count())->toBe(0);
});

test('el rango de fechas llega hasta hoy y no pasa de un mes', function () {
    $this->actingAs($this->admin)->get('/admin/probadores?desde=2026-10-01')->assertOk()->assertSee('30/11')->assertDontSee('29/11');
    $this->get('/admin/probadores?hasta=2027-01-05')->assertSessionHasErrors('hasta');
    // Desde después de hasta: se ve solo ese día.
    $this->get('/admin/probadores?desde=2026-12-30&hasta=2026-12-28')->assertOk()->assertSee('28/12')->assertDontSee('30/12</th>', false);
});
