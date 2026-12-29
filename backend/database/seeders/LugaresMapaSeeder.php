<?php

namespace Database\Seeders;

use App\Models\LugarReferencia;
use App\Support\Direcciones;
use Illuminate\Database\Seeder;

/**
 * Sitios reales de Maicao sin cuenta en Vitrina que no traen los mapas
 * abiertos. El punto sale de su dirección. Se puede repetir: no duplica ni pisa
 * lo que el administrador haya corregido en «Lugares cercanos».
 */
class LugaresMapaSeeder extends Seeder
{
    private const LUGARES = [
        ['Donals', 'comida', 'Calle 9 # 7-55'],
    ];

    public function run(): void
    {
        foreach (self::LUGARES as [$nombre, $categoria, $direccion]) {
            $punto = Direcciones::ubicar($direccion);
            if ($punto && ! $punto['aproximado']) {
                LugarReferencia::firstOrCreate(['nombre' => $nombre], [
                    'categoria' => $categoria, 'direccion' => $direccion, 'lat' => $punto['lat'], 'lng' => $punto['lng'],
                ]);
            }
        }
    }
}
