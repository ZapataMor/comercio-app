<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Artisan;

/**
 * Negocio de prueba «Grumar», la latonería del señor Ismael (primer cliente
 * de Vitrina Gestión): dueño, 3 sedes, 21 trabajadores, catálogo, inventario
 * y producción. Todo lo arma el comando vitrina:grumar-de-prueba, que es la
 * única fuente de esos datos; este seeder solo lo llama para que salga
 * también con `php artisan migrate:fresh --seed`.
 *
 * Ismael entra con el celular 3000000032 y la clave 1920 (o grumar@demo.co /
 * password123); los trabajadores, 3300000001 a 3300000021 con la misma clave.
 * Si Grumar ya existe no hace nada.
 */
class GrumarDemoSeeder extends Seeder
{
    public function run(): void
    {
        Artisan::call('vitrina:grumar-de-prueba', [], $this->command?->getOutput());
    }
}
