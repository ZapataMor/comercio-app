<?php

use App\Gestion\AccesosWeb;
use App\Gestion\Gestion;
use App\Models\AccesoWeb;
use App\Models\Pedido;
use App\Models\User;
use App\Support\EliminarCuenta;
use App\Support\Historial;
use App\Support\Telefono\EnviadorCodigos;
use App\Support\Telefono\EnviadorLog;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

// Historial del panel web (App\Support\Historial): inicios de sesión y acciones de los usuarios.

beforeEach(function () {
    foreach (['administrador', 'usuario', 'domiciliario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
    Notification::fake();
    $this->app->instance(EnviadorCodigos::class, new EnviadorLog);
    $this->admin = User::factory()->create(['name' => 'Operadora', 'username' => 'operadora', 'password' => 'secreta99']);
    $this->admin->assignRole('administrador');
    $this->ana = User::factory()->conClave()->create(['name' => 'Ana', 'apellidos' => 'Pérez', 'telefono' => '3001234567', 'email' => null]);
    $this->ana->forceFill(['telefono_verificado_at' => now()])->save();
    $this->ana->assignRole('usuario');
});

/** @return list<string> */
function textosHistorial(?User $user = null): array
{
    return DB::table('historial')->when($user, fn ($q) => $q->where('user_id', $user->id))->orderBy('id')->pluck('texto')->all();
}

test('toda ruta que cambia datos dice qué deja en el historial', function () {
    $acciones = Historial::acciones();
    $faltan = collect(Route::getRoutes()->getRoutes())
        ->filter(fn ($ruta) => array_diff($ruta->methods(), ['GET', 'HEAD', 'OPTIONS']))
        // El panel del administrador tiene su propio registro (AdminWeb, admin_acciones).
        ->reject(fn ($ruta) => str_starts_with($ruta->uri(), 'admin/') || $ruta->uri() === 'admin')
        ->map(fn ($ruta) => $ruta->getActionName())
        ->filter(fn ($accion) => str_starts_with($accion, 'App\\Http\\Controllers\\'))
        ->reject(fn ($accion) => array_key_exists($accion, $acciones))
        ->values()->all();

    // Si falla: agrega la acción a Historial::acciones() (null si no es algo que haga la persona).
    expect($faltan)->toBe([]);

    // Y cada entrada apunta a un tipo, un controlador y un parámetro que existen.
    $parametros = [];
    foreach (Route::getRoutes()->getRoutes() as $ruta) {
        $parametros[$ruta->getActionName()] = array_merge($parametros[$ruta->getActionName()] ?? [], $ruta->parameterNames());
    }
    foreach ($acciones as $accion => $entrada) {
        expect($parametros)->toHaveKey($accion);
        if ($entrada) {
            expect(Historial::GRUPOS)->toHaveKey($entrada[0]);
        }
        if (is_array($entrada[2] ?? null)) {
            [$modelo, $parametro, $columna] = $entrada[2];
            expect($parametros[$accion])->toContain($parametro);
            expect(Schema::hasColumn((new $modelo)->getTable(), $columna))->toBeTrue("$accion: $columna");
        }
    }
});

test('anota la entrada a la app solo cuando de verdad entró, y la salida', function () {
    $this->postJson('/api/login', ['telefono' => '3001234567', 'pin' => '1111'])->assertStatus(422);
    $codigo = $this->postJson('/api/login', ['telefono' => '3001234567', 'pin' => '2468'])->assertOk()->json('codigo_prueba');
    // Falta el código: todavía no ha entrado.
    expect(textosHistorial())->toBe([]);

    $sesion = $this->postJson('/api/login/codigo', ['telefono' => '3001234567', 'pin' => '2468', 'codigo' => $codigo, 'nombre_dispositivo' => 'Samsung A15'])->assertOk();
    $this->postJson('/api/login', ['dispositivo' => $sesion->json('dispositivo'), 'pin' => '2468'])->assertOk();
    $this->withToken($sesion->json('token'))->postJson('/api/logout')->assertOk();

    expect(textosHistorial($this->ana))->toBe(['Inició sesión en la app en un teléfono nuevo', 'Inició sesión en la app', 'Cerró sesión en la app']);
    $this->assertDatabaseHas('historial', ['user_id' => $this->ana->id, 'grupo' => 'sesion', 'origen' => 'app', 'dispositivo' => 'Samsung A15']);
    // Ni la clave, ni el código, ni el celular.
    expect(DB::table('historial')->get()->toJson())->not->toContain('2468')->not->toContain($codigo)->not->toContain('3001234567');
});

test('anota la entrada del administrador y de un negocio a la web', function () {
    $this->post('/login', ['username' => 'operadora', 'password' => 'mala'])->assertSessionHasErrors();
    $this->post('/login', ['username' => 'operadora', 'password' => 'secreta99'])->assertRedirect('/admin');
    $this->post('/logout');
    expect(textosHistorial($this->admin))->toBe(['Inició sesión en la web con usuario y contraseña', 'Cerró sesión en la web']);

    $negocio = $this->ana->negocio()->create(['nombre' => 'Tienda Sol']);
    Gestion::activar($negocio);
    $this->get('/login')->assertOk();
    AccesosWeb::aprobar(AccesoWeb::latest('id')->first()->codigo, $this->ana);
    $this->getJson('/login/estado')->assertJsonPath('estado', 'listo');
    // En el panel: lo que sale bien queda; un formulario con errores, no.
    $this->post('/negocio/catalogo/servicios', ['nombre' => ''])->assertSessionHasErrors();
    $this->post('/negocio/sedes', ['nombre' => 'Sede Norte', 'tipo' => 'nada'])->assertSessionHasErrors();
    $this->post('/negocio/salir');

    expect(textosHistorial($this->ana))->toBe(['Inició sesión en la web con el código QR', 'Cerró sesión en la web']);
});

test('anota crear, abrir y eliminar un negocio, con su nombre', function () {
    Sanctum::actingAs($this->ana);
    $id = $this->postJson('/api/negocios', ['nombre' => 'Donde Ana', 'direccion' => 'Calle 1 #10-20', 'categorias' => ['Restaurante'], 'barrio' => 'Centro'])
        ->assertCreated()->json('negocio.id');
    $this->putJson("/api/negocios/{$id}", ['activo' => true])->assertOk();
    $this->postJson("/api/negocios/{$id}/productos", ['nombre' => ''])->assertStatus(422);
    $this->deleteJson("/api/negocios/{$id}")->assertOk();

    expect(textosHistorial($this->ana))->toBe(['Creó el negocio «Donde Ana»', 'Abrió el negocio «Donde Ana»', 'Eliminó el negocio «Donde Ana»']);
    expect(DB::table('historial')->pluck('negocio_id')->unique()->all())->toBe([$id]);
});

test('anota el pedido una sola vez aunque la app lo reintente, y lo que hace el negocio con él', function () {
    $dueno = User::factory()->create(['name' => 'Beto']);
    $negocio = $dueno->negocio()->create(['nombre' => 'Panadería', 'activo' => true, 'tiempo_preparacion' => 20, 'direccion' => 'Calle 3 #4-5', 'barrio' => 'Centro']);
    $producto = $negocio->productos()->create(['nombre' => 'Pan', 'precio' => 5000, 'disponible' => true]);
    $cuerpo = ['negocio_id' => $negocio->id, 'items' => [['producto_id' => $producto->id, 'cantidad' => 1]],
        'metodo_pago' => 'efectivo', 'telefono_contacto' => '3001234567', 'clave_intento' => 'intento-0001', ...direccionPedidoPrueba($this->ana)];

    Sanctum::actingAs($this->ana);
    $id = $this->postJson('/api/pedidos', $cuerpo)->assertCreated()->json('id');
    $this->postJson('/api/pedidos', $cuerpo)->assertCreated()->assertJsonPath('id', $id);
    $codigo = Pedido::find($id)->codigo;
    Sanctum::actingAs($dueno);
    $this->putJson("/api/negocios/{$negocio->id}/pedidos/{$id}/aceptar", ['minutos' => 20])->assertOk();

    expect(textosHistorial($this->ana))->toBe(["Hizo el pedido {$codigo}"])
        ->and(textosHistorial($dueno))->toBe(["Aceptó el pedido {$codigo}"]);
    expect(DB::table('historial')->pluck('negocio_id')->all())->toBe([$negocio->id, $negocio->id]);
});

test('el administrador lo ve en la web, lo busca y lo filtra', function () {
    $negocio = $this->ana->negocio()->create(['nombre' => 'Tienda Sol']);
    Historial::registrar($this->ana->id, 'sesion', 'Inició sesión en la app', 'app', null, 'Samsung A15');
    Historial::registrar($this->ana->id, 'negocios', 'Creó el negocio «Tienda Sol»', 'app', $negocio->id);
    Historial::registrar($this->admin->id, 'sesion', 'Inició sesión en la web', 'web');
    DB::table('historial')->where('user_id', $this->admin->id)->update(['created_at' => now()->subDays(3)]);

    $this->get('/admin/historial')->assertRedirect('/login');
    $this->actingAs($this->ana)->get('/admin/historial')->assertForbidden();
    // Otro navegador: la sesión queda atada a la contraseña de quien entró.
    $this->flushSession();

    $this->actingAs($this->admin)->get('/admin/historial')->assertOk()
        ->assertSee('3 registros')->assertSee('Samsung A15')->assertSee('Ana Pérez')->assertSee('Creó el negocio «Tienda Sol»')
        ->assertSee('Secciones de Historial', false);
    $ver = fn (string $consulta) => $this->get('/admin/historial?parcial=resultados&'.$consulta)->assertOk()->assertHeader('X-Parcial', 'resultados');
    $ver('grupo=sesion')->assertSee('2 registros')->assertDontSee('Creó el negocio');
    $ver('grupo=sesion&origen=app')->assertSee('1 registro');
    $ver('buscar='.urlencode('Ana Creó'))->assertSee('1 registro')->assertSee('Creó el negocio');
    $ver('desde='.now()->format('Y-m-d'))->assertSee('2 registros');
    $ver('hasta='.now()->subDay()->format('Y-m-d'))->assertSee('1 registro')->assertSee('Operadora');
    $ver('usuario='.$this->ana->id)->assertSee('2 registros');
    $ver('buscar=nadie')->assertSee('coincide con estos filtros');
    $this->get('/admin/usuarios/'.$this->ana->id)->assertSee('/admin/historial?usuario='.$this->ana->id, false);
});

test('se borra lo de hace más de un año y lo de quien elimina su cuenta', function () {
    Historial::registrar($this->ana->id, 'sesion', 'Viejo', 'app');
    DB::table('historial')->update(['created_at' => now()->subMonths(Historial::MESES)->subDay()]);
    Historial::registrar($this->ana->id, 'sesion', 'Reciente', 'app');
    $this->artisan('historial:limpiar')->assertSuccessful();
    expect(textosHistorial())->toBe(['Reciente']);

    EliminarCuenta::ejecutar($this->ana);
    expect(textosHistorial())->toBe([]);
});
