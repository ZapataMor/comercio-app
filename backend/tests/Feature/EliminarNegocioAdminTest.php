<?php

use App\Events\CambioEnVivo;
use App\Models\Negocio;
use App\Models\User;
use App\Support\EnVivo;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Notification;
use Spatie\Permission\Models\Role;

// El administrador elimina un negocio desde su ficha en el panel web.

beforeEach(function () {
    foreach (['administrador', 'usuario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
    Notification::fake();
    $this->admin = User::factory()->create();
    $this->admin->assignRole('administrador');
    $this->dueno = User::factory()->create();
    $this->dueno->assignRole('usuario');
    $this->tienda = $this->dueno->negocio()->create(['nombre' => 'Panadería Sol']);
    $this->tienda->productos()->create(['nombre' => 'Pan', 'precio' => 3000]);
    $this->pedido = $this->tienda->pedidos()->create(['user_id' => $this->admin->id, 'estado' => 'entregado', 'total' => 3000,
        'metodo_pago' => 'efectivo', 'direccion_entrega' => 'Calle 1', 'telefono_contacto' => '3001234567']);
    $this->ruta = '/admin/acciones/eliminar-negocio/'.$this->tienda->id;
});

test('lo elimina con su catálogo, conserva los pedidos y la cuenta, y queda en el registro', function () {
    $this->actingAs($this->admin)->get('/admin/negocios/'.$this->tienda->id)->assertOk()
        ->assertSee('Eliminar definitivamente')->assertSee($this->ruta, false);

    // Sin importar mayúsculas ni espacios de sobra.
    $this->post($this->ruta, ['motivo' => 'Duplicado', 'nombre' => ' panadería  sol '])
        ->assertRedirect('/admin/negocios')->assertSessionHas('ok');

    expect(Negocio::find($this->tienda->id))->toBeNull()
        ->and(DB::table('productos')->count())->toBe(0)
        ->and($this->pedido->fresh())->negocio_id->toBeNull()->negocio_nombre->toBe('Panadería Sol')
        ->and($this->dueno->fresh()->eliminado_at)->toBeNull();
    $accion = DB::table('admin_acciones')->sole();
    expect($accion->recurso)->toBe(ltrim($this->ruta, '/'))
        ->and(json_decode($accion->detalle, true))->toMatchArray(['motivo' => 'Duplicado']);
    $this->get('/admin/negocios')->assertOk()->assertSee('se eliminaron definitivamente');
    $this->get('/admin/negocios/'.$this->tienda->id)->assertNotFound();
});

test('pide el motivo y el nombre exacto', function () {
    $this->actingAs($this->admin);
    $this->post($this->ruta, ['nombre' => 'Panadería Sol'])->assertSessionHasErrors('motivo');
    $this->post($this->ruta, ['motivo' => 'Duplicado'])->assertSessionHasErrors('nombre');
    $this->post($this->ruta, ['motivo' => 'Duplicado', 'nombre' => 'Panadería'])->assertSessionHasErrors('nombre');

    expect(Negocio::count())->toBe(1)->and(DB::table('admin_acciones')->count())->toBe(0);
});

test('con pedidos en curso no se elimina', function () {
    $this->pedido->update(['estado' => 'aceptado']);
    $this->actingAs($this->admin)->get('/admin/negocios/'.$this->tienda->id)->assertOk()
        ->assertSee('1 pedido en curso')->assertDontSee('Eliminar definitivamente');
    $this->post($this->ruta, ['motivo' => 'Duplicado', 'nombre' => 'Panadería Sol'])->assertSessionHas('error');

    expect(Negocio::count())->toBe(1)->and(DB::table('admin_acciones')->count())->toBe(0);
});

test('solo el administrador puede, y al dueño le avisa en vivo', function () {
    $datos = ['motivo' => 'Duplicado', 'nombre' => 'Panadería Sol'];
    $this->post($this->ruta, $datos)->assertRedirect('/login');
    $this->actingAs($this->dueno)->post($this->ruta, $datos)->assertForbidden();
    expect(Negocio::count())->toBe(1);

    Event::fake([CambioEnVivo::class]);
    $this->flushSession();
    $this->actingAs($this->admin)->post($this->ruta, $datos)->assertSessionHas('ok');
    EnVivo::enviar();
    Event::assertDispatched(CambioEnVivo::class, fn (CambioEnVivo $e) => $e->broadcastWith()['tema'] === 'negocios'
        && collect($e->broadcastOn())->contains(fn ($c) => str_ends_with($c->name, 'usuario.'.$this->dueno->id)));
});
