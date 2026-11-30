<?php

namespace App\Gestion;

use App\Models\Llegada;
use App\Models\Negocio;
use App\Models\NovedadPersonal;
use App\Models\Sede;
use App\Models\User;
use App\Support\Festivos;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

/**
 * Días trabajados (módulo «personal», pestaña de Trabajadores): el mes de
 * cada trabajador, día por día, con lo que pasó.
 *
 * Cada día queda en un estado: trabajó, tarde, falta (le tocaba y no vino),
 * permiso / incapacidad / vacaciones (novedades), festivo (Colombia, Ley
 * Emiliani), descanso (no le tocaba según su horario), hoy (todavía puede
 * marcar), futuro, sin registro (antes de que el negocio empezara a marcar)
 * o sin horario. Solo cuentan como «le tocaba» los días con turno que no son
 * festivo ni tienen novedad.
 */
final class DiasTrabajados
{
    public const ESTADOS = [
        'trabajo' => 'Trabajó',
        'tarde' => 'Llegó tarde',
        'falta' => 'No vino',
        'permiso' => 'Permiso',
        'incapacidad' => 'Incapacidad',
        'vacaciones' => 'Vacaciones',
        'festivo' => 'Festivo',
        'descanso' => 'Descanso',
        'hoy' => 'Hoy',
        'futuro' => '',
        'sin_registro' => 'Sin registro',
        'sin_horario' => 'Sin horario',
    ];

    /** Hasta cuántos meses adelante se puede ver (festivos y novedades ya programadas). */
    public const MESES_ADELANTE = 12;

    /** El último mes que se puede ver. */
    public static function mesMaximo(?CarbonInterface $ahora = null): Carbon
    {
        return Carbon::instance($ahora ?? now())->startOfMonth()->startOfDay()->addMonths(self::MESES_ADELANTE);
    }

    /** Un mes válido a partir de «2026-11» (hasta 12 meses adelante); si no, el actual. */
    public static function mesDe(?string $texto, ?CarbonInterface $ahora = null): Carbon
    {
        $actual = Carbon::instance($ahora ?? now())->startOfMonth()->startOfDay();
        if (! is_string($texto) || ! preg_match('/\A(\d{4})-(\d{2})\z/', $texto, $m) || (int) $m[2] < 1 || (int) $m[2] > 12) {
            return $actual;
        }
        $mes = Carbon::create((int) $m[1], (int) $m[2], 1)->startOfDay();
        $maximo = self::mesMaximo($ahora);

        return $mes->gt($maximo) ? $maximo : $mes;
    }

    /**
     * La lista del mes: cada trabajador con su resumen.
     *
     * @return Collection<int, array<string, mixed>>
     */
    public static function mes(Negocio $negocio, CarbonInterface $mes, ?Sede $sede = null, ?CarbonInterface $ahora = null): Collection
    {
        $datos = self::datos($negocio, $mes);
        $sedes = $negocio->sedes()->pluck('nombre', 'id');

        return self::trabajadores($negocio)
            ->filter(fn (User $m) => ! $sede || $m->pivot->sede_id === null || (int) $m->pivot->sede_id === $sede->id)
            ->map(fn (User $m) => [
                'id' => $m->id,
                'nombre' => trim($m->name.' '.$m->apellidos),
                'inicial' => mb_strtoupper(mb_substr($m->name ?: '?', 0, 1)),
                'cargo' => $m->pivot->cargo,
                'sede' => $m->pivot->sede_id ? ($sedes[$m->pivot->sede_id] ?? null) : null,
                'resumen' => self::calcular($m, $mes, $datos, $ahora)['resumen'],
            ])
            ->values();
    }

    /**
     * El mes de un trabajador, día por día, y su resumen.
     *
     * @return array{dias: list<array<string, mixed>>, resumen: array<string, int|float>, novedades: Collection<int, NovedadPersonal>}|null
     */
    public static function delTrabajador(Negocio $negocio, int $userId, CarbonInterface $mes, ?CarbonInterface $ahora = null): ?array
    {
        $miembro = self::trabajadores($negocio)->firstWhere('id', $userId);
        if (! $miembro) {
            return null;
        }
        $datos = self::datos($negocio, $mes);

        return self::calcular($miembro, $mes, $datos, $ahora)
            + ['novedades' => $datos['novedades']->get($userId, collect())->sortBy('desde')->values()];
    }

