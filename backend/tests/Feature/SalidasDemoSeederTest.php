<?php

use App\Models\Salida;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SalidasDemoSeeder;
use Illuminate\Support\Facades\Storage;

test('siembra viajes visibles, con conductores que no son domiciliarios, y no los duplica', function () {
    Storage::fake('local');
    $this->seed(RoleSeeder::class);
    $this->seed(SalidasDemoSeeder::class);
    $this->seed(SalidasDemoSeeder::class);

    expect(Salida::count())->toBe(4)
        ->and(User::where('telefono', 'like', '399000000%')->count())->toBe(4)
        ->and(User::role('domiciliario')->count())->toBe(0);

    $personas = $this->getJson('/api/salidas?tipo=personas')->assertOk()->json('salidas');
    expect(array_column($personas, 'restantes'))->toBe([3, 0, 4]);
    expect($this->getJson('/api/salidas?tipo=carga')->assertOk()->json('salidas.0.restantes'))->toBe(4);
});
