<?php

namespace App\Console\Commands;

use App\Support\Resenas;
use Illuminate\Console\Command;

/**
 * Corrige las tiendas y productos que anuncian más (o menos) reseñas de las que
 * tienen. No borra ni cambia ninguna reseña: solo vuelve a contarlas.
 */
class CuadrarResenas extends Command
{
    protected $signature = 'vitrina:cuadrar-resenas';

    protected $description = 'Vuelve a contar las reseñas de las tiendas y productos cuyo total no coincide';

    public function handle(): int
    {
        $this->info('Corregidos: '.Resenas::cuadrar().'.');

        return self::SUCCESS;
    }
}