    /**
     * Las hojas del Excel del mes (para el contador): Resumen por trabajador,
     * Detalle día por día (hasta hoy) y Novedades.
     *
     * @return array<string, array{columnas: list<string>, filas: list<list<mixed>>, anchos: list<int>}>
     */
    public static function paraExcel(Negocio $negocio, CarbonInterface $mes, ?Sede $sede = null, ?CarbonInterface $ahora = null): array
    {
        $ahora ??= now();
        $datos = self::datos($negocio, $mes);
        $sedes = $negocio->sedes()->pluck('nombre', 'id');
        $miembros = self::trabajadores($negocio)
            ->filter(fn (User $m) => ! $sede || $m->pivot->sede_id === null || (int) $m->pivot->sede_id === $sede->id)
            ->values();
        $resumen = [];
        $detalle = [];
        $novedades = [];

        foreach ($miembros as $m) {
            $nombre = trim($m->name.' '.$m->apellidos);
            $sedeNombre = $m->pivot->sede_id ? ($sedes[$m->pivot->sede_id] ?? '') : 'Todas';
            $calculo = self::calcular($m, $mes, $datos, $ahora);
            $r = $calculo['resumen'];
            $resumen[] = [$nombre, $m->pivot->cargo ?? '', $sedeNombre, $r['debia'], $r['trabajo'], $r['tarde'], $r['faltas'], $r['novedades'], $r['extra'], $r['horas']];

            foreach ($calculo['dias'] as $d) {
                // Solo hasta hoy (los domingos, festivos y vacaciones que vienen no son «lo que pasó»).
                if ($d['fecha']->gt($ahora)) {
                    continue;
                }
                $l = $d['llegada_modelo'];
                $correccion = $l?->cambios->firstWhere('tipo', '!=', 'salida_olvidada');
                $detalle[] = [
                    $d['fecha']->format('Y-m-d'),
                    ucfirst($d['fecha']->copy()->locale('es')->translatedFormat('l')),
                    $nombre,
                    self::ESTADOS[$d['estado']] ?: '',
                    $d['esperada'] ?? '',
                    $d['llegada'] ?? '',
                    $d['salida'] ?? ($l ? 'No marcó' : ''),
                    $d['horas'],
                    $d['minutos_tarde'] ?: null,
                    $d['festivo'] ?? '',
                    $d['novedad']?->tipoTexto() ?? '',
                    collect([
                        $d['extra'] ? 'Día extra (no le tocaba)' : null,
                        $d['salida_la_puso'] ? 'La salida la dijo después' : null,
                        $correccion ? 'Corregida por '.($correccion->autor?->name ?? 'alguien').': '.$correccion->motivo : null,
                    ])->filter()->join('. '),
                ];
            }

            foreach ($datos['novedades']->get($m->id, collect())->sortBy('desde') as $n) {
                $novedades[] = [$nombre, $n->tipoTexto(), $n->desde->format('Y-m-d'), $n->hasta->format('Y-m-d'), $n->desde->diffInDays($n->hasta) + 1, $n->nota ?? '', $n->creador?->name ?? ''];
            }
        }

        return [
            'Resumen' => [
                'columnas' => ['Trabajador', 'Cargo', 'Sede', 'Días que le tocaban', 'Días trabajados', 'Llegó tarde', 'Faltas', 'Días con novedad', 'Días extra', 'Horas trabajadas'],
                'filas' => $resumen,
                'anchos' => [28, 22, 22, 12, 12, 10, 8, 12, 10, 12],
            ],
            'Detalle' => [
                'columnas' => ['Fecha', 'Día', 'Trabajador', 'Estado', 'Debía entrar', 'Llegó', 'Salió', 'Horas', 'Minutos tarde', 'Festivo', 'Novedad', 'Observaciones'],
                'filas' => $detalle,
                'anchos' => [12, 11, 28, 14, 13, 12, 12, 8, 10, 24, 13, 50],
            ],
            'Novedades' => [
                'columnas' => ['Trabajador', 'Tipo', 'Desde', 'Hasta', 'Días', 'Nota', 'La registró'],
                'filas' => $novedades,
                'anchos' => [28, 13, 12, 12, 8, 40, 20],
            ],
        ];
    }

