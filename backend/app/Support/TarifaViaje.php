<?php

namespace App\Support;

use App\Models\Conductor;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Cuánto mide un viaje y cuánto se sugiere pagar por él en moto, carro o con
 * carga. Es solo una guía para que nadie ofrezca de menos ni cobre de más:
 * el precio lo acuerdan pasajero y conductor.
 *
 * La distancia es por calles (el mismo servidor de rutas de «Cómo llegar»);
 * si no responde, se estima con la línea recta y un
 * recargo por las vueltas de las calles.
 */
class TarifaViaje
{
    /** Las calles no van en línea recta: ~35 % más de recorrido. */
    private const FACTOR_CALLES = 1.35;

    /** Velocidad media para estimar el tiempo sin servidor de rutas (km/h). */
    public const KMH = 28;

    /** Por carretera se va más derecho y más rápido que por las calles. */
    private const FACTOR_CARRETERA = 1.2;

    private const KMH_CARRETERA = 60;

    /** Los precios se redondean a esto (no hay monedas de menos en la calle). */
    public const REDONDEO = 500;

    /**
     * `$cuando`: para más tarde, con el recargo de esa hora. `$parada`: pasa
     * primero por ahí; se suman los dos tramos y lo que se espera.
     *
     * @param  array{lat: float, lng: float}  $desde
     * @param  array{lat: float, lng: float}  $hasta
     * @param  array{lat: float, lng: float}|null  $parada
     * @return array{distancia_m: int, duracion_s: int, linea: list<array{0: float, 1: float}>|null, precios: array<string, int>, recargo_noche_pct: int, no_disponibles: list<string>}
     */
    public static function cotizar(array $desde, array $hasta, ?Carbon $cuando = null, ?array $parada = null): array
    {
        $tramos = $parada ? [self::tramo($desde, $parada), self::tramo($parada, $hasta)] : [self::tramo($desde, $hasta)];
        $metros = array_sum(array_column($tramos, 'metros'));
        $segundos = array_sum(array_column($tramos, 'segundos')) + ($parada ? 60 * (int) config('viajes.parada_minutos') : 0);
        $lineas = array_column($tramos, 'linea');

        return [
            'distancia_m' => $metros,
            'duracion_s' => $segundos,
            // Si falta la de un tramo, la app une los puntos con rectas.
            'linea' => in_array(null, $lineas, true) ? null : array_merge(...$lineas),
            'precios' => collect(Conductor::VEHICULOS)
                ->mapWithKeys(fn (string $v) => [$v => self::sugerido($v, $metros, $segundos, $cuando)])->all(),
            // Para decirle al pasajero por qué de noche cuesta más.
            'recargo_noche_pct' => AjustesTransporte::recargo($cuando),
            'no_disponibles' => self::otroMunicipio($desde, $hasta, $parada) ? config('viajes.solo_ciudad') : [],
        ];
    }

    /** @return array{metros: int, segundos: int, linea: list<array{0: float, 1: float}>|null} */
    private static function tramo(array $desde, array $hasta): array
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

        $lejos = self::otroMunicipio($desde, $hasta);
        $metros = $ruta['distancia_m'] ?? (int) round($recta * ($lejos ? self::FACTOR_CARRETERA : self::FACTOR_CALLES) * 1000);
        $segundos = $ruta['duracion_s'] ?? (int) round($metros / 1000 / ($lejos ? self::KMH_CARRETERA : self::KMH) * 3600);

        return ['metros' => $metros, 'segundos' => $segundos, 'linea' => $ruta['linea'] ?? null];
    }

    /** ¿Queda tan lejos (el destino o la parada) que es un viaje a otro municipio? */
    public static function otroMunicipio(array $desde, array $hasta, ?array $parada = null): bool
    {
        return collect([$hasta, $parada])->filter()
            ->contains(fn (array $p) => TiempoEntrega::km($desde['lat'], $desde['lng'], $p['lat'], $p['lng']) > (float) config('viajes.ciudad_km'));
    }

    /** Precio sugerido para un vehículo: arranque + kilómetros + minutos, nunca menos que la mínima, y el recargo si es de noche. */
    public static function sugerido(string $vehiculo, int $metros, int $segundos, ?Carbon $cuando = null): int
    {
        $t = AjustesTransporte::tarifas()[$vehiculo];
        $precio = $t['base'] + $t['km'] * $metros / 1000 + $t['minuto'] * $segundos / 60;

        return self::redondear(max($t['minima'], self::redondear($precio)) * (100 + AjustesTransporte::recargo($cuando)) / 100);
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
