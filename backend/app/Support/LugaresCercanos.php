<?php

namespace App\Support;

use App\Models\LugarReferencia;
use App\Models\Negocio;
use Illuminate\Support\Str;

/**
 * «¿Qué hay cerca?» de una propiedad: los lugares del administrador (D1, ARA,
 * gasolineras…) y los negocios de Vitrina a menos de MAX_CUADRAS, del más
 * cercano al más lejano. La app filtra por cuadras sin volver a preguntar.
 *
 * Una cuadra se cuenta como METROS_CUADRA en línea recta (las de Maicao
 * miden entre 80 y 110 m).
 */
class LugaresCercanos
{
    public const METROS_CUADRA = 100;

    public const MAX_CUADRAS = 5;

    /** Tope de lugares por propiedad: en el centro puede haber muchísimos. */
    public const MAX_LUGARES = 150;

    /** Palabras del tipo de negocio (en slug) que lo ponen en cada categoría. */
    private const PALABRAS = [
        'supermercado' => ['supermercado', 'minimercado', 'autoservicio', 'mercado'],
        'tienda' => ['tienda', 'abarrote', 'viveres', 'graneros', 'granero'],
        'salud' => ['drogueria', 'farmacia', 'clinica', 'hospital', 'consultorio', 'odontolog', 'optica', 'laboratorio', 'veterinaria'],
        'gasolinera' => ['gasolin', 'combustible', 'estacion-de-servicio'],
        'llanteria' => ['llanter', 'taller', 'repuesto', 'mecanic', 'lavadero', 'montallanta'],
        'peluqueria' => ['peluquer', 'barber', 'belleza', 'salon-de-belleza', 'spa', 'unas', 'estetica'],
        'comida' => ['restaurante', 'comida', 'cafe', 'panaderia', 'heladeria', 'postre', 'asadero', 'pizzer', 'bar', 'fruteria', 'carniceria'],
        'ferreteria' => ['ferreter', 'construccion'],
        'banco' => ['banco', 'cajero', 'corresponsal'],
        'colegio' => ['colegio', 'escuela', 'universidad', 'jardin-infantil', 'papeleria'],
    ];

    /**
     * @return list<array<string, mixed>>
     */
    public static function de(float $lat, float $lng): array
    {
        $radio = self::METROS_CUADRA * self::MAX_CUADRAS;
        // Primero un recuadro (usa el índice); luego la distancia de verdad.
        $dLat = $radio / 111320;
        $dLng = $radio / (111320 * max(cos(deg2rad($lat)), 0.01));
        $caja = fn ($q) => $q->whereBetween('lat', [$lat - $dLat, $lat + $dLat])->whereBetween('lng', [$lng - $dLng, $lng + $dLng]);

        $lugares = LugarReferencia::query()->where('activo', true)->tap($caja)->get()
            ->map(fn (LugarReferencia $l) => [
                'clave' => 'r'.$l->id,
                'origen' => 'referencia',
                'id' => $l->id,
                'nombre' => $l->nombre,
                'categoria' => $l->categoria,
                'categoria_texto' => LugarReferencia::CATEGORIAS[$l->categoria] ?? 'Otro',
                'detalle' => $l->direccion,
                'lat' => $l->lat,
                'lng' => $l->lng,
            ]);

        $negocios = Negocio::query()->publicos()->whereNotNull('lat')->whereNotNull('lng')->tap($caja)
            ->with('tiposNegocio')->get()
            ->map(function (Negocio $n) {
                $tipos = $n->tiposNegocio->pluck('nombre')->all() ?: array_filter([$n->categoria]);
                $categoria = self::grupoDeNegocio($tipos);

                return [
                    'clave' => 'n'.$n->id,
                    'origen' => 'negocio',
                    'id' => $n->id,
                    'nombre' => $n->nombre,
                    'categoria' => $categoria,
                    'categoria_texto' => LugarReferencia::CATEGORIAS[$categoria],
                    'detalle' => $tipos[0] ?? $n->direccion,
                    'imagen' => $n->imagen ? '/storage/'.$n->imagen : null,
                    'lat' => (float) $n->lat,
                    'lng' => (float) $n->lng,
                ];
            });

        return $lugares->concat($negocios)
            ->map(fn (array $l) => $l + ['distancia_m' => (int) round(self::metros($lat, $lng, $l['lat'], $l['lng']))])
            ->filter(fn (array $l) => $l['distancia_m'] <= $radio)
            ->sortBy('distancia_m')
            ->take(self::MAX_LUGARES)
            ->values()
            ->all();
    }

    /** Categoría de un negocio según sus tipos ("Barbería" → peluqueria). */
    public static function grupoDeNegocio(array $tipos): string
    {
        foreach ($tipos as $tipo) {
            $slug = Str::slug((string) $tipo);
            foreach (self::PALABRAS as $grupo => $palabras) {
                foreach ($palabras as $palabra) {
                    if (preg_match('/(^|-)'.preg_quote($palabra, '/').'/', $slug)) {
                        return $grupo;
                    }
                }
            }
        }

        return 'otro';
    }

    /** Distancia en metros entre dos puntos (haversine). */
    public static function metros(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $rad = M_PI / 180;
        $a = sin(($lat2 - $lat1) * $rad / 2) ** 2
            + cos($lat1 * $rad) * cos($lat2 * $rad) * sin(($lng2 - $lng1) * $rad / 2) ** 2;

        return 2 * 6371000 * asin(min(1, sqrt($a)));
    }
}
