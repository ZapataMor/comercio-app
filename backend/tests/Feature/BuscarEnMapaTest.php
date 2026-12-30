<?php

use App\Models\LugarReferencia;
use App\Models\Negocio;
use App\Models\User;
use App\Support\Direcciones;
use App\Support\TiempoEntrega;
use Database\Seeders\LugaresMapaSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

// El cruce real de la Calle 15 con la Carrera 10 de Maicao.
const CRUCE = ['lat' => 11.38013, 'lng' => -72.23753];

function metrosA(array $a, array $b): float
{
    return TiempoEntrega::km($a['lat'], $a['lng'], $b['lat'], $b['lng']) * 1000;
}

it('entiende la dirección como la escriba la gente', function (string $texto, string $nombre) {
    $d = Direcciones::ubicar($texto);

    expect($d)->not->toBeNull()
        ->and($d['nombre'])->toBe($nombre)
        ->and($d['aproximado'])->toBeFalse()
        ->and(metrosA($d, CRUCE))->toBeLessThan(45);
})->with([
    ['Calle 15 # 10-20', 'Calle 15 # 10-20'],
    ['cll 15 no. 10-20', 'Calle 15 # 10-20'],
    ['Cl. 15 Nº 10 – 20', 'Calle 15 # 10-20'],
    ['calle 15 numero 10 20', 'Calle 15 # 10-20'],
    ['cra 10 con calle 15', 'Carrera 10 con Calle 15'],
    ['Kr 10 # 15-30', 'Carrera 10 # 15-30'],
    // Como la guarda el formulario de direcciones de la app.
    ['Calle 15 Carrera 10 #20', 'Calle 15 # 10-20'],
    ['Calle 15 Carrera 10 #SN', 'Calle 15 con Carrera 10'],
]);

it('el número de la casa la aleja del cruce hacia la calle que sigue', function () {
    $once = Direcciones::ubicar('Calle 15 con Carrera 11');
    $casa = Direcciones::ubicar('Calle 15 # 10-40');

    expect(metrosA($casa, CRUCE))->toBeGreaterThan(30)->toBeLessThan(50)
        ->and(metrosA($casa, $once))->toBeLessThan(metrosA(CRUCE, $once));
});

it('avisa cuando el punto es aproximado y no inventa calles que no existen', function () {
    expect(Direcciones::ubicar('Calle 15'))->toMatchArray(['aproximado' => true, 'cruce' => false])
        ->and(Direcciones::ubicar('Calle 1 # 5-20')['aproximado'])->toBeTrue()
        ->and(Direcciones::ubicar('Calle 200 # 3-4'))->toBeNull()
        ->and(Direcciones::ubicar('Barrio El Carmen'))->toBeNull();
});

it('busca en el municipio que se nombra o en el que se está mirando', function () {
    $riohacha = ['lat' => 11.5449, 'lng' => -72.9150];

    expect(Direcciones::ubicar('Carrera 7 # 15-20')['municipio'])->toBe('Maicao')
        ->and(Direcciones::ubicar('Carrera 7 # 15-20, Riohacha')['municipio'])->toBe('Riohacha')
        ->and(Direcciones::ubicar('Carrera 7 # 15-20', $riohacha)['municipio'])->toBe('Riohacha')
        ->and(Direcciones::ubicar('Carrera 7 # 15-20, Riohacha', soloBase: true))->toBeNull();
});

it('el buscador de los mapas encuentra direcciones, sitios y negocios sin cuenta', function () {
    Negocio::forceCreate(['user_id' => User::factory()->create()->id, 'nombre' => 'Panadería La Espiga', 'categoria' => 'Panadería', 'direccion' => 'Calle 12',
        'barrio' => 'Centro', 'activo' => true, 'lat' => 11.377, 'lng' => -72.248, 'aprobado_at' => now()]);
    $buscar = fn (string $q) => $this->getJson('/api/mapa/buscar?buscar='.urlencode($q))->assertOk();

    $buscar('calle 15 # 10-20')->assertJsonCount(1, 'resultados')
        ->assertJsonPath('resultados.0.direccion', true)->assertJsonPath('resultados.0.aproximado', false);
    $buscar('la espiga')->assertJsonPath('resultados.0.nombre', 'Panadería La Espiga');
    // De los sitios abiertos del mapa; su punto puede fallar por una cuadra.
    $buscar('restaurante oriental')->assertJsonPath('resultados.0.icono', 'tienda')->assertJsonPath('resultados.0.aproximado', true);
    expect(collect($buscar('restaurante oriental')->json('resultados'))->pluck('nombre'))->toContain('El Oriental');
    $buscar('casa de la cultura')->assertJsonPath('resultados.0.detalle', 'Maicao');
    $buscar('hotel las dunas')->assertJsonPath('resultados.0.nombre', 'Hotel Las Dunas');
    $buscar('zzzz')->assertJsonPath('resultados', []);
    $this->getJson('/api/mapa/buscar')->assertUnprocessable();
});

