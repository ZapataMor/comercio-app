<?php

use App\Models\Negocio;
use App\Models\TipoNegocio;
use App\Models\TipoProducto;
use App\Models\User;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

// Un producto del pedido no está: el negocio marca cuál y le ofrece al cliente
// otros parecidos de su catálogo. Y el pedido nuevo se avisa distinto si el
// negocio vende comida (aviso grande) o es otra tienda (mensaje arriba).

beforeEach(function () {
    Role::findOrCreate('usuario', 'web');
    Notification::fake();

    $this->dueno = User::factory()->create();
    $this->dueno->assignRole('usuario');
    $this->negocio = $this->dueno->negocio()->create(['nombre' => 'Minimercado', 'activo' => true]);
    $bebidas = $this->negocio->categorias()->create(['nombre' => 'Bebidas']);
    $this->cocaCola = $this->negocio->productos()->create(['nombre' => 'Coca-Cola 400 ml', 'precio' => 3000, 'categoria_id' => $bebidas->id]);
    $this->pepsi = $this->negocio->productos()->create(['nombre' => 'Pepsi 400 ml', 'precio' => 2800, 'categoria_id' => $bebidas->id]);
    $this->cocaGrande = $this->negocio->productos()->create(['nombre' => 'Coca-Cola 1,5 litros', 'precio' => 6500]);
    $this->jabon = $this->negocio->productos()->create(['nombre' => 'Jabón de baño', 'precio' => 4000]);
    $this->agotado = $this->negocio->productos()->create(['nombre' => 'Postobón 400 ml', 'precio' => 2500, 'categoria_id' => $bebidas->id, 'disponible' => false]);
});

function pedirFaltante(Negocio $negocio, array ...$items): int
{
    $cliente = User::factory()->create();
    $cliente->assignRole('usuario');
    Sanctum::actingAs($cliente);

    return test()->postJson('/api/pedidos', [
        'negocio_id' => $negocio->id,
        'items' => $items,
        'metodo_pago' => 'efectivo',
        ...direccionPedidoPrueba(null, 'Calle 1 #10-20'),
        'telefono_contacto' => '3001234567',
    ])->assertCreated()->json('id');
}

test('los parecidos van primero y no incluyen lo agotado ni lo que ya está en el pedido', function () {
    $id = pedirFaltante($this->negocio, ['producto_id' => $this->cocaCola->id, 'cantidad' => 2], ['producto_id' => $this->jabon->id, 'cantidad' => 1]);
    $item = $this->negocio->pedidos()->findOrFail($id)->items()->where('producto_id', $this->cocaCola->id)->first();

    Sanctum::actingAs($this->dueno);
    $productos = $this->getJson("/api/negocios/{$this->negocio->id}/pedidos/{$id}/parecidos?items[]={$item->id}")
        ->assertOk()->json('productos');

    // La misma sección o el mismo nombre: parecidos. El resto no sale porque
    // lo agotado y lo que ya está en el pedido no se ofrecen.
    expect(array_column($productos, 'id'))->toEqualCanonicalizing([$this->pepsi->id, $this->cocaGrande->id])
        ->and(array_column($productos, 'parecido'))->toBe([true, true]);
});

