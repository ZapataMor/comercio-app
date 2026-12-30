<?php

namespace App\Support;

use App\Models\User;
use App\Models\Viaje;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Viajes para más tarde («recógeme mañana a las 5»). El viaje queda `agendado`:
 *
 *  - Los conductores de ese vehículo lo ven, estén donde estén, y uno lo toma
 *    por el precio del pasajero.
 *  - Una hora antes se les recuerda a los dos. El conductor toca «Voy en
 *    camino» y sigue como cualquier viaje (`aceptado`).
 *  - Si 20 minutos antes nadie lo tomó o el conductor no ha salido, se busca
 *    otro de los que están en línea cerca (`buscando`): la persona no se queda
 *    esperando a alguien que no va.
 */
class ViajesAgendados
{
    /** La hora pedida («2027-01-05 05:00»), revisada; null si es para ahora. */
    public static function hora(?string $para): ?Carbon
    {
        if (blank($para)) {
            return null;
        }
        $cuando = Carbon::createFromFormat('Y-m-d H:i', $para)->startOfMinute();
        $antes = (int) config('viajes.agendados.minutos_antes');
        $dias = (int) config('viajes.agendados.dias_adelante');
        if ($cuando->lt(now()->addMinutes($antes))) {
            throw ValidationException::withMessages(['para' => ['Elige una hora desde dentro de una hora, o pídelo para ahora.']]);
        }
        if ($cuando->gt(now()->addDays($dias)->endOfDay())) {
            throw ValidationException::withMessages(['para' => ["Puedes agendar viajes hasta {$dias} días adelante."]]);
        }

        return $cuando;
    }

    /** A quién se le cuenta que hay uno: de noche, solo a quienes están en línea. */
    public static function conductores(Viaje $viaje): Collection
    {
        $deDia = now()->hour >= 6 && now()->hour < 21;

        return User::query()
            ->whereHas('conductor', fn ($q) => $q->whereNotNull('aprobado_at')->where('vehiculo', $viaje->vehiculo)->unless($deDia, fn ($w) => $w->where('en_linea', true)))
            ->whereKeyNot($viaje->pasajero_id)->whereNull('suspendido_at')->whereNull('eliminado_at')
            ->whereNotIn('id', $viaje->ofertas()->where('estado', 'rechazada')->select('conductor_id'))
            ->get();
    }

    public static function anunciar(Viaje $viaje, string $titulo): void
    {
        Viajes::avisar(self::conductores($viaje), $viaje, $titulo,
            'Hacia '.$viaje->destino_texto.', '.Salidas::cuando($viaje->programado_para).' · '.Viajes::pesos($viaje->precio_ofrecido).'. Tómalo antes que otro.', 'solicitudes');
    }

    /** El conductor lo suelta o no salió a tiempo: queda libre y a él no se le vuelve a ofrecer. */
    public static function liberar(Viaje $viaje): void
    {
        if ($viaje->conductor_id === null) {
            return;
        }
        $viaje->ofertas()->updateOrCreate(['conductor_id' => $viaje->conductor_id], ['precio' => $viaje->precio_ofrecido, 'minutos' => 1, 'estado' => 'rechazada']);
        $viaje->update(['conductor_id' => null, 'precio_final' => null, 'aceptado_at' => null]);
    }

    /** Dejó de ser conductor: sus viajes agendados quedan libres para otro. */
    public static function soltarDeConductor(int $userId): void
    {
        foreach (Viaje::where('conductor_id', $userId)->where('estado', Viaje::AGENDADO)->with('pasajero')->get() as $viaje) {
            self::liberar($viaje);
            DB::afterCommit(fn () => self::avisarSuelto($viaje));
        }
    }

    public static function avisarSuelto(Viaje $viaje): void
    {
        Viajes::avisar($viaje->pasajero, $viaje, 'Tu conductor no puede ir 😕', 'Seguimos buscando otro para '.Salidas::cuando($viaje->programado_para).'. Te avisamos apenas lo tomen.');
        self::anunciar($viaje, 'Viaje para más tarde disponible 🗓️');
        EnVivo::viaje($viaje);
    }

