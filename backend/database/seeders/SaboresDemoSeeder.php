<?php

namespace Database\Seeders;

use App\Models\Negocio;
use App\Models\Producto;
use Illuminate\Database\Seeder;

/**
 * Sabores de la heladería demo, para ver cómo el cliente reparte las bolas. Solo
 * toca los productos que aún no tienen lista: se puede correr varias veces.
 */
class SaboresDemoSeeder extends Seeder
{
    private const SABORES = ['Vainilla', 'Chocolate', 'Fresa', 'Arequipe', 'Mora', 'Ron con pasas', 'Maracuyá', 'Limón'];

    /** Producto => bolas que trae. */
    private const PRODUCTOS = ['Cono de una bola' => 1, 'Vaso de dos bolas' => 2, 'Banana split' => 3];

    public function run(): void
    {
        // En el servidor de pruebas los negocios demo llevan « - prueba» al final.
        Negocio::whereIn('nombre', ['Helados La Nieve', 'Helados La Nieve - prueba'])->get()->each(function (Negocio $negocio) {
            $lista = $negocio->listasSabores()->firstOrCreate(['nombre' => 'Sabores de helado'], [
                'sabores' => array_map(fn ($s) => ['nombre' => $s, 'disponible' => true], self::SABORES),
            ]);
            $negocio->productos()->whereIn('nombre', array_keys(self::PRODUCTOS))->whereNull('lista_sabores_id')->get()
                ->each(fn (Producto $p) => $p->update([
                    'lista_sabores_id' => $lista->id,
                    'porciones_sabor' => self::PRODUCTOS[$p->nombre],
                    'unidad_sabor' => 'bola',
                    // «Helado de fresa» ya no es un ingrediente: ahora se elige.
                    'atributos' => array_values(array_filter($p->atributos ?? [], fn ($a) => ! str_starts_with($a, 'Helado'))),
                    'extras' => array_map(fn ($e) => $e['nombre'] === 'Bola adicional' ? $e + ['con_sabor' => true] : $e, $p->extras ?? []),
                ]));
        });
    }
}
