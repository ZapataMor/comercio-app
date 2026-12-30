<?php

use App\Events\CambioEnVivo;
use App\Models\Negocio;
use App\Models\User;
use App\Notifications\NegocioRechazado;
use App\Support\EliminarCuenta;
use App\Support\EnVivo;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

// El administrador elimina una tienda desde su ficha: pasa a «Tiendas eliminadas»,
// donde la restaura o la borra para siempre. Ahí llegan también las que rechaza del todo.

beforeEach(function () {
    foreach (['administrador', 'usuario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
    config(['firebase.projects.app.credentials' => 'fake.json']);
    Notification::fake();
    $this->admin = User::factory()->create();
    $this->admin->assignRole('administrador');
    $this->dueno = User::factory()->create();
    $this->dueno->assignRole('usuario');
    $this->tienda = $this->dueno->negocio()->create(['nombre' => 'Panadería Sol']);
    $this->tienda->productos()->create(['nombre' => 'Pan de sal', 'precio' => 3000]);
    $this->pedido = $this->tienda->pedidos()->create(['user_id' => $this->admin->id, 'estado' => 'entregado', 'total' => 3000,
        'metodo_pago' => 'efectivo', 'direccion_entrega' => 'Calle 1', 'telefono_contacto' => '3001234567']);
    $this->ficha = '/admin/negocios/'.$this->tienda->id;
    $this->accion = fn (string $accion, array $datos = []) => $this->actingAs($this->admin, 'web')
        ->post("/admin/acciones/{$accion}/{$this->tienda->id}", $datos);
});

test('al eliminarla sale de la app y queda en «Tiendas eliminadas» con sus datos', function () {
    $this->actingAs($this->admin)->get($this->ficha)->assertOk()->assertSee('Eliminar esta tienda')->assertDontSee('Borrar para siempre');
    ($this->accion)('eliminar-negocio', ['motivo' => 'Duplicada'])->assertRedirect('/admin/negocios/eliminados')->assertSessionHas('ok');

    expect($this->tienda->fresh())->archivado_at->not->toBeNull()->eliminado_por->toBe($this->admin->id)->eliminado_motivo->toBe('Duplicada')
        ->and(DB::table('productos')->count())->toBe(1)
        ->and($this->pedido->fresh()->negocio_id)->toBe($this->tienda->id)
        ->and(json_decode(DB::table('admin_acciones')->sole()->detalle, true))->toMatchArray(['motivo' => 'Duplicada', 'nombre' => 'Panadería Sol']);

    // En su apartado sí; en la lista de siempre y en los contadores, no.
    $this->get('/admin/negocios/eliminados')->assertOk()->assertSee('Panadería Sol')->assertSee('Duplicada')->assertSee('Restaurar');
    $this->get('/admin/negocios/eliminados?buscar=otra')->assertOk()->assertDontSee('Panadería Sol');
    $this->get('/admin/negocios')->assertOk()->assertDontSee('Panadería Sol');
    $this->get('/admin/reputacion?tipo=negocio')->assertOk()->assertDontSee('Panadería Sol');
    $this->get($this->ficha)->assertOk()->assertSee('Motivo:')->assertSee('Borrar para siempre')->assertDontSee('Eliminar esta tienda');

    // Ni el público ni su dueño la ven en la app.
    Sanctum::actingAs($this->dueno);
    $this->getJson('/api/negocios/mios')->assertOk()->assertJsonCount(0, 'negocios');
    $this->getJson("/api/negocios/{$this->tienda->id}")->assertNotFound();
    $this->getJson('/api/productos')->assertOk()->assertDontSee('Pan de sal');
    $this->postJson("/api/negocios/{$this->tienda->id}/categorias", ['nombre' => 'Panes'])->assertForbidden();
});

test('restaurarla la devuelve como estaba', function () {
    ($this->accion)('eliminar-negocio', ['motivo' => 'Duplicada']);
    ($this->accion)('restaurar-negocio')->assertRedirect($this->ficha)->assertSessionHas('ok');

    expect($this->tienda->fresh())->archivado_at->toBeNull()->eliminado_at->toBeNull()->eliminado_motivo->toBeNull()->activo->toBeTrue();
    $this->get('/admin/negocios')->assertSee('Panadería Sol');
    $this->get('/admin/negocios/eliminados')->assertSee('No hay tiendas eliminadas');
    ($this->accion)('restaurar-negocio')->assertSessionHas('error');

    Sanctum::actingAs($this->dueno);
    $this->getJson('/api/negocios/mios')->assertJsonCount(1, 'negocios');
    $this->getJson("/api/negocios/{$this->tienda->id}")->assertOk();
});

test('si el dueño eliminó su cuenta no se puede restaurar', function () {
    ($this->accion)('eliminar-negocio', ['motivo' => 'Duplicada']);
    EliminarCuenta::ejecutar($this->dueno);
    ($this->accion)('restaurar-negocio')->assertSessionHas('error');

    expect($this->tienda->fresh()->eliminado_at)->not->toBeNull();
    $this->get('/admin/negocios/eliminados')->assertOk()->assertSee('Panadería Sol');
});

test('se borra para siempre solo desde «Tiendas eliminadas» y con su nombre escrito', function () {
    $nombre = ['nombre' => ' panadería  sol '];
    ($this->accion)('borrar-negocio', $nombre)->assertSessionHas('error');
    ($this->accion)('eliminar-negocio', ['motivo' => 'Duplicada']);
    ($this->accion)('borrar-negocio')->assertSessionHasErrors('nombre');
    ($this->accion)('borrar-negocio', ['nombre' => 'Panadería'])->assertSessionHasErrors('nombre');
    expect(Negocio::count())->toBe(1);

    ($this->accion)('borrar-negocio', $nombre)->assertRedirect('/admin/negocios/eliminados')->assertSessionHas('ok');
    expect(Negocio::count())->toBe(0)
        ->and(DB::table('productos')->count())->toBe(0)
        ->and($this->pedido->fresh())->negocio_id->toBeNull()->negocio_nombre->toBe('Panadería Sol')
        ->and($this->dueno->fresh()->eliminado_at)->toBeNull();
    $this->get($this->ficha)->assertNotFound();
});

test('pide el motivo, y con pedidos en curso no se elimina', function () {
    ($this->accion)('eliminar-negocio')->assertSessionHasErrors('motivo');
    $this->pedido->update(['estado' => 'aceptado']);
    $this->get($this->ficha)->assertOk()->assertSee('1 pedido en curso')->assertDontSee('Eliminar esta tienda');
    ($this->accion)('eliminar-negocio', ['motivo' => 'Duplicada'])->assertSessionHas('error');

    expect($this->tienda->fresh()->eliminado_at)->toBeNull()->and(DB::table('admin_acciones')->count())->toBe(0);
});

test('rechaza del todo un negocio por revisar: avisa al dueño y se puede restaurar a revisión', function () {
    $this->tienda->forceFill(['aprobado_at' => null])->save();
    $this->actingAs($this->admin)->get('/admin/negocios')->assertOk()->assertSee('Por revisar (1)')->assertSee('Rechazar negocio')->assertSee('Pedir corrección');
    $this->get($this->ficha)->assertOk()->assertSee('Rechazar negocio');
    ($this->accion)('descartar-negocio')->assertSessionHasErrors('motivo');
    ($this->accion)('descartar-negocio', ['motivo' => 'No es un negocio real'])->assertRedirect('/admin/negocios/eliminados')->assertSessionHas('ok');

    Notification::assertSentTo($this->dueno, NegocioRechazado::class, fn ($n) => $n->toFcm($this->dueno)->notification->title === 'Tu negocio no fue aprobado'
        && str_contains($n->toFcm($this->dueno)->notification->body, 'No es un negocio real'));
    $this->get('/admin/negocios')->assertDontSee('Por revisar (');
    $this->get('/admin/negocios/eliminados')->assertSee('Rechazada al revisarla')->assertSee('No es un negocio real');
    ($this->accion)('aprobar-negocio')->assertSessionHas('error');

    // El dueño ya no puede pedir otra revisión.
    Sanctum::actingAs($this->dueno);
    $this->postJson("/api/negocios/{$this->tienda->id}/revision")->assertForbidden();

    $this->flushSession();
    ($this->accion)('restaurar-negocio')->assertSessionHas('ok');
    expect($this->tienda->fresh())->estadoAprobacion()->toBe('pendiente')->rechazo_definitivo->toBeFalse();
    $this->get('/admin/negocios')->assertSee('Por revisar (1)');
});

test('uno ya publicado no se rechaza', function () {
    ($this->accion)('descartar-negocio', ['motivo' => 'No es un negocio real'])->assertSessionHas('error');
    expect($this->tienda->fresh()->eliminado_at)->toBeNull();
    Notification::assertNothingSent();
});

test('solo el administrador puede, y al dueño le avisa en vivo', function () {
    $ruta = '/admin/acciones/eliminar-negocio/'.$this->tienda->id;
    $this->post($ruta, ['motivo' => 'Duplicada'])->assertRedirect('/login');
    $this->actingAs($this->dueno)->post($ruta, ['motivo' => 'Duplicada'])->assertForbidden();
    $this->get('/admin/negocios/eliminados')->assertForbidden();
    expect($this->tienda->fresh()->eliminado_at)->toBeNull();

    Event::fake([CambioEnVivo::class]);
    $this->flushSession();
    ($this->accion)('eliminar-negocio', ['motivo' => 'Duplicada'])->assertSessionHas('ok');
    EnVivo::enviar();
    Event::assertDispatched(CambioEnVivo::class, fn (CambioEnVivo $e) => $e->broadcastWith()['tema'] === 'negocios'
        && collect($e->broadcastOn())->contains(fn ($c) => str_ends_with($c->name, 'usuario.'.$this->dueno->id)));
});
