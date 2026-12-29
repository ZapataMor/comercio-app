<?php

use App\Models\User;
use App\Models\Viaje;
use App\Support\UbicacionDomiciliario;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SalidasDemoSeeder;
use Database\Seeders\SolicitudesViajeDemoSeeder;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

test('siembra solicitudes que el conductor del carro ve cerca, y no las duplica', function () {
    Storage::fake('local');
    $this->seed([RoleSeeder::class, SalidasDemoSeeder::class, SolicitudesViajeDemoSeeder::class, SolicitudesViajeDemoSeeder::class]);
    expect(Viaje::count())->toBe(6);

    $carlos = User::where('telefono', '3990000002')->firstOrFail();
    $carlos->conductor()->update(['en_linea' => true]);
    UbicacionDomiciliario::guardar($carlos, 11.3779, -72.2395);
    Sanctum::actingAs($carlos->fresh());

    expect($this->getJson('/api/conductor/solicitudes')->assertOk()->json('solicitudes.*.pasajero.nombre'))->toHaveCount(3);
});
