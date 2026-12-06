<?php

use App\Models\Negocio;
use App\Models\Producto;
use App\Models\Propiedad;
use App\Models\TipoProducto;
use App\Models\User;

// Vitrina pública: los anuncios que ve quien abre la app sin cuenta.

function tiendaEscaparate(string $nombre = 'Tienda'): Negocio
{
    return User::factory()->create()->negocio()->create(['nombre' => $nombre]);
}

function venderEscaparate(Producto $producto, int $veces, string $estado = 'entregado'): void
{
    $cliente = User::factory()->create();
    for ($i = 0; $i < $veces; $i++) {
        $pedido = $producto->negocio->pedidos()->create([
            'user_id' => $cliente->id, 'estado' => $estado, 'total' => $producto->precio,
            'metodo_pago' => 'efectivo', 'direccion_entrega' => 'Calle 1', 'telefono_contacto' => '3001234567',
        ]);
        $pedido->items()->create(['producto_id' => $producto->id, 'nombre' => $producto->nombre, 'precio' => $producto->precio, 'cantidad' => 1]);
    }
}

it('se ve sin cuenta y, sin ventas, muestra productos al azar', function () {
    $tienda = tiendaEscaparate('Panadería');
    $tienda->productos()->create(['nombre' => 'Pan', 'precio' => 1000]);
    $tienda->productos()->create(['nombre' => 'Agotado', 'precio' => 1000, 'disponible' => false]);

    $this->getJson('/api/escaparate')
        ->assertOk()
        ->assertJsonPath('destacados.mas_vendidos', false)
        ->assertJsonPath('destacados.vendidos', 0)
        ->assertJsonCount(1, 'destacados.productos')
        ->assertJsonPath('destacados.productos.0.nombre', 'Pan')
        ->assertJsonPath('destacados.productos.0.negocio.nombre', 'Panadería')
        ->assertJsonPath('negocios.0.nombre', 'Panadería')
        ->assertJsonStructure(['comidas', 'servicios', 'propiedades', 'actividades', 'empleos']);
});

it('ordena lo más vendido por pedidos entregados y completa al azar', function () {
    $tienda = tiendaEscaparate();
    $poco = $tienda->productos()->create(['nombre' => 'Poco', 'precio' => 1000]);
    $mucho = $tienda->productos()->create(['nombre' => 'Mucho', 'precio' => 1000]);
    $tienda->productos()->create(['nombre' => 'Nunca', 'precio' => 1000]);
    venderEscaparate($poco, 1);
    venderEscaparate($mucho, 3);
    // Los pedidos sin entregar no cuentan.
    venderEscaparate($poco, 5, 'pendiente');

    $this->getJson('/api/escaparate')
        ->assertOk()
        ->assertJsonPath('destacados.mas_vendidos', true)
        ->assertJsonPath('destacados.vendidos', 2)
        ->assertJsonCount(3, 'destacados.productos')
        ->assertJsonPath('destacados.productos.0.nombre', 'Mucho')
        ->assertJsonPath('destacados.productos.1.nombre', 'Poco')
        ->assertJsonPath('destacados.productos.2.nombre', 'Nunca');
});

it('no anuncia lo de negocios ocultos ni repite los destacados en comidas', function () {
    $comida = TipoProducto::firstOrCreate(['slug' => TipoProducto::SLUG_COMIDA], ['nombre' => 'Comida']);
    $visible = tiendaEscaparate('Visible');
    $plato = $visible->productos()->create(['nombre' => 'Arepa', 'precio' => 3000, 'tipo_producto_id' => $comida->id]);
    $oculta = tiendaEscaparate('Vetada');
    $oculta->forceFill(['vetado_at' => now()])->save();
    $oculta->productos()->create(['nombre' => 'Escondido', 'precio' => 3000]);
    $oculta->servicios()->create(['nombre' => 'Corte', 'descripcion' => 'Corte de cabello']);

    $respuesta = $this->getJson('/api/escaparate')->assertOk();

    expect(collect($respuesta->json('negocios'))->pluck('nombre')->all())->toBe(['Visible'])
        ->and(collect($respuesta->json('destacados.productos'))->pluck('id')->all())->toBe([$plato->id])
        ->and($respuesta->json('comidas'))->toBe([])
        ->and($respuesta->json('servicios'))->toBe([]);
});

it('incluye propiedades, servicios con foto y vacantes publicadas', function () {
    $tienda = tiendaEscaparate('Barbería');
    $tienda->servicios()->create(['nombre' => 'Corte', 'descripcion' => 'Corte clásico'])
        ->forceFill(['galeria' => ['servicios/corte.jpg']])->save();
    $dueno = User::factory()->create();
    $casa = $dueno->propiedades()->make([
        'tipo' => 'alquiler', 'titulo' => 'Apartamento', 'descripcion' => 'Bonito', 'precio' => 900000,
        'direccion' => 'Calle 2', 'barrio' => 'Centro', 'lat' => 11.38, 'lng' => -72.24,
        'contacto_nombre' => 'Ana', 'contacto_telefono' => '3001234567',
    ]);
    $casa->galeria = ['/storage/propiedades/a.jpg'];
    $casa->save();

    $this->getJson('/api/escaparate')
        ->assertOk()
        ->assertJsonPath('servicios.0.nombre', 'Corte')
        ->assertJsonPath('servicios.0.imagen', '/storage/servicios/corte.jpg')
        ->assertJsonPath('servicios.0.negocio.nombre', 'Barbería')
        ->assertJsonPath('propiedades.0.titulo', 'Apartamento')
        ->assertJsonPath('propiedades.0.foto', '/storage/propiedades/a.jpg')
        ->assertJsonMissingPath('propiedades.0.contacto_telefono');
    expect(Propiedad::count())->toBe(1);
});
