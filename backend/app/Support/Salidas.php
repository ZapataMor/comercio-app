<?php

namespace App\Support;

use App\Models\Conductor;
use App\Models\Salida;
use App\Models\SalidaReserva;
use App\Models\SalidaSerie;
use App\Models\User;
use App\Notifications\AvisoSalida;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Lo común de los viajes programados con cupos: de dónde a dónde se publican,
 * cómo se le muestran a cada quien, cancelarlos y los avisos.
 */
class Salidas
{
    /** @return list<string> */
    public static function municipios(): array
    {
        return array_values(array_unique([config('viajes.salidas.base'), ...array_column(config('viajes.municipios'), 'nombre')]));
    }

    public static function cupos(int $n, bool $carga): string
    {
        return $n.' '.($carga ? ($n === 1 ? 'espacio' : 'espacios') : ($n === 1 ? 'cupo' : 'cupos'));
    }

    /** Dónde queda un municipio, para el mapa. */
    public static function punto(string $municipio): ?array
    {
        if ($municipio === config('viajes.salidas.base')) {
            return config('viajes.salidas.base_punto');
        }
        $m = collect(config('viajes.municipios'))->firstWhere('nombre', $municipio);

        return $m ? ['lat' => $m['lat'], 'lng' => $m['lng']] : null;
    }

    /** «mar 5 ene, 6:00 a. m.» */
    public static function cuando(Carbon $f): string
    {
        $dias = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
        $meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

        return $dias[$f->dayOfWeek].' '.$f->day.' '.$meses[$f->month - 1].', '.$f->format('g:i').($f->hour < 12 ? ' a. m.' : ' p. m.');
    }

    /** El primer documento que ya estará vencido ese día (o que falta), o null. */
    public static function documentoVencidoPara(Conductor $c, Carbon $dia): ?string
    {
        foreach ($c->documentos() as $doc) {
            if ($doc['estado'] !== 'no_aplica' && ($doc['estado'] === 'falta' || $doc['vence']->lt($dia->copy()->startOfDay()))) {
                return $doc['nombre'];
            }
        }

        return null;
    }

    /** ¿Se le puede mostrar a la gente? El conductor sigue activo, aprobado y con el mismo vehículo. */
    public static function visible(Salida $s): bool
    {
        $u = $s->conductor;
        $c = $u?->conductor;

        return $c !== null && ! $u->suspendido_at && ! $u->eliminado_at && $c->puedeTrabajar() && $c->vehiculo === $s->vehiculo
            && self::documentoVencidoPara($c, $s->sale_at) === null;
    }

    /**
     * La salida como la ve `$yo` (null: sin cuenta). El celular del conductor
     * solo lo ve quien apartó; los datos de quienes apartaron, solo él. Sin
     * cuenta no van la placa ni las fotos. En las listas no se busca el regreso.
     */
    public static function payload(Salida $s, ?User $yo, ?array $stats = null, bool $enLista = false): array
    {
        $s->loadMissing(['conductor.conductor', 'reservas']);
        $confirmadas = $s->reservas->where('estado', 'confirmada');
        $mia = $yo ? $s->reservas->firstWhere('pasajero_id', $yo->id) : null;
        $soyConductor = $yo !== null && $s->conductor_id === $yo->id;
        $viaja = $mia?->estado === 'confirmada';
        $apartados = (int) $confirmadas->sum('cupos');

        $conductor = null;
        if ($s->conductor) {
            $stats ??= Viajes::estadisticas([$s->conductor_id], 'conductor');
            $conductor = Viajes::conductor($s->conductor, $stats[$s->conductor_id] ?? null, $viaja && in_array($s->estado, Salida::ACTIVAS, true));
            if (! $yo) {
                $conductor = ['nombre' => $s->conductor->name, 'placa' => null, 'foto_persona' => null, 'foto_vehiculo' => null] + $conductor;
            }
        }
        if ($soyConductor) {
            $s->reservas->loadMissing('pasajero');
        }

        return [
            'id' => $s->id,
            'soy_conductor' => $soyConductor,
            'estado' => $s->estado,
            'abierta' => $s->abierta(),
            'vehiculo' => $s->vehiculo,
            'origen' => $s->origen,
            'destino' => $s->destino,
            'punto_encuentro' => $s->punto_encuentro,
            'sale_at' => $s->sale_at->toIso8601String(),
            'cupos' => $s->cupos,
            'apartados' => $apartados,
            'restantes' => max(0, $s->cupos - $apartados),
            'precio_cupo' => $s->precio_cupo,
            'notas' => $s->notas,
            'motivo_cancelacion' => $s->motivo_cancelacion,
            // Para que la familia lo siga en vivo: solo quienes van, y desde que salen.
            'seguimiento' => ! $enLista && ($soyConductor || $viaja) ? $s->enlaceSeguimiento($yo) : null,
            // Los días que se repite, para quien lo publicó.
            'serie' => $soyConductor && $s->serie?->activa ? ['id' => $s->serie_id, 'dias' => $s->serie->dias] : null,
            // El mismo conductor vuelve: quien va puede apartar también la vuelta.
            'regreso' => $enLista || ($vuelve = self::regreso($s)) === null ? null : ['id' => $vuelve->id, 'sale_at' => $vuelve->sale_at->toIso8601String(), 'cupos' => $vuelve->cupos, 'restantes' => max(0, $vuelve->cupos - (int) $vuelve->confirmadas()->sum('cupos'))],
            'conductor' => $conductor,
            'mi_reserva' => $mia ? ['cupos' => $mia->cupos, 'notas' => $mia->notas, 'estado' => $mia->estado, 'mis_estrellas' => $mia->estrellas_conductor] : null,
            'pasajeros' => $soyConductor ? $confirmadas->map(fn (SalidaReserva $r) => [
                'id' => $r->id,
                'nombre' => $r->pasajero->nombre_completo,
                'telefono' => $r->pasajero->telefono,
                'cupos' => $r->cupos,
                'notas' => $r->notas,
                'mis_estrellas' => $r->estrellas_pasajero,
            ])->values()->all() : [],
        ];
    }

