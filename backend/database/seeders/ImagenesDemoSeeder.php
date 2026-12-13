<?php

namespace Database\Seeders;

use App\Models\Negocio;
use App\Models\Producto;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Pone fotos reales de prueba a los negocios y productos del catálogo demo.
 *
 * Las fotos están en el repo (database/seeders/imagenes/catalogo): son fotos
 * de Wikimedia Commons con licencia libre, tomadas por personas (no hechas
 * con IA); autor y licencia de cada una en FUENTES.md. catalogo.json dice qué
 * foto lleva cada producto (por nombre) y cada tipo de negocio. No usa la red.
 *
 * Solo cambia fotos vacías o de demo (demo-*, tematico-* o las de este mismo
 * catálogo): nunca una foto que subió una persona. Se puede correr las veces
 * que se quiera. Con soloNegocios() se limita a unos negocios (servidor de
 * pruebas: comando vitrina:fotos-de-prueba).
 */
class ImagenesDemoSeeder extends Seeder
{
    public const CARPETA = 'catalogo-demo';

    /** @var array<int, int>|null */
    private ?array $soloNegocios = null;

    private int $negocios = 0;

    private int $productos = 0;

    /**
     * @param  array<int, int>  $ids
     */
    public function soloNegocios(array $ids): static
    {
        $this->soloNegocios = array_values(array_map('intval', $ids));

        return $this;
    }

    /**
     * @return array{negocios: int, productos: int}
     */
    public function resumen(): array
    {
        return ['negocios' => $this->negocios, 'productos' => $this->productos];
    }

    public function run(): void
    {
        $origen = getenv('IMAGENES_DEMO_ORIGEN') ?: database_path('seeders/imagenes/catalogo');
        $catalogo = json_decode((string) File::get("{$origen}/catalogo.json"), true);
        $fotosProducto = [];
        foreach ($catalogo['productos'] as $nombre => $archivo) {
            $fotosProducto[$this->clave($nombre)] = $archivo;
        }

        Negocio::query()
            ->with('tiposNegocio')
            ->when($this->soloNegocios !== null, fn ($q) => $q->whereIn('id', $this->soloNegocios))
            ->orderBy('id')
            ->get()
            ->each(function (Negocio $negocio) use ($catalogo, $origen) {
                if (! $this->puedeReemplazar($negocio->imagen)) {
                    return;
                }
                $grupo = $this->grupoNegocio(
                    $negocio->tiposNegocio->pluck('nombre')->implode(' ').' '.$negocio->categoria,
                    $negocio->nombre,
                );
                // Un tipo puede tener varias portadas: así no salen seis
                // restaurantes con la misma foto.
                $opciones = (array) ($catalogo['negocios'][$grupo] ?? []);
                $archivo = $opciones ? $opciones[$negocio->id % count($opciones)] : null;
                if ($archivo && ($ruta = $this->copiar($origen, 'negocios', $archivo))) {
                    if ($negocio->imagen !== $ruta) {
                        $negocio->forceFill(['imagen' => $ruta])->save();
                        $this->negocios++;
                    }
                }
            });

        Producto::withTrashed()
            ->when($this->soloNegocios !== null, fn ($q) => $q->whereIn('negocio_id', $this->soloNegocios))
            ->orderBy('id')
            ->get()
            ->each(function (Producto $producto) use ($fotosProducto, $origen) {
                $archivo = $fotosProducto[$this->clave($producto->nombre)] ?? null;
                if (! $archivo || ! $this->puedeReemplazar($producto->imagen)) {
                    return;
                }
                if (($ruta = $this->copiar($origen, 'productos', $archivo)) && $producto->imagen !== $ruta) {
                    $producto->forceFill(['imagen' => $ruta])->save();
                    $this->productos++;
                }
            });

        $this->command?->info("Fotos de prueba: {$this->negocios} negocios y {$this->productos} productos.");
    }

    /** Copia la foto al disco público (una sola vez) y devuelve su ruta. */
    private function copiar(string $origen, string $carpeta, string $archivo): ?string
    {
        $fuente = "{$origen}/{$carpeta}/{$archivo}";
        if (! File::exists($fuente)) {
            $this->command?->warn("Falta la foto {$carpeta}/{$archivo}");

            return null;
        }
        $ruta = "{$carpeta}/".self::CARPETA."/{$archivo}";
        $disco = Storage::disk('public');
        if (! $disco->exists($ruta) || $disco->size($ruta) !== File::size($fuente)) {
            $disco->put($ruta, File::get($fuente));
        }

        return $ruta;
    }

    private function puedeReemplazar(?string $ruta): bool
    {
        if (! $ruta) {
            return true;
        }
        $nombre = basename($ruta);

        return str_starts_with($nombre, 'demo-')
            || str_starts_with($nombre, 'tematico-')
            || str_contains($ruta, '/'.self::CARPETA.'/');
    }

    private function clave(string $nombre): string
    {
        return Str::of($nombre)->squish()->lower()->toString();
    }

    private function grupoNegocio(?string $tipos, string $nombre): string
    {
        $texto = Str::of(($tipos ?? '').' '.$nombre)->ascii()->lower()->toString();

        // El orden importa: «barbería» contiene «bar», «Farma Express» es
        // Droguería y Belleza, y Supermercado va antes que Minimercado.
        return match (true) {
            str_contains($texto, 'latoneria') || str_contains($texto, 'ornamentacion') => 'construccion',
            str_contains($texto, 'restaurante') || str_contains($texto, 'asadero') => 'restaurante',
            str_contains($texto, 'comidas rapidas') => 'comidas-rapidas',
            str_contains($texto, 'jugo') || str_contains($texto, 'cafeteria') => 'jugos',
            str_contains($texto, 'cafe') => 'cafe',
            str_contains($texto, 'barberia') => 'barberia',
            str_contains($texto, 'bar') => 'bar',
            str_contains($texto, 'helad') => 'heladeria',
            str_contains($texto, 'panader') => 'panaderia',
            str_contains($texto, 'papeler') => 'papeleria',
            str_contains($texto, 'construccion') => 'construccion',
            str_contains($texto, 'ferreter') => 'ferreteria',
            str_contains($texto, 'calzado') => 'calzado',
            str_contains($texto, 'ropa') || str_contains($texto, 'boutique') || str_contains($texto, 'moda') || str_contains($texto, 'deporte') => 'ropa',
            str_contains($texto, 'frut') || str_contains($texto, 'verdu') => 'fruteria',
            str_contains($texto, 'carn') => 'carniceria',
            str_contains($texto, 'drogu') || str_contains($texto, 'farma') => 'drogueria',
            str_contains($texto, 'licor') => 'licoreria',
            str_contains($texto, 'tecnolog') || str_contains($texto, 'celular') => 'tecnologia',
            str_contains($texto, 'belleza') || str_contains($texto, 'cosmetic') => 'belleza',
            str_contains($texto, 'mascota') || str_contains($texto, 'veterinari') => 'mascotas',
            str_contains($texto, 'optica') => 'optica',
            str_contains($texto, 'moto') || str_contains($texto, 'repuesto') => 'motos',
            str_contains($texto, 'supermercado') => 'supermercado',
            default => 'minimercado',
        };
    }
}
