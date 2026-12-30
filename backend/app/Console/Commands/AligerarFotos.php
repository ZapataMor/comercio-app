<?php

namespace App\Console\Commands;

use App\Support\FotoOptimizada;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;

/**
 * Aligera las fotos que se subieron antes de que la app las optimizara:
 * las achica a 1600 px de lado mayor, las endereza y las recomprime en su
 * mismo formato y con el mismo nombre (así no hay que tocar la base de
 * datos). Solo reescribe la foto si queda más liviana. Las que se suben
 * desde ahora ya llegan optimizadas (FotoOptimizada).
 *
 * Revisa todo el disco público y, en el privado, solo las carpetas de fotos
 * (nunca las hojas de vida). Se puede correr las veces que se quiera.
 */
class AligerarFotos extends Command
{
    protected $signature = 'vitrina:aligerar-fotos
        {--probar : Solo dice cuánto se ahorraría, sin cambiar nada}
        {--force : No preguntar antes de cambiar}';

    protected $description = 'Achica y recomprime las fotos ya subidas para que las páginas carguen más rápido';

    /** Carpetas del disco privado que guardan fotos. */
    private const CARPETAS_PRIVADAS = ['conductores', 'domiciliarios', 'referencias-entrega', 'comprobantes', 'comprobantes-reembolso', 'pre-registros'];

    private const EXTENSIONES = ['jpg', 'jpeg', 'png', 'webp'];

    public function handle(): int
    {
        $probar = (bool) $this->option('probar');
        if (! $probar && ! $this->option('force') && ! $this->confirm('Se reescribirán las fotos que se puedan aligerar (mismo nombre, menos peso). ¿Seguir?')) {
            return self::FAILURE;
        }

        $fotos = collect(Storage::disk('public')->allFiles())->map(fn ($r) => ['public', $r]);
        foreach (self::CARPETAS_PRIVADAS as $carpeta) {
            $fotos = $fotos->concat(collect(Storage::disk('local')->allFiles($carpeta))->map(fn ($r) => ['local', $r]));
        }
        $fotos = $fotos->filter(fn ($f) => in_array(strtolower(pathinfo($f[1], PATHINFO_EXTENSION)), self::EXTENSIONES, true))->values();

        $aligeradas = 0;
        $ahorro = 0;
        $barra = $this->output->createProgressBar($fotos->count());
        foreach ($fotos as [$disco, $ruta]) {
            $menos = FotoOptimizada::aligerarGuardada($ruta, $disco, $probar);
            if ($menos > 0) {
                $aligeradas++;
                $ahorro += $menos;
            }
            $barra->advance();
        }
        $barra->finish();
        $this->newLine(2);

        $mb = number_format($ahorro / 1024 / 1024, 1, ',', '.');
        $this->info($probar
            ? "Se podrían aligerar {$aligeradas} de {$fotos->count()} fotos: {$mb} MB menos. Corre sin --probar para hacerlo."
            : "Listo: {$aligeradas} de {$fotos->count()} fotos quedaron más livianas ({$mb} MB menos).");

        return self::SUCCESS;
    }
}
