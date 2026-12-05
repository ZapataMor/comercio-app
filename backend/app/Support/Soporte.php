<?php

namespace App\Support;

use Illuminate\Support\Carbon;

/**
 * Soporte de Vitrina por WhatsApp, en horario de oficina (config/vitrina.php).
 * La app lee esto en /api/ajustes: sin número no muestra el botón y, fuera
 * del horario, avisa que la respuesta llega cuando se vuelva a atender.
 */
class Soporte
{
    public static function datos(?Carbon $ahora = null): array
    {
        $numero = preg_replace('/\D/', '', (string) config('vitrina.soporte_whatsapp'));

        return [
            'whatsapp' => $numero !== '' ? $numero : null,
            'horario' => config('vitrina.soporte_horario'),
            'en_horario' => self::enHorario($ahora),
        ];
    }

    public static function enHorario(?Carbon $ahora = null): bool
    {
        $ahora = ($ahora ?? now())->copy()->setTimezone(config('app.timezone'));
        if (! in_array($ahora->isoWeekday(), config('vitrina.soporte_dias', []), true)) {
            return false;
        }
        $hora = $ahora->format('H:i');

        return $hora >= config('vitrina.soporte_desde') && $hora < config('vitrina.soporte_hasta');
    }
}
