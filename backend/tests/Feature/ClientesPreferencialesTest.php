<?php

use App\Gestion\AccesosWeb;
use App\Gestion\ClientesPreferenciales;
use App\Gestion\Gestion;
use App\Models\AccesoWeb;
use App\Models\ClienteNegocio;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\User;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

beforeEach(function () {
    foreach (['administrador', 'usuario', 'domiciliario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
    config(['firebase.projects.app.credentials' => 'fake.json']);
    Notification::fake();
    $horario = collect(['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'])->mapWithKeys(fn ($d) => [$d => ['abre' => '00:00', 'cierra' => '23:59']])->all();

    $this->dueno = User::factory()->create(['name' => 'Ismael']);
    $this->negocio = $this->dueno->negocio()->create(['nombre' => 'Grumar', 'activo' => true, 'horario' => $horario, 'aprobado_at' => now()]);
    Gestion::activar($this->negocio);
    Gestion::definirModulos($this->negocio, ['clientes']);
    $this->reja = $this->negocio->productos()->create(['nombre' => 'Reja', 'precio' => 100000, 'tipo_venta' => 'cantidad', 'unidad_medida' => 'unidad', 'disponible' => true]);

    // Otra tienda, sin el módulo: ahí el cliente paga normal.
    $this->otro = User::factory()->create();
    $this->tienda = $this->otro->negocio()->create(['nombre' => 'Ferretería', 'activo' => true, 'horario' => $horario, 'aprobado_at' => now()]);
    $this->tornillo = $this->tienda->productos()->create(['nombre' => 'Tornillo', 'precio' => 1000, 'tipo_venta' => 'cantidad', 'unidad_medida' => 'unidad', 'disponible' => true]);

    $this->cliente = User::factory()->create(['name' => 'Constructora Díaz', 'telefono' => '3015550000']);
    $this->cliente->syncRoles(User::rolesDelTipo('usuario'));
});

function entrarPanelClientes($test, User $user): void
{
    $test->get('/login')->assertOk();
    AccesosWeb::aprobar(AccesoWeb::latest('id')->first()->codigo, $user);
    $test->getJson('/login/estado')->assertJsonPath('estado', 'listo');
}

function pedirEn($test, Negocio $negocio, $producto, int $cantidad = 2)
{
    return $test->postJson('/api/pedidos', [
        'negocio_id' => $negocio->id,
        'items' => [['producto_id' => $producto->id, 'cantidad' => $cantidad]],
        'metodo_pago' => 'efectivo', 'tipo_entrega' => 'recoger',
        'telefono_contacto' => '3015550000',
    ]);
}

function pedidoEntregado(User $cliente, Negocio $negocio): Pedido
{
    return Pedido::create([
        'negocio_id' => $negocio->id, 'user_id' => $cliente->id, 'estado' => 'entregado', 'metodo_pago' => 'efectivo',
        'subtotal' => 50000, 'costo_domicilio' => 0, 'total' => 50000, 'direccion_entrega' => 'Calle 1', 'telefono_contacto' => '300',
        'entregado_at' => now(),
    ]);
}

test('el dueño crea sus niveles y se los pone a quien le ha comprado', function () {
    pedidoEntregado($this->cliente, $this->negocio);
    entrarPanelClientes($this, $this->dueno);

    $this->get('/negocio/clientes')->assertOk()->assertSee('Clientes preferenciales')->assertSee('Constructora Díaz')->assertSee('Crea un nivel primero');
    $this->from('/negocio/clientes')->post('/negocio/clientes/niveles', ['nombre' => ' 1A ', 'descuento' => 10])
        ->assertRedirect('/negocio/clientes')->assertSessionHas('ok', 'Listo: creaste el nivel «1A» con 10 % de descuento. Ahora pónselo a tus clientes.');
    $this->post('/negocio/clientes/niveles', ['nombre' => '1A', 'descuento' => 5])->assertSessionHasErrors(['nombre' => 'Ya tienes un nivel que se llama «1A».']);
    $this->post('/negocio/clientes/niveles', ['nombre' => 'VIP', 'descuento' => 80])->assertSessionHasErrors(['descuento' => 'El descuento puede ser hasta del 50 %.']);
    $nivel = $this->negocio->nivelesCliente()->sole();

    $this->put("/negocio/clientes/{$this->cliente->id}/nivel", ['nivel_id' => $nivel->id])
        ->assertSessionHas('ok', 'Listo: Constructora Díaz ahora es cliente 1A y tiene 10 % menos en todo lo que pida en la app.');
    $this->get('/negocio/clientes')->assertSee('10 % menos')->assertSee('Hasta el');

    // Alguien que nunca le ha comprado no sale ni se le puede poner nivel.
    $extrano = User::factory()->create();
    $this->put("/negocio/clientes/{$extrano->id}/nivel", ['nivel_id' => $nivel->id])->assertNotFound();

    // Cambiar el porcentaje y quitarle el nivel.
    $this->put("/negocio/clientes/niveles/{$nivel->id}", ['nombre' => '1A', 'descuento' => 12])->assertSessionHas('ok');
    expect($nivel->fresh()->descuento)->toBe(12);
    $this->put("/negocio/clientes/{$this->cliente->id}/nivel", ['nivel_id' => ''])->assertSessionHas('ok', 'Constructora Díaz ya no tiene nivel: paga el precio normal.');
    expect(ClienteNegocio::count())->toBe(0);

    // Borrar el nivel deja sin descuento a quien lo tenía.
    ClientesPreferenciales::asignar($this->negocio, $this->cliente, $nivel, $this->dueno);
    $this->delete("/negocio/clientes/niveles/{$nivel->id}")->assertSessionHas('ok', 'Borraste el nivel «1A». El cliente que lo tenía quedó sin descuento.');
    expect(ClienteNegocio::count())->toBe(0);
});

test('el cliente con nivel paga menos en ESE negocio y normal en los demás', function () {
    $nivel = ClientesPreferenciales::guardarNivel($this->negocio, ['nombre' => '1A', 'descuento' => 10]);
    ClientesPreferenciales::asignar($this->negocio, $this->cliente, $nivel, $this->dueno);
    Sanctum::actingAs($this->cliente);

    // La tienda le dice su descuento; la otra no.
    $this->getJson("/api/negocios/{$this->negocio->id}")->assertOk()
        ->assertJsonPath('negocio.mi_descuento.porcentaje', 10)
        ->assertJsonPath('negocio.mi_descuento.texto', 'Eres cliente 1A: 10 % menos en todo.');
    $this->getJson("/api/negocios/{$this->tienda->id}")->assertOk()->assertJsonPath('negocio.mi_descuento', null);

    // 2 rejas de $100.000: $20.000 menos; el domicilio no se rebaja (aquí recoge).
    $id = pedirEn($this, $this->negocio, $this->reja)->assertCreated()->json('id');
    $pedido = Pedido::find($id);
    expect((float) $pedido->subtotal)->toBe(180000.0)->and((float) $pedido->descuento)->toBe(20000.0)
        ->and($pedido->descuento_nivel)->toBe('1A')->and($pedido->descuento_porcentaje)->toBe(10)
        ->and((float) $pedido->total)->toBe(180000.0);
    $this->getJson("/api/pedidos/{$id}")->assertOk()
        ->assertJsonPath('descuento.valor', 20000)
        ->assertJsonPath('descuento.texto', 'Cliente 1A (10 %)');

    // Si después le cambian el nivel, ese pedido no cambia.
    $nivel->update(['descuento' => 20]);
    expect((float) $pedido->fresh()->descuento)->toBe(20000.0);

    // En la otra tienda paga el precio normal.
    $otro = pedirEn($this, $this->tienda, $this->tornillo, 5)->assertCreated()->json('id');
    expect((float) Pedido::find($otro)->descuento)->toBe(0.0)->and((float) Pedido::find($otro)->total)->toBe(5000.0);

    // Sin el módulo, el nivel guardado no rebaja nada.
    Gestion::definirModulos($this->negocio, []);
    $sin = pedirEn($this, $this->negocio, $this->reja, 1)->assertCreated()->json('id');
    expect((float) Pedido::find($sin)->total)->toBe(100000.0);
    $this->getJson("/api/negocios/{$this->negocio->id}")->assertJsonPath('negocio.mi_descuento', null);
});

test('el nivel vence a los seis meses sin comprar y vuelve con la siguiente compra', function () {
    $nivel = ClientesPreferenciales::guardarNivel($this->negocio, ['nombre' => '1B', 'descuento' => 5]);
    ClientesPreferenciales::asignar($this->negocio, $this->cliente, $nivel, $this->dueno);
    expect(ClientesPreferenciales::descuentoPara($this->negocio, $this->cliente)['porcentaje'])->toBe(5);

    $this->travel(6)->months();
    $this->travel(1)->days();
    expect(ClientesPreferenciales::descuentoPara($this->negocio, $this->cliente))->toBeNull();
    entrarPanelClientes($this, $this->dueno);
    $this->get('/negocio/clientes')->assertSee('Vencido')->assertSee('Vuelve cuando compre');

    // Compra (a precio normal) y, entregada, el nivel vuelve por otros seis meses.
    pedidoEntregado($this->cliente, $this->negocio);
    expect(ClientesPreferenciales::descuentoPara($this->negocio, $this->cliente)['porcentaje'])->toBe(5);
});

test('un trabajador sin el permiso no cambia los niveles', function () {
    $trabajador = User::factory()->create();
    $this->negocio->miembros()->attach($trabajador->id, ['rol' => 'trabajador', 'activo' => true, ...array_fill_keys(Negocio::PERMISOS, false)]);
    Gestion::guardarPermisos($this->negocio, $trabajador, ['equipo.tareas']);
    $nivel = ClientesPreferenciales::guardarNivel($this->negocio, ['nombre' => '1A', 'descuento' => 10]);

    entrarPanelClientes($this, $trabajador);
    $this->post('/negocio/clientes/niveles', ['nombre' => 'X', 'descuento' => 5])->assertForbidden();

});

test('el dueño de otra tienda no toca los niveles de Grumar', function () {
    $nivel = ClientesPreferenciales::guardarNivel($this->negocio, ['nombre' => '1A', 'descuento' => 10]);
    Gestion::activar($this->tienda);
    Gestion::definirModulos($this->tienda, ['clientes']);
    entrarPanelClientes($this, $this->otro);
    $this->delete("/negocio/clientes/niveles/{$nivel->id}")->assertNotFound();
    expect($nivel->fresh())->not->toBeNull();
});
