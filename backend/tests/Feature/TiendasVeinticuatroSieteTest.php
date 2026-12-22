<?php

use App\Models\Negocio;
use App\Models\User;
use App\Support\HorarioNegocio;
use Database\Seeders\NegociosDemoSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

// vitrina:tiendas-24-7 deja las tiendas demo de la lista abiertas a toda hora,
// sin tocar los demás negocios, y con --sembrar crea las que falten.

beforeEach(function () {
    Storage::fake('public');
    $this->seed(RoleSeeder::class);
});

it('abre 24/7 las tiendas de la lista que ya existen y no toca las demás', function () {
    $this->seed(NegociosDemoSeeder::class);
    Negocio::query()->update(['activo' => false, 'horario' => json_encode(['lun' => ['abre' => '08:00', 'cierra' => '12:00']])]);
    $otro = Negocio::whereNotIn('nombre', NegociosDemoSeeder::ABIERTOS_24_7)->firstOrFail();

    $this->artisan('vitrina:tiendas-24-7')->assertSuccessful();

    $abiertas = Negocio::whereIn('nombre', NegociosDemoSeeder::ABIERTOS_24_7)->get();
    expect($abiertas)->toHaveCount(count(NegociosDemoSeeder::ABIERTOS_24_7))
        ->and(count(NegociosDemoSeeder::ABIERTOS_24_7))->toBeGreaterThanOrEqual(10);
    foreach ($abiertas as $negocio) {
        expect($negocio->activo)->toBeTrue($negocio->nombre)
            ->and(HorarioNegocio::esSiempre($negocio->horario))->toBeTrue($negocio->nombre);
    }
    expect($otro->fresh()->activo)->toBeFalse()
        ->and(HorarioNegocio::esSiempre($otro->fresh()->horario))->toBeFalse();
});

it('con --sembrar crea las que faltan y da celular y clave a sus dueños', function () {
    $ocupado = User::factory()->create(['telefono' => '3000000100']);
    $ajeno = $ocupado->negocio()->create(['nombre' => 'Jugos Maria', 'activo' => false]);

    $this->artisan('vitrina:tiendas-24-7', ['--sembrar' => true])->assertSuccessful();

    expect(Negocio::whereIn('nombre', NegociosDemoSeeder::ABIERTOS_24_7)->where('activo', true)->count())
        ->toBe(count(NegociosDemoSeeder::ABIERTOS_24_7))
        ->and($ajeno->fresh()->activo)->toBeFalse()
        ->and(Negocio::count())->toBe(count(NegociosDemoSeeder::ABIERTOS_24_7) + 1);

    $dueno = Negocio::where('nombre', 'Luna Bar')->firstOrFail()->user;
    expect($dueno->telefono)->toMatch('/^30000001\d\d$/')
        ->and($dueno->telefono)->not->toBe($ocupado->telefono)
        ->and(Hash::check('1920', $dueno->pin))->toBeTrue();

    // Otra vez no duplica nada.
    $this->artisan('vitrina:tiendas-24-7', ['--sembrar' => true])->assertSuccessful();
    expect(Negocio::count())->toBe(count(NegociosDemoSeeder::ABIERTOS_24_7) + 1);
});
