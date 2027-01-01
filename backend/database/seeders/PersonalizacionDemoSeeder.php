<?php

namespace Database\Seeders;

use App\Models\Negocio;
use App\Support\Personalizacion;
use Illuminate\Database\Seeder;

/**
 * Características de ejemplo en productos y servicios demo, para ver cómo el
 * cliente elige cómo quiere su torta o su cita. Solo toca los que aún no tienen
 * ninguna: se puede correr varias veces.
 */
class PersonalizacionDemoSeeder extends Seeder
{
    public function run(): void
    {
        foreach (self::ejemplos() as $negocio => $porNombre) {
            // En el servidor de pruebas los negocios demo llevan « - prueba» al final.
            Negocio::whereIn('nombre', [$negocio, "{$negocio} - prueba"])->get()->each(function (Negocio $n) use ($porNombre) {
                foreach ($porNombre as $nombre => $caracteristicas) {
                    foreach ([$n->productos(), $n->servicios()] as $catalogo) {
                        $catalogo->where('nombre', $nombre)->whereNull('personalizacion')->get()
                            ->each(fn ($m) => $m->update(['personalizacion' => Personalizacion::limpiar($caracteristicas)]));
                    }
                }
            });
        }
    }

    /** @return array<string, array<string, array<int, array<string, mixed>>>> Negocio => producto o servicio => características. */
    private static function ejemplos(): array
    {
        return [
            'Panaderia La Espiga' => [
                'Torta de chocolate por libra' => [
                    self::una('Relleno', ['Arequipe' => 0, 'Mora' => 0, 'Crema pastelera' => 0, 'Nutella' => 6000]),
                    self::una('Color de la cobertura', ['Chocolate' => 0, 'Blanco' => 0, 'Rosado' => 0, 'Azul' => 0]),
                    ['nombre' => 'Decoración', 'tipo' => 'varias', 'obligatoria' => false, 'maximo' => 2, 'opciones' => self::opciones(['Fresas' => 5000, 'Chispas de colores' => 0, 'Flores de crema' => 4000])],
                    ['nombre' => 'Mensaje en la torta', 'tipo' => 'texto', 'obligatoria' => false],
                ],
            ],
            'Mascotas Felices' => [
                'Baño y peluquería canina' => [
                    self::una('Tamaño de la mascota', ['Pequeña' => 0, 'Mediana' => 10000, 'Grande' => 25000]),
                    ['nombre' => 'Aparte', 'tipo' => 'varias', 'obligatoria' => false, 'maximo' => null, 'opciones' => self::opciones(['Baño antipulgas' => 12000, 'Perfume' => 0, 'Moño o pañoleta' => 3000])],
                    ['nombre' => 'Algo que debamos saber', 'tipo' => 'texto', 'obligatoria' => false],
                ],
            ],
        ];
    }

    /** @param array<string, int> $opciones */
    private static function una(string $nombre, array $opciones): array
    {
        return ['nombre' => $nombre, 'tipo' => 'una', 'obligatoria' => true, 'opciones' => self::opciones($opciones)];
    }

    /** @param array<string, int> $opciones Nombre => lo que suma. */
    private static function opciones(array $opciones): array
    {
        return array_map(fn (string $n, int $p) => ['nombre' => $n, 'precio' => $p, 'disponible' => true], array_keys($opciones), $opciones);
    }
}
