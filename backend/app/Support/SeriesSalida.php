<?php

namespace App\Support;

use App\Models\Salida;
use App\Models\SalidaSerie;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Viajes programados que se repiten («lunes, miércoles y viernes a las 6»): el
 * conductor los publica una vez y aquí se van creando los de los próximos días,
 * cada uno un viaje normal que se aparta, se cancela y termina por su cuenta.
 */
class SeriesSalida
{
    /** La primera fecha desde ese día que cae en uno de los días y todavía da tiempo de publicar. */
    public static function primera(Carbon $desde, string $hora, array $dias): Carbon
    {
        $minimo = now()->addMinutes((int) config('viajes.salidas.minutos_antes'));
        $sale = $desde->copy()->setTimeFromTimeString($hora)->startOfMinute();
        for ($i = 0; $i < 14 && (! in_array($sale->dayOfWeekIso, $dias, true) || $sale->lt($minimo)); $i++) {
            $sale->addDay();
        }

        return $sale;
    }

    /**
     * Crea los que faltan de los próximos días. Se salta los que ya existen
     * (aunque el conductor los haya cancelado), los que chocan con otro viaje
     * suyo y los días en que ya tendría un documento vencido.
     *
     * @return Collection<int, Salida>
     */
    public static function generar(SalidaSerie $serie): Collection
    {
        return DB::transaction(function () use ($serie) {
            $u = User::whereKey($serie->conductor_id)->lockForUpdate()->first();
            $c = $u?->conductor()->first();
            $nuevas = new Collection;
            if (! $serie->activa || ! $c || $u->suspendido_at || $u->eliminado_at || ! $c->puedeTrabajar() || $c->vehiculo !== $serie->vehiculo
                || ($serie->origen !== $serie->destino && ! AjustesTransporte::municipios())) {
                return $nuevas;
            }
            $minimo = now()->addMinutes((int) config('viajes.salidas.minutos_antes'));
            $inicio = $serie->desde->max(today());
            $fin = $inicio->copy()->addDays((int) config('viajes.salidas.dias_repetidos'));
            $hechas = $serie->salidas()->where('sale_at', '>=', $inicio)->pluck('sale_at')->map(fn ($f) => Carbon::parse($f)->toDateString())->all();
            for ($dia = $inicio->copy(); $dia->lt($fin); $dia->addDay()) {
                $sale = $dia->copy()->setTimeFromTimeString($serie->hora);
                if (! in_array($dia->dayOfWeekIso, $serie->dias, true) || $sale->lt($minimo) || in_array($dia->toDateString(), $hechas, true)
                    || Salidas::documentoVencidoPara($c, $sale) || Salidas::choca($serie->conductor_id, $sale)) {
                    continue;
                }
                $nuevas->push(Salida::create($serie->only(['conductor_id', 'vehiculo', 'origen', 'destino', 'punto_encuentro', 'cupos', 'precio_cupo', 'notas']) + [
                    'serie_id' => $serie->id, 'sale_at' => $sale,
                ]));
            }

            return $nuevas;
        });
    }

    /** Todas las que siguen: lo corre el programador de tareas. */
    public static function alDia(): int
    {
        $n = 0;
        SalidaSerie::where('activa', true)->each(function (SalidaSerie $s) use (&$n) {
            $nuevas = self::generar($s);
            $n += $nuevas->count();
            // Solo a quien espera justo ese día: los demás ya supieron cuando empezó a repetirse.
            AvisosSalida::publicadas($nuevas, true);
        });

        return $n;
    }

    /** Deja de repetirse: se quitan los que nadie apartó y quedan los que ya tienen gente. Devuelve cuántos quedan. */
    public static function parar(SalidaSerie $serie): int
    {
        return DB::transaction(function () use ($serie) {
            $serie->update(['activa' => false]);
            foreach ($serie->salidas()->abiertas()->lockForUpdate()->get() as $s) {
                if (! $s->confirmadas()->exists()) {
                    $s->delete();
                }
            }

            return $serie->salidas()->abiertas()->count();
        });
    }
}