it('pone primero lo de la ciudad donde se está y dice cuando queda en otra', function () {
    $maicao = '&lat=11.378&lng=-72.24';
    $riohacha = '&lat=11.545&lng=-72.915';
    $buscar = fn (string $q, string $desde = '') => collect($this->getJson('/api/mapa/buscar?buscar='.urlencode($q).$desde)->assertOk()->json('resultados'));

    // En Maicao no hay El Corral: el de Riohacha sale con la ciudad de primera.
    $corral = $buscar('el corral', $maicao);
    expect($corral[0])->toMatchArray(['nombre' => 'El Corral Viva Wajira', 'ciudad' => 'Riohacha', 'fuera' => true])
        ->and($corral[0]['detalle'])->toStartWith('Riohacha · ');
    // Allá mismo ya no queda por fuera.
    expect($buscar('el corral', $riohacha)[0])->toMatchArray(['ciudad' => 'Riohacha', 'fuera' => false]);

    // Los de aquí van todos antes que los de afuera, y cada quien ve primero los suyos.
    foreach ([[$maicao, 'Maicao'], [$riohacha, 'Riohacha'], ['', 'Maicao']] as [$desde, $ciudad]) {
        $fuera = $buscar('olimpica', $desde)->pluck('fuera')->all();
        expect($buscar('olimpica', $desde)[0]['ciudad'])->toBe($ciudad)
            ->and($fuera)->toContain(true)->toBe(collect($fuera)->sort()->values()->all());
    }

    // Si se escribe la ciudad, primero esa.
    expect($buscar('olimpica riohacha', $maicao)[0])->toMatchArray(['ciudad' => 'Riohacha', 'fuera' => true])
        ->and($buscar('carrera 7 # 15-20 riohacha', $maicao)[0])->toMatchArray(['ciudad' => 'Riohacha', 'fuera' => true]);

    // Transporte busca igual.
    $this->getJson('/api/viajes/destinos?buscar=olimpica'.$riohacha)->assertOk()->assertJsonPath('resultados.0.ciudad', 'Riohacha');
});

it('de una tienda con varias sucursales salen todas, primero la más cercana', function () {
    $this->seed(LugaresMapaSeeder::class);
    $buscar = fn (string $q, string $desde) => collect($this->getJson('/api/mapa/buscar?buscar='.urlencode($q).$desde)->assertOk()->json('resultados'));

    $aras = $buscar('aras', '&lat=11.3749&lng=-72.2352')->where('nombre', 'Tiendas Ara')->values();
    // La de la Calle 12 también está en los mapas abiertos: sale una vez.
    expect($aras)->toHaveCount(5)
        ->and($aras[0]['detalle'])->toBe('Calle 8 # 8-27')
        ->and($buscar('ara', '&lat=11.3763&lng=-72.2526')[0]['detalle'])->toBe('Calle 14 # 27-33')
        ->and($buscar('d1', '&lat=11.378&lng=-72.24')->where('nombre', 'Tiendas D1')->where('ciudad', 'Maicao'))->toHaveCount(2)
        // En los mapas abiertos también hay varias.
        ->and($buscar('efecty', '&lat=11.545&lng=-72.915')->where('ciudad', 'Riohacha')->count())->toBeGreaterThan(1);
});

it('encuentra los lugares que agrega el administrador, por su nombre o por lo que son', function () {
    $this->seed(LugaresMapaSeeder::class);
    $this->seed(LugaresMapaSeeder::class);
    LugarReferencia::create(['nombre' => 'Donals Viejo', 'categoria' => 'comida', 'lat' => 11.38, 'lng' => -72.24, 'activo' => false]);

    $buscar = fn (string $q) => $this->getJson('/api/mapa/buscar?buscar='.urlencode($q))->assertOk();
    $buscar('donals')->assertJsonCount(1, 'resultados')
        ->assertJsonPath('resultados.0.nombre', 'Donals')->assertJsonPath('resultados.0.detalle', 'Calle 9 # 7-55')->assertJsonMissingPath('resultados.0.aproximado');
    // Un negocio parecido no le gana al que se llama así.
    Negocio::forceCreate(['user_id' => User::factory()->create()->id, 'nombre' => 'Donas Rosa', 'categoria' => 'Comida', 'direccion' => 'Calle 12',
        'barrio' => 'Centro', 'activo' => true, 'lat' => 11.377, 'lng' => -72.248, 'aprobado_at' => now()]);
    $buscar('donals')->assertJsonPath('resultados.0.nombre', 'Donals');
    $buscar('restaurante donals')->assertJsonPath('resultados.0.nombre', 'Donals');
    expect(LugarReferencia::where('nombre', 'Donals')->count())->toBe(1);
});
