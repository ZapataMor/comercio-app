<?php

use App\Models\Negocio;
use App\Models\Producto;
use App\Models\TipoNegocio;
use App\Models\TipoProducto;
use App\Models\User;
use Laravel\Sanctum\Sanctum;

// Google Play no publica funciones médicas desde una cuenta personal: por
// defecto no hay droguerías, medicamentos ni consultas (App\Support\Droguerias).

function negocioDeTipo(string $nombre, string $tipo): Negocio
{
    $n = User::factory()->create()->negocio()->create([
        'nombre' => $nombre, 'activo' => true, 'lat' => 11.3790, 'lng' => -72.2400, 'barrio' => 'Centro',
    ]);
    $n->tiposNegocio()->attach(TipoNegocio::firstOrCreate(['slug' => Str::slug($tipo)], ['nombre' => $tipo])->id);

    return $n;
}

function productoDeTipo(Negocio $n, string $nombre, string $slug): Producto
{
    return $n->productos()->create([
        'nombre' => $nombre, 'precio' => 5000, 'disponible' => true, 'minutos_preparacion' => 5,
        'tipo_producto_id' => TipoProducto::where('slug', $slug)->value('id'),
    ]);
}

beforeEach(function () {
    $this->tienda = negocioDeTipo('Tienda La Esquina', 'Minimercado');
    $this->arroz = productoDeTipo($this->tienda, 'Arroz', 'comida');
    $this->pastilla = productoDeTipo($this->tienda, 'Ibuprofeno', 'medicamento');
    $this->drogueria = negocioDeTipo('Droguería Salud', 'Droguería');
    $this->jabon = productoDeTipo($this->drogueria, 'Jabón', 'comida');
    Sanctum::actingAs(User::factory()->create());
});

it('están apagadas si nadie las enciende', function () {
    expect(config('vitrina.droguerias'))->toBeFalse();
});

it('no muestra las droguerías en la lista, el mapa, los filtros ni su tienda', function () {
    expect($this->getJson('/api/negocios')->assertOk()->json('negocios.*.nombre'))->toBe(['Tienda La Esquina'])
        ->and($this->getJson('/api/negocios/mapa')->assertOk()->json('negocios.*.nombre'))->toBe(['Tienda La Esquina'])
        ->and($this->getJson('/api/tipos-negocio')->assertOk()->json('categorias.*.nombre'))->toBe(['Minimercado'])
        ->and($this->getJson('/api/categorias-catalogo')->assertOk()->json('categorias.*.nombre'))->not->toContain('Medicamentos');
    $this->getJson("/api/negocios/{$this->drogueria->id}")->assertNotFound();
    $this->getJson("/api/productos/{$this->jabon->id}")->assertNotFound();
});

it('no muestra medicamentos de ninguna tienda', function () {
    expect($this->getJson('/api/productos?todos=1')->assertOk()->json('productos.*.nombre'))->toBe(['Arroz'])
        ->and($this->getJson('/api/productos?buscar=ibuprofeno')->assertOk()->json('productos'))->toBe([])
        ->and($this->getJson('/api/negocios?buscar=ibuprofeno')->assertOk()->json('negocios'))->toBe([])
        ->and($this->getJson("/api/negocios/{$this->tienda->id}")->assertOk()->json('productos.*.nombre'))->toBe(['Arroz']);
    $this->getJson("/api/productos/{$this->pastilla->id}")->assertNotFound();
});

it('no deja consultar a las droguerías', function () {
    $this->postJson('/api/solicitudes', ['tipo' => 'drogueria', 'texto' => 'Tengo cólicos'])->assertForbidden();
});

it('no deja crear droguerías ni medicamentos, pero lo que ya existía se puede editar', function () {
    $dueno = User::find($this->drogueria->user_id);
    Sanctum::actingAs($dueno);
    $this->postJson('/api/negocios', ['nombre' => 'Otra', 'categorias' => ['Farmacia'], 'barrio' => 'Centro', 'direccion' => 'Calle 1 #10-20'])
        ->assertUnprocessable()->assertJsonValidationErrors('categorias');
    $this->putJson("/api/negocios/{$this->drogueria->id}", ['nombre' => 'Droguería Salud 2', 'categorias' => ['Droguería']])->assertOk();
    $this->postJson("/api/negocios/{$this->drogueria->id}/productos", [
        'nombre' => 'Aspirina', 'precio' => 1000, 'minutos_preparacion' => 5,
        'tipo_producto_id' => TipoProducto::where('slug', 'medicamento')->value('id'),
    ])->assertUnprocessable()->assertJsonValidationErrors('tipo_producto_id');
    expect($this->getJson('/api/tipos-producto')->assertOk()->json('tipos_producto.*.slug'))->not->toContain('medicamento');
});
