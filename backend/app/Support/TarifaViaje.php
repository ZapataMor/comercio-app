<?php

namespace App\Support;

use App\Models\Conductor;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Cuánto mide un viaje y cuánto se sugiere pagar por él en moto, carro o con
 * carga. Es solo una guía para que nadie ofrezca de menos ni cobre de más:
 * el precio lo acuerdan pasajero y conductor.
 *
 * La distancia es por calles (el mismo servidor de rutas de «Cómo llegar»);
 * si no responde o el viaje es largo, se estima con la línea recta y un
 * recargo por las vueltas de las calles.
 */
class TarifaViaje
{
    /** Las calles no van en línea recta: ~35 % más de recorrido. */
    private const FACTOR_CALLES = 1.35;

    /** Velocidad media para estimar el tiempo sin servidor de rutas (km/h). */
    public const KMH = 28;

    /** Los precios se redondean a esto (no hay monedas de menos en la calle). */
    public const REDONDEO = 500;

    /**
     * @param  array{lat: float, lng: float}  $desde
     * @param  array{lat: float, lng: float}  $hasta
     * @return array{distancia_m: int, duracion_s: int, linea: list<array{0: float, 1: float}>|null, precios: array<string, int>, recargo_noche_pct: int}
     */
    public static function cotizar(array $desde, array $hasta): array
    {
        $recta = TiempoEntrega::km($desde['lat'], $desde['lng'], $hasta['lat'], $hasta['lng']);
        $ruta = null;
        if ($recta <= RutaCalles::MAX_KM) {
            try {
                $ruta = RutaCalles::calcular($desde, $hasta, 'moto');
            } catch (Throwable $e) {
                // Sin servidor de rutas igual se puede pedir el viaje.
                Log::info('Viajes: sin ruta por calles, se estima. '.$e->getMessage());
            }
        }

        $metros = $ruta['distancia_m'] ?? (int) round($recta * self::FACTOR_CALLES * 1000);
        $segundos = $ruta['duracion_s'] ?? (int) round($metros / 1000 / self::KMH * 3600);

        return [
            'distancia_m' => $metros,
            'duracion_s' => $segundos,
            'linea' => $ruta['linea'] ?? null,
            'precios' => collect(Conductor::VEHICULOS)
                ->mapWithKeys(fn (string $v) => [$v => self::sugerido($v, $metros, $segundos)])->all(),
            // Para decirle al pasajero por qué de noche cuesta más.
            'recargo_noche_pct' => AjustesTransporte::recargo(),
        ];
    }

    /** Precio sugerido para un vehículo: arranque + kilómetros + minutos, nunca menos que la mínima, y el recargo si es de noche. */
    public static function sugerido(string $vehiculo, int $metros, int $segundos): int
    {
        $t = AjustesTransporte::tarifas()[$vehiculo];
        $precio = $t['base'] + $t['km'] * $metros / 1000 + $t['minuto'] * $segundos / 60;

        return self::redondear(max($t['minima'], self::redondear($precio)) * (100 + AjustesTransporte::recargo()) / 100);
    }

    /** Lo menos que puede ofrecer el pasajero por un viaje con este sugerido. */
    public static function ofertaMinima(string $vehiculo, int $sugerido): int
    {
        $pct = (int) config('viajes.oferta_minima_pct');

        return max(AjustesTransporte::tarifas()[$vehiculo]['minima'], self::redondear($sugerido * $pct / 100));
    }

    public static function ofertaMaxima(int $sugerido): int
    {
        return $sugerido * (int) config('viajes.oferta_maxima_veces');
    }

    /** Al múltiplo de 500 más cercano. */
    public static function redondear(float $precio): int
    {
        return (int) (round($precio / self::REDONDEO) * self::REDONDEO);
    }
}
