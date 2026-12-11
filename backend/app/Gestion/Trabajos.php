<?php

namespace App\Gestion;

use App\Models\Cotizacion;
use App\Models\ModeloProduccion;
use App\Models\Negocio;
use App\Models\Produccion;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Trabajos en curso de «Pedidos a la medida»: una cotización aprobada.
 *
 * por_empezar → en_produccion → listo → entregado, y se puede volver un paso
 * atrás si se marcó por error. Mientras no se entregue se le cambian la fecha
 * de entrega y la prioridad (urgente, alta, normal).
 *
 * «Mandar a producción» crea una producción en Inventario y producción
 * enlazada al trabajo (con un modelo y sus materiales, o solo el nombre).
 * Cuando esa producción se termina, queda como encargo (no va al catálogo) y
 * el trabajo pasa a listo (Etapas::terminar).
 *
 * Al entregarlo empieza la garantía (los meses que decía la cotización).
 */
final class Trabajos
{
    public const PERMISO = 'medida.trabajos';

    private const ORDEN = ['por_empezar', 'en_produccion', 'listo', 'entregado'];

    /** Avanza o retrocede un paso: empezar, listo, entregar o volver. */
    public static function mover(Cotizacion $trabajo, string $accion): Cotizacion
    {
        $actual = $trabajo->trabajo_estado;
        $destino = match ($accion) {
            'empezar' => $actual === 'por_empezar' ? 'en_produccion' : null,
            'listo' => in_array($actual, ['por_empezar', 'en_produccion'], true) ? 'listo' : null,
            'entregar' => in_array($actual, ['en_produccion', 'listo'], true) ? 'entregado' : null,
            'volver' => ($i = array_search($actual, self::ORDEN, true)) ? self::ORDEN[$i - 1] : null,
            default => null,
        };
        if ($actual === null || $destino === null) {
            throw ValidationException::withMessages(['trabajo' => 'Ese trabajo ya cambió de estado. Actualiza la lista.']);
        }

        $cambios = ['trabajo_estado' => $destino];
        if ($accion === 'volver') {
            $cambios[match ($actual) { 'en_produccion' => 'empezado_at', 'listo' => 'listo_at', default => 'entregado_at' }] = null;
        } else {
            $cambios += match ($destino) {
                'en_produccion' => ['empezado_at' => now()],
                'listo' => ['listo_at' => now(), 'empezado_at' => $trabajo->empezado_at ?? now()],
                // La garantía empieza a correr el día de la entrega.
                default => ['entregado_at' => now(), 'garantia_hasta' => $trabajo->garantia_meses ? today()->addMonthsNoOverflow($trabajo->garantia_meses) : null],
            };
        }
        if ($accion === 'volver' && $actual === 'entregado') {
            $cambios['garantia_hasta'] = null;
        }
        $trabajo->forceFill($cambios)->save();

        return $trabajo;
    }

    /** Corrige los meses de garantía de un trabajo ya entregado (cuentan desde la entrega). */
    public static function garantia(Cotizacion $trabajo, int $meses): Cotizacion
    {
        if ($trabajo->trabajo_estado !== 'entregado' || ! $trabajo->entregado_at) {
            throw ValidationException::withMessages(['trabajo' => 'La garantía se ajusta cuando el trabajo ya está entregado.']);
        }
        $trabajo->forceFill([
            'garantia_meses' => $meses,
            'garantia_hasta' => $meses ? $trabajo->entregado_at->copy()->startOfDay()->addMonthsNoOverflow($meses) : null,
        ])->save();

        return $trabajo;
    }

    /** Fecha de entrega y prioridad, mientras no se haya entregado. */
    public static function planear(Cotizacion $trabajo, ?string $entrega, string $prioridad): Cotizacion
    {
        if (! in_array($trabajo->trabajo_estado, ['por_empezar', 'en_produccion', 'listo'], true)) {
            throw ValidationException::withMessages(['trabajo' => 'Ese trabajo ya se entregó: no se le cambia la fecha.']);
        }
        $trabajo->forceFill([
            'entrega_estimada' => $entrega ? Carbon::createFromFormat('Y-m-d', $entrega)->startOfDay() : null,
            'prioridad' => array_key_exists($prioridad, Cotizacion::PRIORIDADES) ? $prioridad : 'normal',
        ])->save();

        return $trabajo;
    }

    /**
     * Crea en Inventario y producción lo que hay que hacer para este trabajo y
     * lo pasa a «en producción». Con un modelo, salen sus materiales.
     */
    public static function aProduccion(Negocio $negocio, Cotizacion $trabajo, ?ModeloProduccion $modelo, float $cantidad, User $quien): Produccion
    {
        if (! in_array($trabajo->trabajo_estado, ['por_empezar', 'en_produccion'], true)) {
            throw ValidationException::withMessages(['trabajo' => 'Ese trabajo ya está listo o entregado.']);
        }

        return DB::transaction(function () use ($negocio, $trabajo, $modelo, $cantidad, $quien) {
            $nombre = $modelo ? null : $trabajo->titulo;
            $produccion = Etapas::crear($negocio, $modelo, $nombre, $cantidad, $quien, 'Para '.$trabajo->codigo().' de '.$trabajo->cliente_nombre);
            $produccion->forceFill(['cotizacion_id' => $trabajo->id])->save();
            if ($trabajo->trabajo_estado === 'por_empezar') {
                self::mover($trabajo, 'empezar');
            }

            return $produccion;
        });
    }

    /** Al terminarse su producción, el trabajo queda listo (si estaba en producción). */
    public static function produccionTerminada(Produccion $produccion): void
    {
        $trabajo = $produccion->cotizacion_id ? Cotizacion::find($produccion->cotizacion_id) : null;
        if ($trabajo?->trabajo_estado === 'en_produccion'
            && ! $trabajo->producciones()->whereKeyNot($produccion->id)->whereNull('anulada_at')->where('estado', Produccion::POR_HACER)->exists()) {
            self::mover($trabajo, 'listo');
        }
    }
}