    /** Llegadas y novedades del mes de todo el negocio, y desde cuándo marcan. @return array<string, mixed> */
    private static function datos(Negocio $negocio, CarbonInterface $mes): array
    {
        $desde = $mes->copy()->startOfMonth()->toDateString();
        $hasta = $mes->copy()->endOfMonth()->toDateString();

        return [
            'llegadas' => $negocio->llegadas()->whereBetween('fecha', [$desde, $hasta])->with('cambios.autor')->get()
                ->groupBy('user_id')->map(fn (Collection $l) => $l->keyBy(fn (Llegada $x) => $x->fecha->toDateString())),
            'novedades' => $negocio->novedadesPersonal()->whereDate('desde', '<=', $hasta)->whereDate('hasta', '>=', $desde)->with('creador')->get()->groupBy('user_id'),
            'primera' => ($p = $negocio->llegadas()->min('fecha')) ? Carbon::parse($p)->startOfDay() : null,
        ];
    }

    /** @return array{dias: list<array<string, mixed>>, resumen: array<string, int|float>} */
    private static function calcular(User $miembro, CarbonInterface $mes, array $datos, ?CarbonInterface $ahora): array
    {
        $ahora ??= now();
        $hoy = Carbon::instance($ahora)->startOfDay();
        $horario = Horario::leer($miembro->pivot->horario);
        $llegadas = $datos['llegadas']->get($miembro->id, collect());
        $novedades = $datos['novedades']->get($miembro->id, collect());
        $primera = $datos['primera'];
        $resumen = ['debia' => 0, 'trabajo' => 0, 'tarde' => 0, 'faltas' => 0, 'extra' => 0, 'novedades' => 0, 'horas' => 0.0];
        $dias = [];

        for ($dia = $mes->copy()->startOfMonth()->startOfDay(); $dia->month === $mes->month; $dia = $dia->copy()->addDay()) {
            $turno = $horario[$dia->isoWeekday()] ?? null;
            /** @var Llegada|null $llegada */
            $llegada = $llegadas->get($dia->toDateString());
            $novedad = $novedades->first(fn (NovedadPersonal $n) => $n->cubre($dia));
            $festivo = Festivos::nombre($dia);
            $leTocaba = $turno && ! $festivo && ! $novedad;
            $tarde = $llegada?->minutosTarde();
            $horas = $llegada?->horasTrabajadas();

            $estado = match (true) {
                $llegada !== null => $tarde > 0 ? 'tarde' : 'trabajo',
                $novedad !== null => $novedad->tipo,
                $festivo !== null && ($turno || $horario === null) => 'festivo',
                $horario === null => $dia->gt($hoy) ? 'futuro' : 'sin_horario',
                ! $turno => 'descanso',
                $dia->gt($hoy) => 'futuro',
                $dia->isSameDay($hoy) => 'hoy',
                ! $primera || $dia->lt($primera) => 'sin_registro',
                default => 'falta',
            };

            if ($llegada) {
                $leTocaba ? $resumen['trabajo']++ : $resumen['extra']++;
                $resumen['tarde'] += $tarde > 0 ? 1 : 0;
                $resumen['horas'] += $horas ?? 0;
            }
            if ($leTocaba && ($llegada || $estado === 'falta')) {
                $resumen['debia']++;
            }
            $resumen['faltas'] += $estado === 'falta' ? 1 : 0;
            $resumen['novedades'] += $novedad && $dia->lte($hoy) ? 1 : 0;

            $dias[] = [
                'fecha' => $dia,
                'estado' => $estado,
                'extra' => $llegada !== null && ! $leTocaba,
                'esperada' => Horario::hora($turno['entrada'] ?? null) ?: null,
                // «07:30»: para llenar el formulario al agregar una llegada.
                'esperada_valor' => $turno['entrada'] ?? null,
                'llegada' => $llegada ? Horario::hora($llegada->entrada_at->format('H:i')) : null,
                'salida' => $llegada?->salida_at ? Horario::hora($llegada->salida_at->format('H:i')) : null,
                'salida_la_puso' => $llegada?->salida_origen === 'trabajador',
                'horas' => $horas,
                // Llegó antes de su hora: las horas cuentan desde su hora de entrada.
                'horas_desde' => $llegada && $llegada->cuentaDesde()->gt($llegada->entrada_at) ? Horario::hora($llegada->entrada_esperada) : null,
                'minutos_tarde' => $tarde,
                'festivo' => $festivo,
                'novedad' => $novedad,
                'llegada_modelo' => $llegada,
            ];
        }
        $resumen['horas'] = round($resumen['horas'], 1);

        return ['dias' => $dias, 'resumen' => $resumen];
    }

