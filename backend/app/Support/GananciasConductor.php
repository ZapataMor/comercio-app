<?php

namespace App\Support;

use App\Models\Salida;
use App\Models\Viaje;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Lo que ha ganado un conductor: los viajes que terminó y los programados que
 * de verdad salieron (cupos apartados por su precio). Todo es suyo: Vitrina no
 * cobra comisión.
 */
class GananciasConductor
{
    /** Lo ganado entre dos momentos, por día («2027-01-05» → viajes y ganado). */
    public static function porDia(int $userId, Carbon $desde, Carbon $hasta): Collection
    {
        $viajes = Viaje::where('conductor_id', $userId)->where('estado', 'terminado')
            ->where('terminado_at', '>=', $desde)->where('terminado_at', '<', $hasta)
            ->toBase()->get(['terminado_at as cuando', 'precio_final as ganado']);
        $programados = Salida::where('conductor_id', $userId)->where('estado', 'terminada')->whereNotNull('inicio_at')
            ->where('sale_at', '>=', $desde)->where('sale_at', '<', $hasta)
            ->withSum(['reservas as llevo' => fn ($q) => $q->where('estado', 'confirmada')], 'cupos')->get()
            ->map(fn (Salida $s) => (object) ['cuando' => $s->sale_at->toDateTimeString(), 'ganado' => (int) $s->llevo * $s->precio_cupo]);

        return $viajes->concat($programados)->groupBy(fn ($v) => substr((string) $v->cuando, 0, 10))
            ->map(fn ($dia) => ['viajes' => $dia->count(), 'ganado' => (int) $dia->sum('ganado')]);
    }

    /** @return array{viajes: int, ganado: int} */
    public static function hoy(int $userId): array
    {
        return self::porDia($userId, today(), today()->addDay())->first() ?? ['viajes' => 0, 'ganado' => 0];
    }

    /**
     * Una semana (de lunes a domingo) o un mes, `$atras` periodos antes de este.
     * `antes` es lo del periodo anterior; si el de ahora no ha terminado, hasta
     * la misma altura, para compararlos parejo.
     */
    public static function periodo(int $userId, string $periodo, int $atras): array
    {
        $mes = $periodo === 'mes';
        $desde = $mes ? today()->startOfMonth()->subMonthsNoOverflow($atras) : today()->startOfWeek(Carbon::MONDAY)->subWeeks($atras);
        $hasta = $mes ? $desde->copy()->addMonthNoOverflow() : $desde->copy()->addWeek();
        $antes = $mes ? $desde->copy()->subMonthNoOverflow() : $desde->copy()->subWeek();
        $hastaAntes = $atras === 0 ? $antes->copy()->addSeconds((int) $desde->diffInSeconds(now()))->min($desde) : $desde;

        $porDia = self::porDia($userId, $desde, $hasta);
        $dias = [];
        for ($d = $desde->copy(); $d->lt($hasta); $d->addDay()) {
            $dias[] = ['fecha' => $d->toDateString()] + ($porDia[$d->toDateString()] ?? ['viajes' => 0, 'ganado' => 0]);
        }

        return [
            'desde' => $desde->toDateString(),
            'hasta' => $hasta->copy()->subDay()->toDateString(),
            'ganado' => (int) $porDia->sum('ganado'),
            'viajes' => (int) $porDia->sum('viajes'),
            'antes' => (int) self::porDia($userId, $antes, $hastaAntes)->sum('ganado'),
            'dias' => $dias,
        ];
    }

    /**
     * A qué horas piden más viajes en su tipo de vehículo, en los últimos 30
     * días: 24 números, de las 12 a. m. a las 11 p. m. Los de más tarde
     * cuentan a la hora en que los necesitan.
     *
     * @return list<int>
     */
    public static function horas(string $vehiculo): array
    {
        $porHora = Viaje::where('vehiculo', $vehiculo)->where('created_at', '>=', now()->subDays(30))
            ->selectRaw('substr(coalesce(programado_para, created_at), 12, 2) as hora, count(*) as pedidos')
            ->groupBy('hora')->toBase()->pluck('pedidos', 'hora');

        return array_map(fn (int $h) => (int) ($porHora[sprintf('%02d', $h)] ?? 0), range(0, 23));
    }
}
