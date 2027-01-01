<?php

namespace App\Support;

use Illuminate\Support\Carbon;

/**
 * Los dos tiempos de un servicio, en minutos: lo que dura la cita (ocupa la
 * agenda) y lo que demora la entrega del trabajo, que puede ser de días o
 * meses. Un mes cuenta como 30 días. Los mismos textos están en la app
 * (frontend/src/duracion.ts).
 */
class TiempoServicio
{
    /** unidad => [minutos, singular, plural, «unos» o «unas»] */
    public const UNIDADES = [
        'minutos' => [1, 'minuto', 'minutos', 'unos'],
        'horas' => [60, 'hora', 'horas', 'unas'],
        'dias' => [1440, 'día', 'días', 'unos'],
        'semanas' => [10080, 'semana', 'semanas', 'unas'],
        'meses' => [43200, 'mes', 'meses', 'unos'],
    ];

    /** Las unidades en que se escribe la entrega. */
    public const UNIDADES_ENTREGA = ['horas', 'dias', 'semanas', 'meses'];

    /** Una cita ocupa horas de un día: lo que tome más es tiempo de entrega. */
    public const CITA_MAX = 1439;

    /** Sin límite para quien vende: 9999 meses es solo lo que cabe en el campo. */
    public const ENTREGA_MAX = 9999 * 43200;

    /** La unidad más grande que divide exacto: 4320 → [3, 'dias']. */
    public static function separar(int $minutos): array
    {
        foreach (array_reverse(self::UNIDADES, true) as $unidad => [$valor]) {
            if ($minutos > 0 && $minutos % $valor === 0) {
                return [intdiv($minutos, $valor), $unidad];
            }
        }

        return [$minutos, 'minutos'];
    }

    /** «45 min», «2 horas», «3 días». */
    public static function texto(?int $minutos): string
    {
        [$cantidad, $unidad] = self::separar($minutos ?? 30);

        return $unidad === 'minutos' ? $cantidad.' min' : $cantidad.' '.self::UNIDADES[$unidad][$cantidad === 1 ? 1 : 2];
    }

    /** «Listo en 1 semana», «Listo en unos 3 días»; null si termina en la misma cita. */
    public static function entrega(?int $minutos): ?string
    {
        if (! $minutos) {
            return null;
        }
        [$cantidad, $unidad] = self::separar($minutos);

        return 'Listo en '.($cantidad === 1 ? '' : self::UNIDADES[$unidad][3].' ').$cantidad.' '.self::UNIDADES[$unidad][$cantidad === 1 ? 1 : 2];
    }

    /** Hacia qué día queda listo, contando desde la cita; null si es el mismo día. */
    public static function diaEntrega(?int $minutos, ?Carbon $desde): ?Carbon
    {
        return $minutos >= 1440 && $desde ? $desde->copy()->addMinutes($minutos) : null;
    }
}
