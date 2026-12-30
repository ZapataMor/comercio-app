<?php

namespace App\Support;

use App\Models\Conductor;
use App\Models\Pedido;
use App\Models\Salida;
use App\Models\User;
use App\Models\Viaje;

/**
 * Última posición del domiciliario en el mapa.
 *
 * La app del domiciliario la envía cada pocos segundos mientras está en turno,
 * lleva una entrega o le debe dinero a un negocio. Aquí se decide si se guarda y
 * si todavía sirve: una posición de hace más de VIGENCIA_MINUTOS no se muestra
 * (el GPS se apagó, se quedó sin datos...), para no pintar al domiciliario donde
 * ya no está. El negocio es la excepción: ve la última con su antigüedad.
 */
class UbicacionDomiciliario
{
    public const VIGENCIA_MINUTOS = 5;

    /**
     * ¿Debe compartir su ubicación? En turno, con una entrega en curso o
     * debiendo dinero; o, como conductor de Transporte, en línea o llevando
     * a un pasajero (es la misma posición para las dos cosas).
     */
    public static function debeCompartir(User $domiciliario): bool
    {
        return $domiciliario->en_turno
            || self::tieneEntregaEnCurso($domiciliario)
            || self::conduce($domiciliario)
            || self::debeDinero($domiciliario);
    }

    /** Conductor de Transporte en línea, con un viaje en curso o en la carretera con uno programado. */
    public static function conduce(User $u): bool
    {
        return Conductor::where('user_id', $u->id)->where('en_linea', true)->exists()
            || Viaje::where('conductor_id', $u->id)->whereIn('estado', Viaje::CON_CONDUCTOR)->exists()
            || Salida::where('conductor_id', $u->id)->enVivo()->exists();
    }

    public static function tieneEntregaEnCurso(User $domiciliario): bool
    {
        return Pedido::where('domiciliario_id', $domiciliario->id)
            ->whereIn('estado', Pedido::EN_RUTA)
            ->exists();
    }

    /** ¿Hay un pedido en efectivo cuyo dinero el negocio aún no confirma? */
    public static function debeDinero(User $domiciliario): bool
    {
        return Pedido::where('domiciliario_id', $domiciliario->id)
            ->where('estado', 'entregado')
            ->where('metodo_pago', 'efectivo')
            ->where(fn ($q) => $q->whereNull('dinero_estado')->orWhere('dinero_estado', '!=', 'recibido'))
            ->where('recogido_at', '>=', now()->subHours((int) config('reputacion.horas_para_confirmar_dinero')))
            ->exists();
    }

    public static function guardar(User $domiciliario, float $lat, float $lng): void
    {
        $domiciliario->forceFill([
            'ubicacion_lat' => $lat,
            'ubicacion_lng' => $lng,
            'ubicacion_at' => now(),
        ])->save();
    }

    public static function borrar(User $domiciliario): void
    {
        $domiciliario->forceFill([
            'ubicacion_lat' => null,
            'ubicacion_lng' => null,
            'ubicacion_at' => null,
        ])->save();
    }

    /** Más cerca que esto de la casa del vendedor, el cliente todavía no ve al domiciliario. */
    private const METROS_CASA_VENDEDOR = 200;

    /**
     * Lo que ve el cliente mientras le llevan el pedido. Si el vendedor trabaja
     * desde su casa, solo cuando el domiciliario ya se alejó de ella: verlo
     * salir en el mapa diría dónde vive.
     *
     * @return array{lat: float, lng: float, hace_segundos: int}|null
     */
    public static function paraCliente(Pedido $pedido): ?array
    {
        $donde = in_array($pedido->estado, ['recogido', 'en_camino'], true) ? self::de($pedido->domiciliario) : null;
        $n = $pedido->negocio;
        if (! $donde || ! $n?->desde_casa) {
            return $donde;
        }

        return $pedido->estado === 'en_camino' && $n->tieneUbicacion()
            && LugaresCercanos::metros($n->lat, $n->lng, $donde['lat'], $donde['lng']) > self::METROS_CASA_VENDEDOR
            ? $donde : null;
    }

    /**
     * Posición vigente para la app, o null si no hay o ya es vieja. Con
     * `$aunqueSeaVieja` devuelve la última que haya.
     *
     * @return array{lat: float, lng: float, hace_segundos: int}|null
     */
    public static function de(?User $domiciliario, bool $aunqueSeaVieja = false): ?array
    {
        if (! $domiciliario || $domiciliario->ubicacion_at === null || $domiciliario->ubicacion_lat === null) {
            return null;
        }

        $at = $domiciliario->ubicacion_at;
        if (! $aunqueSeaVieja && $at->lt(now()->subMinutes(self::VIGENCIA_MINUTOS))) {
            return null;
        }

        return [
            'lat' => (float) $domiciliario->ubicacion_lat,
            'lng' => (float) $domiciliario->ubicacion_lng,
            'hace_segundos' => (int) max(0, $at->diffInSeconds(now())),
        ];
    }
}