    /** Otro viaje suyo a menos de una hora de ese. */
    public static function choca(int $conductorId, Carbon $sale): ?Salida
    {
        return Salida::where('conductor_id', $conductorId)->whereIn('estado', Salida::ACTIVAS)
            ->whereBetween('sale_at', [$sale->copy()->subMinutes(59), $sale->copy()->addMinutes(59)])->first();
    }

    /** El viaje contrario que ese conductor tiene publicado para los días siguientes. */
    public static function regreso(Salida $s): ?Salida
    {
        if ($s->origen === $s->destino) {
            return null;
        }

        return Salida::abiertas()->where('conductor_id', $s->conductor_id)->where('origen', $s->destino)->where('destino', $s->origen)
            ->where('sale_at', '>', $s->sale_at)->where('sale_at', '<=', $s->sale_at->copy()->addDays(7))
            ->orderBy('sale_at')->with('conductor.conductor')->get()->first(fn (Salida $r) => self::visible($r));
    }

    public static function avisar(mixed $destinatarios, Salida $s, string $titulo, string $cuerpo): void
    {
        Push::enviar($destinatarios, new AvisoSalida($s->id, $titulo, $cuerpo));
    }

    /** Quienes tienen cupos apartados. */
    public static function viajeros(Salida $s): \Illuminate\Support\Collection
    {
        return User::whereIn('id', $s->confirmadas()->pluck('pasajero_id'))->get();
    }

    /** La cancela y les avisa a quienes habían apartado. False si ya no estaba programada. */
    public static function cancelar(Salida $salida, string $motivo): bool
    {
        $viajeros = DB::transaction(function () use ($salida, $motivo) {
            $s = Salida::lockForUpdate()->find($salida->id);
            if ($s?->estado !== 'programada') {
                return null;
            }
            $s->update(['estado' => 'cancelada', 'cancelada_at' => now(), 'motivo_cancelacion' => $motivo]);

            // Las reservas quedan como estaban: así cada quien ve qué viaje se le canceló.
            return self::viajeros($s);
        });
        if ($viajeros === null) {
            return false;
        }
        DB::afterCommit(function () use ($salida, $motivo, $viajeros) {
            self::avisar($viajeros, $salida, 'Se canceló tu viaje programado 😕', $salida->ruta().' del '.self::cuando($salida->sale_at).'. '.$motivo.' Busca otro en Transporte.');
            EnVivo::salida($salida->id);
        });

        return true;
    }

    /** Dejó de ser conductor, le quitaron la aprobación o eliminó la cuenta. */
    public static function cancelarDeConductor(int $userId, string $motivo): void
    {
        ViajesAgendados::soltarDeConductor($userId);
        SalidaSerie::where('conductor_id', $userId)->update(['activa' => false]);
        Salida::where('conductor_id', $userId)->where('estado', 'programada')->get()
            ->each(fn (Salida $s) => self::cancelar($s, $motivo));
    }

    /** Quien elimina su cuenta suelta los cupos que tenía y se borra lo que escribió. */
    public static function soltarReservas(int $userId): void
    {
        $reservas = SalidaReserva::with('salida.conductor')->where('pasajero_id', $userId)->where('estado', 'confirmada')
            ->whereHas('salida', fn ($q) => $q->where('estado', 'programada'))->get();
        foreach ($reservas as $r) {
            $r->update(['estado' => 'cancelada', 'cancelada_at' => now()]);
            DB::afterCommit(function () use ($r) {
                self::avisar($r->salida->conductor, $r->salida, 'Se liberaron cupos', self::cupos($r->cupos, $r->salida->esCarga()).' para '.$r->salida->ruta().' del '.self::cuando($r->salida->sale_at).'.');
                EnVivo::salida($r->salida_id);
            });
        }
        SalidaReserva::where('pasajero_id', $userId)->update(['notas' => null]);
    }

    /** Un recordatorio, una sola vez, cuando faltan pocas horas. */
    public static function recordar(): int
    {
        $n = 0;
        $limite = now()->addHours((int) config('viajes.salidas.horas_recordatorio'));
        foreach (Salida::abiertas()->whereNull('recordada_at')->where('sale_at', '<=', $limite)->with('conductor')->get() as $s) {
            // Solo quien la marca avisa: dos procesos a la vez no lo repiten.
            if (! Salida::whereKey($s->id)->whereNull('recordada_at')->update(['recordada_at' => now()])) {
                continue;
            }
            $viajeros = self::viajeros($s);
            if ($viajeros->isEmpty()) {
                continue;
            }
            $hora = self::cuando($s->sale_at);
            self::avisar($viajeros, $s, 'Tu viaje sale pronto 🕐', $s->ruta().": {$hora}, en {$s->punto_encuentro}.");
            self::avisar($s->conductor, $s, 'Tu viaje sale pronto 🕐', $s->ruta().": {$hora}. Van ".self::cupos((int) $s->confirmadas()->sum('cupos'), $s->esCarga()).' apartados.');
            $n++;
        }

        return $n;
    }

    /** Cierra las que el conductor olvidó terminar. */
    public static function cerrarOlvidadas(): int
    {
        return Salida::whereIn('estado', Salida::ACTIVAS)
            ->where('sale_at', '<=', now()->subHours((int) config('viajes.salidas.horas_cierre')))
            ->update(['estado' => 'terminada', 'terminada_at' => now()]);
    }
}
