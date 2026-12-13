<?php

namespace App\Console\Commands;

use Database\Seeders\ImagenesDemoSeeder;
use Illuminate\Console\Command;

/**
 * Pone las fotos reales de prueba (database/seeders/imagenes/catalogo) a los
 * negocios y productos del catálogo demo. Solo cambia fotos vacías o de demo,
 * nunca una que subió una persona. En el servidor de pruebas se limita a los
 * negocios de prueba con --negocio.
 */
class FotosDePrueba extends Command
{
    protected $signature = 'vitrina:fotos-de-prueba
        {--negocio=* : Solo estos negocios (id); sin esto, todos}';

    protected $description = 'Pone fotos reales de prueba a los negocios y productos del catálogo demo';

    public function handle(): int
    {
        $seeder = new ImagenesDemoSeeder;
        $ids = array_filter(array_map('intval', (array) $this->option('negocio')));
        if ($ids !== []) {
            $seeder->soloNegocios($ids);
        }
        $seeder->setCommand($this);
        $seeder->run();

        return self::SUCCESS;
    }
}
