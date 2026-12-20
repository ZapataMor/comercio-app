<?php

namespace App\Console\Commands;

use App\Support\FotoOptimizada;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class PrepararTarjetas extends Command
{
    protected $signature = 'vitrina:preparar-tarjetas';

    protected $description = 'Prepara vistas ligeras de las fotos del catálogo sin cambiar las originales';

    public function handle(): int
    {
        if (! function_exists('imagewebp')) {
            $this->error('Se necesita GD con WebP para generar las miniaturas.');

            return self::FAILURE;
        }

        foreach (['negocios', 'productos'] as $tabla) {
            $nuevas = 0;
            $fotos = DB::table($tabla)->select('id', 'imagen')->whereNotNull('imagen')
                ->when($tabla === 'productos', fn ($q) => $q->whereNull('deleted_at'))
                ->lazyById(200);
            foreach ($fotos as $foto) {
                if (FotoOptimizada::prepararTarjeta($foto->imagen)) {
                    $nuevas++;
                }
            }
            $this->info("Miniaturas nuevas de $tabla: $nuevas");
        }

        return self::SUCCESS;
    }
}
