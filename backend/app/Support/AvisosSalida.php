<?php

namespace App\Support;

use App\Models\Salida;
use App\Models\SalidaAviso;
use App\Models\User;

/**
 * «Avísame si sale un viaje»: quien no encuentra uno deja la ruta y le llega
 * un push cuando un conductor lo publique. Al conductor le sirve para saber
 * cuánta gente espera y a dónde.
 */
class AvisosSalida
{
    /** Los míos que siguen valiendo. */
    public static function de(?User $yo): array
    {
        return $yo ? SalidaAviso::vigentes()->where('user_id', $yo->id)->orderByRaw('fecha is null')->orderBy('fecha')->orderBy('id')->get()
            ->map(fn (SalidaAviso $a) => self::payload($a))->all() : [];
    }

    public static function payload(SalidaAviso $a): array
    {
        return ['id' => $a->id, 'tipo' => $a->tipo, 'origen' => $a->origen, 'destino' => $a->destino, 'fecha' => $a->fecha?->toDateString()];
    }

    /**
     * Le cuenta a quien esperaba uno así. De varios publicados a la vez, uno
     * solo por persona: el primero que le sirve.
     *
     * @param  iterable<Salida>  $salidas
     */
    public static function publicadas(iterable $salidas, bool $soloConFecha = false): void
    {
        $avisados = [];
        foreach ($salidas as $s) {
            if (! Salidas::visible($s)) {
                continue;
            }
            $personas = User::whereIn('id', SalidaAviso::vigentes()->de($s)->when($soloConFecha, fn ($q) => $q->whereNotNull('fecha'))->select('user_id'))
                ->whereNotIn('id', [$s->conductor_id, ...$avisados])
                ->whereNull('suspendido_at')->whereNull('eliminado_at')->get();
            if ($personas->isNotEmpty()) {
                $avisados = [...$avisados, ...$personas->pluck('id')->all()];
                Salidas::avisar($personas, $s, 'Salió el viaje que esperabas 🎉',
                    $s->ruta().', '.Salidas::cuando($s->sale_at).', a '.Viajes::pesos($s->precio_cupo).' cada '.($s->esCarga() ? 'espacio' : 'cupo').'. Aparta antes de que se llene.');
            }
        }
    }

    /**
     * Cuánta gente espera viaje, por ruta y día, para animar al conductor a
     * publicarlo. Sin nombres.
     *
     * @return list<array{origen: ?string, destino: ?string, fecha: ?string, personas: int}>
     */
    public static function esperan(User $conductor): array
    {
        $vehiculo = $conductor->conductor()->value('vehiculo');
        if (! in_array($vehiculo, Salida::VEHICULOS, true)) {
            return [];
        }

        return SalidaAviso::vigentes()->where('tipo', $vehiculo === 'carga' ? 'carga' : 'personas')->where('user_id', '!=', $conductor->id)
            ->whereHas('user', fn ($q) => $q->whereNull('suspendido_at')->whereNull('eliminado_at'))
            ->groupBy('origen', 'destino', 'fecha')
            ->selectRaw('origen, destino, fecha, count(distinct user_id) as personas')
            ->orderByDesc('personas')->orderByRaw('fecha is null')->orderBy('fecha')->limit(10)->toBase()->get()
            ->map(fn ($f) => ['origen' => $f->origen, 'destino' => $f->destino, 'fecha' => $f->fecha ? substr((string) $f->fecha, 0, 10) : null, 'personas' => (int) $f->personas])->all();
    }
}
