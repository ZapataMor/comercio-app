<?php

namespace Database\Seeders;

use App\Models\LugarReferencia;
use App\Support\Direcciones;
use Illuminate\Database\Seeder;

/**
 * Sitios reales de Maicao sin cuenta en Vitrina que no traen los mapas
 * abiertos. El punto sale de su dirección. De una tienda con varias sucursales
 * van todas, con el mismo nombre. Se puede repetir: no duplica ni pisa lo que
 * el administrador haya corregido en «Lugares cercanos».
 */
class LugaresMapaSeeder extends Seeder
{
    private const LUGARES = [
        ['Donals', 'comida', 'Calle 9 # 7-55'],
        ['Tiendas Ara', 'supermercado', 'Calle 8 # 8-27'],
        ['Tiendas Ara', 'supermercado', 'Calle 12 # 13-58'],
        ['Tiendas Ara', 'supermercado', 'Calle 14 # 27-33'],
        ['Tiendas Ara', 'supermercado', 'Calle 16 # 6-34'],
        ['Tiendas Ara', 'supermercado', 'Calle 17 # 18-54'],
        ['Tiendas D1', 'supermercado', 'Calle 11 # 10-70'],
        ['Tiendas D1', 'supermercado', 'Calle 16 # 6-18'],
    ];

    public function run(): void
    {
        foreach (self::LUGARES as [$nombre, $categoria, $direccion]) {
            $punto = Direcciones::ubicar($direccion);
            if ($punto && ! $punto['aproximado']) {
                LugarReferencia::firstOrCreate(['nombre' => $nombre, 'direccion' => $direccion], [
                    'categoria' => $categoria, 'lat' => $punto['lat'], 'lng' => $punto['lng'],
                ]);
            }
        }
    }
}