test('el negocio marca lo que falta y ofrece otros productos; el cliente los ve', function () {
    $id = pedirFaltante($this->negocio, ['producto_id' => $this->cocaCola->id, 'cantidad' => 2]);
    $cliente = auth()->user();
    $item = $this->negocio->pedidos()->findOrFail($id)->items()->first();

    Sanctum::actingAs($this->dueno);
    $this->putJson("/api/negocios/{$this->negocio->id}/pedidos/{$id}/faltante", [
        'items' => [$item->id],
        'ofrecidos' => [$this->pepsi->id, $this->cocaGrande->id],
    ])->assertOk();

    $pedido = $this->negocio->pedidos()->findOrFail($id);
    expect($pedido->estado)->toBe('aceptado')
        ->and($pedido->faltante_motivo)->toBe('No hay Coca-Cola 400 ml. Te ofrecemos productos parecidos.')
        ->and($pedido->faltante_items)->toBe([['item_id' => $item->id, 'nombre' => 'Coca-Cola 400 ml']]);

    $this->getJson("/api/negocios/{$this->negocio->id}/pedidos/{$id}")->assertOk()
        ->assertJsonPath('faltante_ofrecidos.0.id', $this->pepsi->id)
        ->assertJsonPath('items.0.id', $item->id);

    Sanctum::actingAs($cliente);
    $this->getJson("/api/pedidos/{$id}")->assertOk()
        ->assertJsonPath('faltante_items.0.item_id', $item->id)
        ->assertJsonPath('faltante_ofrecidos.0.nombre', 'Pepsi 400 ml')
        ->assertJsonPath('faltante_ofrecidos.1.precio', 6500);

    // El cliente cambia la Coca-Cola por la Pepsi: se borra lo ofrecido.
    $this->putJson("/api/pedidos/{$id}/ajuste", [
        'items' => [['producto_id' => $this->pepsi->id, 'cantidad' => 2]],
        'total_esperado' => 5600 + (float) $pedido->costo_domicilio,
        'faltante_version' => $pedido->faltante_version,
    ])->assertOk();
    expect($pedido->fresh()->faltante_ofrecidos)->toBeNull()
        ->and($pedido->fresh()->faltante_items)->toBeNull();
});

test('no se puede ofrecer un producto agotado ni de otro negocio', function () {
    $id = pedirFaltante($this->negocio, ['producto_id' => $this->cocaCola->id, 'cantidad' => 1]);
    $item = $this->negocio->pedidos()->findOrFail($id)->items()->first();
    $otro = User::factory()->create()->negocio()->create(['nombre' => 'Otra', 'activo' => true]);
    $ajeno = $otro->productos()->create(['nombre' => 'Pepsi ajena', 'precio' => 2000]);

    Sanctum::actingAs($this->dueno);
    foreach ([$this->agotado->id, $ajeno->id] as $producto) {
        $this->putJson("/api/negocios/{$this->negocio->id}/pedidos/{$id}/faltante", [
            'items' => [$item->id], 'ofrecidos' => [$producto],
        ])->assertStatus(422);
    }
    expect($this->negocio->pedidos()->findOrFail($id)->estado)->toBe('pendiente');
});

test('sin marcar productos el motivo sigue siendo obligatorio', function () {
    $id = pedirFaltante($this->negocio, ['producto_id' => $this->cocaCola->id, 'cantidad' => 1]);

    Sanctum::actingAs($this->dueno);
    $this->putJson("/api/negocios/{$this->negocio->id}/pedidos/{$id}/faltante", [])->assertUnprocessable();
    $this->putJson("/api/negocios/{$this->negocio->id}/pedidos/{$id}/faltante", ['motivo' => 'Se acabó el hielo'])->assertOk();
    expect($this->negocio->pedidos()->findOrFail($id)->faltante_motivo)->toBe('Se acabó el hielo');
});

test('el pedido nuevo dice si el negocio vende comida', function () {
    pedirFaltante($this->negocio, ['producto_id' => $this->jabon->id, 'cantidad' => 1]);
    $restaurante = $this->dueno->negocio()->create(['nombre' => 'Asadero', 'activo' => true]);
    $restaurante->tiposNegocio()->attach(TipoNegocio::firstOrCreate(['slug' => 'restaurante'], ['nombre' => 'Restaurante'])->id);
    $pollo = $restaurante->productos()->create(['nombre' => 'Pollo asado', 'precio' => 30000]);
    pedirFaltante($restaurante, ['producto_id' => $pollo->id, 'cantidad' => 1]);

    Sanctum::actingAs($this->dueno);
    $pedidos = collect($this->getJson('/api/negocios/mios/por-aceptar')->assertOk()->json('pedidos'))->keyBy('negocio_id');
    expect($pedidos[$this->negocio->id]['de_comida'])->toBeFalse()
        ->and($pedidos[$restaurante->id]['de_comida'])->toBeTrue();
});

test('sin tipos de negocio, vende comida si tiene platos de comida', function () {
    expect($this->negocio->vendeComida())->toBeFalse();
    $this->negocio->productos()->create([
        'nombre' => 'Empanada', 'precio' => 2000,
        'tipo_producto_id' => TipoProducto::where('slug', TipoProducto::SLUG_COMIDA)->value('id'),
    ]);
    expect($this->negocio->vendeComida())->toBeTrue();
});
