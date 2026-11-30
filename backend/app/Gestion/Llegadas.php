<?php

namespace App\Gestion;

use App\Models\Llegada;
use App\Models\Negocio;
use App\Models\Sede;
use App\Models\User;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

/**
 * Llegadas del personal (módulo «personal», pestaña Llegadas de Trabajadores).
 *
 * - El trabajador marca su llegada y su salida con un botón en la app. Entra
 *   desde su teléfono de confianza (ADR-004), así que nadie marca por otro.
 * - Se compara con el horario que ya tiene en Trabajadores: a tiempo, tarde
 *   (pasada la tolerancia), sin llegar o descansa. El dueño no llena nada nuevo.
 * - El dueño no marca: no es un trabajador (no sale en la lista).
 *
 * Pendiente (anotado en «Idea - Vitrina Gestión»): confirmar que está en la
 * sede con el código QR de la pantalla de la sede; por ahora solo el botón.
 */
final class Llegadas
{
    /** Minutos después de la hora de entrada que todavía cuentan como a tiempo. */
    public const TOLERANCIA_MINUTOS = 5;

    /** ¿Ve la tarjeta de llegada en la app? Personal encendido y es trabajador del negocio. */
    public static function puedeMarcar(Negocio $negocio, User $user): bool
    {
        return Gestion::tieneModulo($negocio, 'personal') && self::miembro($negocio, $user) !== null;
    }

    /** El trabajador activo (con su pivote) o null si no lo es o es el dueño. */
    public static function miembro(Negocio $negocio, User $user): ?User
    {
        if ($negocio->archivado_at) {
            return null;
        }

        return self::trabajadores($negocio)->whereKey($user->id)->first();
    }

    /** Lo que ve el trabajador hoy en su tarjeta. @return array<string, mixed> */
    public static function hoyPara(Negocio $negocio, User $user, ?CarbonInterface $ahora = null): array
    {
        $ahora ??= now();
        $miembro = self::miembro($negocio, $user);
        abort_unless($miembro, 403, 'No eres trabajador de este negocio.');
        $horario = Horario::leer($miembro->pivot->horario);
        $hoy = $horario[$ahora->isoWeekday()] ?? null;
        $llegada = $negocio->llegadas()->where('user_id', $user->id)->whereDate('fecha', $ahora->toDateString())->first();
        $sede = $miembro->pivot->sede_id ? $negocio->sedes()->find($miembro->pivot->sede_id) : null;
        $descansa = $horario !== null && ! $hoy;

        return [
            'estado' => match (true) {
                $llegada?->salida_at !== null => 'termino',
                $llegada !== null => 'trabajando',
                $descansa => 'descansa',
                default => 'por_marcar',
            },
            'sede' => $sede?->nombre,
            'entrada_esperada' => Horario::hora($hoy['entrada'] ?? null) ?: null,
            'salida_esperada' => Horario::hora($hoy['salida'] ?? null) ?: null,
            'llegada' => $llegada ? Horario::hora($llegada->entrada_at->format('H:i')) : null,
            'salida' => $llegada?->salida_at ? Horario::hora($llegada->salida_at->format('H:i')) : null,
            'minutos_tarde' => $llegada?->minutosTarde(),
            'vuelve' => $descansa && ! $llegada ? self::proximoDia($horario, $ahora) : null,
        ];
    }

    public static function marcarLlegada(Negocio $negocio, User $user, ?CarbonInterface $ahora = null): Llegada
    {
        $ahora ??= now();
        $miembro = self::miembro($negocio, $user);
        abort_unless($miembro && Gestion::tieneModulo($negocio, 'personal'), 403, 'Este negocio no lleva las llegadas en Vitrina.');
        $ya = $negocio->llegadas()->where('user_id', $user->id)->whereDate('fecha', $ahora->toDateString())->first();
        if ($ya) {
            throw ValidationException::withMessages(['llegada' => 'Ya marcaste tu llegada hoy a las '.Horario::hora($ya->entrada_at->format('H:i')).'.']);
        }
        $hoy = Horario::leer($miembro->pivot->horario)[$ahora->isoWeekday()] ?? null;

        return $negocio->llegadas()->create([
            'user_id' => $user->id,
            'sede_id' => $miembro->pivot->sede_id,
            'fecha' => $ahora->toDateString(),
            'entrada_at' => $ahora,
            'entrada_esperada' => $hoy['entrada'] ?? null,
            'salida_esperada' => $hoy['salida'] ?? null,
            'origen' => 'app',
        ]);
    }

    public static function marcarSalida(Negocio $negocio, User $user, ?CarbonInterface $ahora = null): Llegada
    {
        $ahora ??= now();
        abort_unless(self::miembro($negocio, $user) && Gestion::tieneModulo($negocio, 'personal'), 403, 'Este negocio no lleva las llegadas en Vitrina.');
        $llegada = $negocio->llegadas()->where('user_id', $user->id)->whereDate('fecha', $ahora->toDateString())->first();
        if (! $llegada) {
            throw ValidationException::withMessages(['salida' => 'Primero marca tu llegada.']);
        }
        if ($llegada->salida_at) {
            throw ValidationException::withMessages(['salida' => 'Ya marcaste tu salida a las '.Horario::hora($llegada->salida_at->format('H:i')).'.']);
        }
        $llegada->update(['salida_at' => $ahora]);

        return $llegada;
    }

