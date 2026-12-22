<?php

namespace App\Console\Commands;

use App\Models\Negocio;
use App\Models\User;
use App\Support\HorarioNegocio;
use Database\Seeders\ImagenesDemoSeeder;
use Database\Seeders\NegociosDemoSeeder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;

/**
 * Deja abiertas las 24 horas, todos los días, las tiendas demo de
 * NegociosDemoSeeder::ABIERTOS_24_7, para que a cualquier hora haya dónde pedir.
 *
 * Solo toca esas tiendas (por nombre): nunca los negocios de probadores ni
 * Grumar. Con --sembrar crea las que falten con el catálogo demo y fotos
 * reales, y a cada dueño nuevo sin celular le da uno libre desde --desde con
 * la clave de prueba, para poder entrar a atender los pedidos.
 *
 * Se puede correr varias veces.
 */
class TiendasVeinticuatroSiete extends Command
{
    protected $signature = 'vitrina:tiendas-24-7
        {--sembrar : Crear con el catálogo demo las tiendas que falten}
        {--desde=3000000100 : Primer celular para los dueños nuevos (se salta los ocupados)}
        {--clave=1920 : Clave de 4 números de los dueños nuevos}';

    protected $description = 'Deja las tiendas demo de la lista abiertas 24/7 (y con --sembrar crea las que falten)';

    public function handle(): int
    {
        $desde = (string) $this->option('desde');
        $clave = (string) $this->option('clave');
        if (! preg_match('/\A3\d{9}\z/', $desde) || ! preg_match('/\A\d{4}\z/', $clave)) {
            $this->error('--desde debe ser un celular de 10 dígitos que empiece por 3, y --clave 4 números.');

            return self::FAILURE;
        }

        $nombres = NegociosDemoSeeder::ABIERTOS_24_7;
        $faltan = array_values(array_diff($nombres, Negocio::whereIn('nombre', $nombres)->pluck('nombre')->all()));

        if ($faltan !== [] && $this->option('sembrar')) {
            (new NegociosDemoSeeder)->solo($faltan)->run();
            $nuevos = Negocio::whereIn('nombre', $faltan)->get();
            $this->darCelulares($nuevos->pluck('user_id')->unique()->all(), (int) $desde, $clave);
            (new ImagenesDemoSeeder)->soloNegocios($nuevos->pluck('id')->all())->setCommand($this)->run();
            $this->info('Creadas: '.implode(', ', $faltan).'.');
        } elseif ($faltan !== []) {
            $this->warn('No existen (usa --sembrar para crearlas): '.implode(', ', $faltan).'.');
        }

        $filas = [];
        foreach (Negocio::with('user')->whereIn('nombre', $nombres)->orderBy('id')->get() as $negocio) {
            $negocio->forceFill([
                'horario' => HorarioNegocio::normalizar([HorarioNegocio::SIEMPRE => true]),
                'activo' => true,
                'activo_cambiado_at' => now(),
                // Un cierre ajustado o preguntado del horario viejo ya no vale.
                'cierre_original' => null,
                'cierre_ajustado' => null,
                'cierre_preguntado' => null,
            ])->save();

            $filas[] = [
                $negocio->id,
                $negocio->nombre,
                $negocio->user?->telefono ?? '—',
                $negocio->archivado_at || $negocio->desactivado_at ? 'Archivado o desactivado' : 'Abierto 24/7',
            ];
        }

        $this->table(['Id', 'Tienda', 'Celular del dueño', 'Estado'], $filas);

        return self::SUCCESS;
    }

    /** A los dueños sin celular les da uno libre (verificado) y la clave de prueba. */
    private function darCelulares(array $ids, int $numero, string $clave): void
    {
        $pin = Hash::make($clave);
        foreach (User::whereIn('id', $ids)->whereNull('telefono')->orderBy('id')->get() as $user) {
            while (User::where('telefono', (string) $numero)->exists()) {
                $numero++;
            }
            $user->forceFill([
                'telefono' => (string) $numero,
                'telefono_verificado_at' => now(),
                'pin' => $pin,
                'pin_fallidos' => 0,
            ])->save();
        }
    }
}