    /**
     * Registra un permiso, una incapacidad o unas vacaciones (un día o un
     * rango). No se puede cruzar con otra novedad del mismo trabajador.
     */
    public static function registrarNovedad(Negocio $negocio, User $autor, int $trabajadorId, string $tipo, string $desde, string $hasta, ?string $nota): NovedadPersonal
    {
        abort_unless(Gestion::tieneModulo($negocio, 'personal') && Gestion::puede($autor, $negocio, 'personal.corregir'), 403, 'No tienes permiso para registrar novedades.');
        if (! self::trabajadores($negocio)->contains('id', $trabajadorId)) {
            throw ValidationException::withMessages(['user_id' => 'Esa persona no trabaja en el negocio.']);
        }
        if (! isset(NovedadPersonal::TIPOS[$tipo])) {
            throw ValidationException::withMessages(['tipo' => 'Elige permiso, incapacidad o vacaciones.']);
        }
        $inicio = self::fecha($desde, 'desde');
        $fin = self::fecha($hasta, 'hasta');
        if ($fin->lt($inicio)) {
            throw ValidationException::withMessages(['hasta' => 'El último día no puede ser antes del primero.']);
        }
        if ($inicio->diffInDays($fin) > 365) {
            throw ValidationException::withMessages(['hasta' => 'Una novedad puede durar hasta un año.']);
        }
        $cruce = $negocio->novedadesPersonal()->where('user_id', $trabajadorId)
            ->whereDate('desde', '<=', $fin->toDateString())->whereDate('hasta', '>=', $inicio->toDateString())->first();
        if ($cruce) {
            throw ValidationException::withMessages(['desde' => 'Esos días se cruzan con otra novedad: '.mb_strtolower($cruce->resumen()).'.']);
        }

        return $negocio->novedadesPersonal()->create([
            'user_id' => $trabajadorId,
            'tipo' => $tipo,
            'desde' => $inicio->toDateString(),
            'hasta' => $fin->toDateString(),
            'nota' => $nota !== null && trim($nota) !== '' ? mb_substr(trim($nota), 0, 200) : null,
            'creada_por' => $autor->id,
        ]);
    }

    private static function fecha(string $texto, string $campo): Carbon
    {
        $dia = preg_match('/\A\d{4}-\d{2}-\d{2}\z/', $texto) ? Carbon::createFromFormat('Y-m-d', $texto)?->startOfDay() : null;
        if (! $dia || $dia->format('Y-m-d') !== $texto) {
            throw ValidationException::withMessages([$campo => 'Elige un día válido.']);
        }

        return $dia;
    }

    private static function trabajadores(Negocio $negocio): Collection
    {
        return $negocio->miembrosActivos()->wherePivot('rol', '!=', Negocio::ROL_PROPIETARIO)->orderBy('name')->get();
    }
}