    /** Cada minuto: recuerda, pasa a buscar los que nadie va a cumplir y cuenta si no apareció nadie. */
    public static function alDia(): array
    {
        return ['recordados' => self::recordar(), 'buscando' => self::buscarYa(), 'sin_conductor' => self::cerrarSinConductor()];
    }

    private static function recordar(): int
    {
        $n = 0;
        $limite = now()->addMinutes((int) config('viajes.agendados.minutos_recordatorio'));
        foreach (Viaje::where('estado', Viaje::AGENDADO)->whereNull('recordado_at')->where('programado_para', '<=', $limite)->with(['pasajero', 'conductor'])->get() as $v) {
            if (! Viaje::whereKey($v->id)->whereNull('recordado_at')->update(['recordado_at' => now()])) {
                continue;
            }
            $hora = $v->programado_para->format('g:i').($v->programado_para->hour < 12 ? ' a. m.' : ' p. m.');
            if ($v->conductor) {
                Viajes::avisar($v->conductor, $v, 'Tienes un viaje a las '.$hora.' 🕐', 'Recoges a '.($v->para() ?? $v->pasajero->name).' en '.($v->origen_texto ?: 'el punto del mapa').'. Toca «Voy en camino» cuando salgas.');
                Viajes::avisar($v->pasajero, $v, 'Tu viaje es a las '.$hora.' 🕐', $v->conductor->name.' '.($v->para() ? 'recoge a '.$v->para() : 'te recoge').'. Te avisamos cuando salga.');
            } else {
                Viajes::avisar($v->pasajero, $v, 'Todavía nadie tomó tu viaje', 'Es a las '.$hora.'. Si ofreces un poco más, es más fácil que alguien lo tome.');
            }
            $n++;
        }

        return $n;
    }

    private static function buscarYa(): int
    {
        $n = 0;
        $limite = now()->addMinutes((int) config('viajes.agendados.minutos_confirmar'));
        foreach (Viaje::where('estado', Viaje::AGENDADO)->where('programado_para', '<=', $limite)->pluck('id') as $id) {
            [$v, $tenia] = DB::transaction(function () use ($id) {
                $v = Viaje::lockForUpdate()->find($id);
                // Justo ahora salió el conductor o la persona canceló.
                if ($v?->estado !== Viaje::AGENDADO) {
                    return [null, false];
                }
                $tenia = $v->conductor_id !== null;
                self::liberar($v);
                $v->update(['estado' => Viaje::BUSCANDO, 'expira_at' => $v->programado_para->max(Viajes::nuevaExpiracion())]);

                return [$v, $tenia];
            });
            if (! $v) {
                continue;
            }
            Viajes::avisar($v->pasajero, $v, $tenia ? 'Tu conductor no confirmó' : 'Buscando tu conductor…', 'Les avisamos ya a los que están en línea cerca. El primero que acepte va por '.($v->para() ?? 'ti').'.');
            Viajes::avisar(Viajes::conductoresCerca($v), $v, 'Nueva solicitud de '.Viajes::vehiculoTexto($v->vehiculo).' cerca 📍',
                'Hacia '.$v->destino_texto.' · ofrece '.Viajes::pesos($v->precio_ofrecido).'. Acéptalo y es tuyo, o propón tu precio.', 'solicitudes');
            EnVivo::viaje($v);
            $n++;
        }

        return $n;
    }

    /** Quien lo agendó no está mirando la pantalla: se le cuenta si al final nadie apareció. */
    private static function cerrarSinConductor(): int
    {
        $n = 0;
        foreach (Viaje::where('estado', Viaje::BUSCANDO)->whereNotNull('programado_para')->where('expira_at', '<=', now())->with('pasajero')->get() as $v) {
            Viajes::vencer($v);
            Viajes::avisar($v->pasajero, $v, 'No encontramos conductor 😕', 'Nadie tomó tu viaje hacia '.$v->destino_texto.'. Pídelo otra vez, quizá ofreciendo un poco más.');
            $n++;
        }

        return $n;
    }
}
