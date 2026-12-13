<?php

use App\Models\User;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;

// Fotos reales de prueba del catálogo demo: se ponen por nombre de producto y
// tipo de negocio, solo sobre fotos vacías o de demo, y nunca sobre una foto
// que subió una persona.

beforeEach(function () {
    Storage::fake('public');
    $this->origen = storage_path('framework/testing/catalogo-'.uniqid());
    File::ensureDirectoryExists("{$this->origen}/productos");
    File::ensureDirectoryExists("{$this->origen}/negocios");
    File::put("{$this->origen}/productos/bandeja-paisa.webp", 'bandeja');
    File::put("{$this->origen}/productos/tinto.webp", 'tinto');
    File::put("{$this->origen}/negocios/restaurante-1.webp", 'r1');
    File::put("{$this->origen}/negocios/minimercado.webp", 'mm');
    File::put("{$this->origen}/catalogo.json", json_encode([
        'productos' => ['Bandeja paisa' => 'bandeja-paisa.webp', 'Tinto' => 'tinto.webp'],
        'negocios' => ['restaurante' => ['restaurante-1.webp'], 'minimercado' => 'minimercado.webp'],
    ]));
    putenv("IMAGENES_DEMO_ORIGEN={$this->origen}");
});

afterEach(function () {
    putenv('IMAGENES_DEMO_ORIGEN');
    File::deleteDirectory($this->origen);
});

function negocioDePrueba(string $nombre, string $categoria, ?string $imagen = null)
{
    $negocio = User::factory()->create()->negocio()->create([
        'nombre' => $nombre, 'categoria' => $categoria, 'direccion' => 'Calle 1', 'barrio' => 'Centro',
    ]);

    $negocio->forceFill(['imagen' => $imagen])->save();

    return $negocio;
}

function productoDePrueba($negocio, string $nombre, ?string $imagen = null)
{
    $producto = $negocio->productos()->create(['nombre' => $nombre, 'precio' => 1000]);
    $producto->forceFill(['imagen' => $imagen])->save();

    return $producto;
}

test('pone fotos a productos y negocios vacíos o de demo y respeta las que subió una persona', function () {
    $restaurante = negocioDePrueba('Sazón de la Abuela', 'Restaurante', 'negocios/tematico-restaurant-01.jpg');
    $vacia = productoDePrueba($restaurante, 'Bandeja  paisa');
    $demo = productoDePrueba($restaurante, 'tinto', 'productos/demo-001-tinto.jpg');
    $propia = productoDePrueba($restaurante, 'Bandeja paisa', 'productos/Ab12.jpg');
    $sinFoto = productoDePrueba($restaurante, 'Plato inventado');
    $tienda = negocioDePrueba('Don Pepe', 'Tienda', 'negocios/subida-por-el-dueno.jpg');

    $this->artisan('vitrina:fotos-de-prueba')->assertSuccessful();

    expect($vacia->fresh()->imagen)->toBe('productos/catalogo-demo/bandeja-paisa.webp')
        ->and($demo->fresh()->imagen)->toBe('productos/catalogo-demo/tinto.webp')
        ->and($propia->fresh()->imagen)->toBe('productos/Ab12.jpg')
        ->and($sinFoto->fresh()->imagen)->toBeNull()
        ->and($restaurante->fresh()->imagen)->toBe('negocios/catalogo-demo/restaurante-1.webp')
        ->and($tienda->fresh()->imagen)->toBe('negocios/subida-por-el-dueno.jpg');
    Storage::disk('public')->assertExists(['productos/catalogo-demo/bandeja-paisa.webp', 'negocios/catalogo-demo/restaurante-1.webp']);

    // Se puede repetir sin cambiar nada.
    $this->artisan('vitrina:fotos-de-prueba')->expectsOutputToContain('0 negocios y 0 productos')->assertSuccessful();
});

test('con --negocio solo toca esos negocios', function () {
    $uno = negocioDePrueba('Minimercado Uno', 'Minimercado');
    $otro = negocioDePrueba('Minimercado Otro', 'Minimercado');
    $ajeno = productoDePrueba($otro, 'Tinto');

    $this->artisan('vitrina:fotos-de-prueba', ['--negocio' => [$uno->id]])->assertSuccessful();

    expect($uno->fresh()->imagen)->toBe('negocios/catalogo-demo/minimercado.webp')
        ->and($otro->fresh()->imagen)->toBeNull()
        ->and($ajeno->fresh()->imagen)->toBeNull();
});
