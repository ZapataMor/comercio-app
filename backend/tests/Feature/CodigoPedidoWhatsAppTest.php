<?php

use App\Jobs\EnviarCodigoPedido;
use App\Models\Pedido;
use App\Models\User;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

/** Los códigos de recogida y de entrega también llegan por WhatsApp. */
beforeEach(function () {
    foreach (['usuario', 'domiciliario'] as $rol) {
        Role::findOrCreate($rol, 'web');
    }
    Notification::fake();
    config([
        'services.whatsapp.driver' => 'cloud',
        'services.whatsapp.token' => 'token',
        'services.whatsapp.phone_number_id' => '123',
        'services.whatsapp.codigos_pedidos' => true,
        'services.whatsapp.celulares_prueba' => ['3000000000-3000000199'],
    ]);

    $this->domi = codigoPedidoUsuario('3011111111', 'domiciliario', ['en_turno' => true]);
    $this->cliente = codigoPedidoUsuario('3022222222');
    $this->negocio = codigoPedidoUsuario('3033333333')->negocio()->create(['nombre' => 'Arepas El Fogón', 'activo' => true]);
    $this->pedido = $this->negocio->pedidos()->create([
        'user_id' => $this->cliente->id, 'estado' => 'listo', 'metodo_pago' => 'efectivo', 'total' => 14000,
        'direccion_entrega' => 'Calle 1 #2-3', 'telefono_contacto' => '3044444444',
    ]);
});

function codigoPedidoUsuario(string $telefono, string $rol = 'usuario', array $datos = []): User
{
    $user = User::factory()->create($datos + ['telefono' => $telefono]);
    $user->forceFill(['telefono_verificado_at' => now()])->save();
    $user->assignRole($rol);

    return $user;
}

function codigoPedidoTomar($prueba): string
{
    Sanctum::actingAs($prueba->domi);
    $prueba->putJson("/api/domiciliario/pedidos/{$prueba->pedido->id}/tomar", ['minutos_recogida' => 10])->assertOk();

    return $prueba->pedido->fresh()->codigo_confirmacion;
}

function codigoPedidoRecoger($prueba, string $codigo): string
{
    Sanctum::actingAs($prueba->negocio->user);
    $prueba->putJson("/api/negocios/{$prueba->negocio->id}/pedidos/{$prueba->pedido->id}/recogido", ['codigo' => $codigo])->assertOk();

    return $prueba->pedido->fresh()->codigo_confirmacion;
}

/** ¿El mensaje fue a ese celular con ese código (en el texto y en el botón de copiar)? */
function codigoPedidoMensaje(Request $r, string $telefono, string $codigo): bool
{
    return $r['to'] === '57'.$telefono && $r['template']['name'] === 'codigo_pedido'
        && array_map(fn ($c) => $c['parameters'][0]['text'], $r['template']['components']) === [$codigo, $codigo];
}

test('el de recogida le llega al domiciliario y el de entrega al cliente', function () {
    Http::fake(['*' => Http::response(['messages' => [['id' => 'x']]])]);

    $recogida = codigoPedidoTomar($this);
    Http::assertSentCount(1);
    Http::assertSent(fn (Request $r) => codigoPedidoMensaje($r, '3011111111', $recogida));

    // Al cliente, a su celular verificado y no al de contacto del pedido.
    $entrega = codigoPedidoRecoger($this, $recogida);
    Http::assertSentCount(2);
    Http::assertSent(fn (Request $r) => codigoPedidoMensaje($r, '3022222222', $entrega));
});

test('si Meta falla, el pedido sigue igual', function () {
    Http::fake(['*' => Http::response(['error' => ['message' => 'no', 'code' => 132001]], 400)]);

    codigoPedidoRecoger($this, codigoPedidoTomar($this));

    expect($this->pedido->fresh()->estado)->toBe('recogido');
    Http::assertSentCount(2);
});

test('no se envía a cuentas de prueba, a celulares sin verificar ni con la opción apagada', function () {
    Http::fake();
    $this->domi->update(['telefono' => '3000000005']);
    $this->cliente->forceFill(['telefono_verificado_at' => null])->save();
    codigoPedidoRecoger($this, codigoPedidoTomar($this));
    Http::assertNothingSent();

    config(['services.whatsapp.codigos_pedidos' => false]);
    $this->cliente->forceFill(['telefono_verificado_at' => now()])->save();
    EnviarCodigoPedido::programar($this->pedido->fresh());
    Http::assertNothingSent();
});

test('si el pedido cambió mientras esperaba en la cola, no se envía el código viejo', function () {
    Http::fake();
    $this->pedido->update(['estado' => 'tomado', 'domiciliario_id' => $this->domi->id, 'codigo_confirmacion' => '4821']);
    $trabajo = new EnviarCodigoPedido($this->pedido->id, 'tomado', '4821');

    $this->pedido->update(['estado' => 'listo', 'domiciliario_id' => null, 'codigo_confirmacion' => null]);
    $trabajo->handle();
    Pedido::whereKey($this->pedido->id)->delete();
    $trabajo->handle();

    Http::assertNothingSent();
});