    /**
     * El tablero de un día para la pestaña Llegadas: cada trabajador en un
     * grupo, lo que pide atención primero.
     *
     * @return array{grupos: array<string, Collection<int, array<string, mixed>>>, cuentas: array<string, int>, esHoy: bool, sinRegistro: bool}
     */
    public static function tablero(Negocio $negocio, CarbonInterface $dia, ?Sede $sede = null, ?CarbonInterface $ahora = null): array
    {
        $ahora ??= now();
        $esHoy = $dia->isSameDay($ahora);
        // Antes de que el negocio empezara a marcar no hay nada que mostrar:
        // si no, todos saldrían como «no vinieron».
        $primera = $negocio->llegadas()->min('fecha');
        $sinRegistro = ! $esHoy && (! $primera || $dia->lt(Carbon::parse($primera)->startOfDay()));
        $llegadas = $negocio->llegadas()->whereDate('fecha', $dia->toDateString())->get()->keyBy('user_id');
        $sedes = $negocio->sedes()->pluck('nombre', 'id');

        $filas = self::trabajadores($negocio)->orderBy('name')->get()
            ->filter(fn (User $m) => ! $sede || $m->pivot->sede_id === null || (int) $m->pivot->sede_id === $sede->id)
            ->map(function (User $m) use ($llegadas, $dia, $ahora, $esHoy, $sedes) {
                $horario = Horario::leer($m->pivot->horario);
                $turno = $horario[$dia->isoWeekday()] ?? null;
                $llegada = $llegadas->get($m->id);
                $tarde = $llegada?->minutosTarde();
                $entrada = $turno['entrada'] ?? null;

                $grupo = match (true) {
                    $llegada !== null && $tarde > 0 => 'tarde',
                    $llegada !== null && $tarde === 0 => 'a_tiempo',
                    // Llegó, pero ese día no tenía hora (descanso o sin horario): no suma a «a tiempo».
                    $llegada !== null => 'sin_hora',
                    $horario !== null && ! $turno => 'descansa',
                    // Hoy, antes de su hora: todavía no es tarde.
                    $esHoy && $entrada && $ahora->lt($dia->copy()->setTimeFromTimeString($entrada)->addMinutes(self::TOLERANCIA_MINUTOS)) => 'por_llegar',
                    default => 'sin_llegar',
                };

                return [
                    'id' => $m->id,
                    'nombre' => trim($m->name.' '.$m->apellidos),
                    'inicial' => mb_strtoupper(mb_substr($m->name ?: '?', 0, 1)),
                    'cargo' => $m->pivot->cargo,
                    'sede' => $llegada?->sede_id ? ($sedes[$llegada->sede_id] ?? null) : ($m->pivot->sede_id ? ($sedes[$m->pivot->sede_id] ?? null) : null),
                    'grupo' => $grupo,
                    'entrada_esperada' => $entrada ? Horario::hora($entrada) : null,
                    'llegada' => $llegada ? Horario::hora($llegada->entrada_at->format('H:i')) : null,
                    'salida' => $llegada?->salida_at ? Horario::hora($llegada->salida_at->format('H:i')) : null,
                    'minutos_tarde' => $tarde,
                    'sin_horario' => $horario === null,
                    'en_descanso' => $horario !== null && ! $turno,
                ];
            });

        $grupos = $filas->groupBy('grupo');
        $de = fn (string $g) => $grupos->get($g, collect())->values();

        return [
            'grupos' => [
                'sin_llegar' => $de('sin_llegar'),
                'por_llegar' => $de('por_llegar'),
                // Los que llegaron tarde primero.
                'llegaron' => $de('tarde')->sortByDesc('minutos_tarde')->values()->concat($de('a_tiempo'))->concat($de('sin_hora')),
                'descansan' => $de('descansa'),
            ],
            'cuentas' => [
                'a_tiempo' => $de('a_tiempo')->count(),
                'tarde' => $de('tarde')->count(),
                'sin_llegar' => $de('sin_llegar')->count(),
                'descansan' => $de('descansa')->count(),
            ],
            'esHoy' => $esHoy,
            'sinRegistro' => $sinRegistro,
        ];
    }

    /** «Mañana» o «el lunes»: el próximo día que le toca. */
    private static function proximoDia(array $horario, CarbonInterface $ahora): ?string
    {
        for ($i = 1; $i <= 7; $i++) {
            $dia = $ahora->copy()->addDays($i);
            if (isset($horario[$dia->isoWeekday()])) {
                $hora = Horario::hora($horario[$dia->isoWeekday()]['entrada'] ?? null);

                return ($i === 1 ? 'mañana' : 'el '.mb_strtolower(Horario::DIAS[$dia->isoWeekday()])).($hora ? ' a las '.$hora : '');
            }
        }

        return null;
    }

    private static function trabajadores(Negocio $negocio)
    {
        return $negocio->miembrosActivos()->wherePivot('rol', '!=', Negocio::ROL_PROPIETARIO);
    }
}
