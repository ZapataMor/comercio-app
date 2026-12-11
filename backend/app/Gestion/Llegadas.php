<?php

namespace App\Gestion;

use App\Models\Llegada;
use App\Models\LlegadaCambio;
use App\Models\Negocio;
use App\Models\PantallaSede;
use App\Models\Sede;
use App\Models\User;
use App\Notifications\LlegadasPendientes;
use App\Support\Festivos;
use App\Support\Push;
use Illuminate\Support\Facades\DB;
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
 * - Si su sede lo pide, se marca escaneando el código de la pantalla de la
 *   sede (App\Gestion\PantallasSede): la llegada queda en esa sede y con
 *   origen «sede». Sin pantalla, basta el botón.
 */
final class Llegadas
{
    /** Minutos después de la hora de entrada que todavía cuentan como a tiempo. */
    public const TOLERANCIA_MINUTOS = 5;

    /**
     * Puede marcar la llegada desde estos minutos antes de su hora de entrada.
     * Llegar antes no suma horas: cuentan desde su hora (Llegada::cuentaDesde).
     */
    public const MARCAR_ANTES_MINUTOS = 30;

    /** Si marca la salida más de esto antes de su hora de salida, la app le pregunta si ya se va. */
    public const SALIDA_TEMPRANO_MINUTOS = 60;

    /** «20 min tarde», «1 h tarde», «1 h 53 min tarde»: más de una hora se lee mejor en horas. */
    public static function textoTarde(int $minutos): string
    {
        if ($minutos < 60) {
            return $minutos.' min tarde';
        }
        $resto = $minutos % 60;

        return intdiv($minutos, 60).' h'.($resto ? ' '.$resto.' min' : '').' tarde';
    }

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
        // Festivos y novedades (permiso, incapacidad, vacaciones) también son días de descanso.
        $novedades = $negocio->novedadesPersonal()->where('user_id', $user->id)
            ->whereDate('hasta', '>=', $ahora->toDateString())->whereDate('desde', '<=', $ahora->copy()->addDays(60)->toDateString())->get();
        $novedadHoy = $novedades->first(fn ($n) => $n->cubre($ahora->copy()->startOfDay()));
        $festivo = Festivos::nombre($ahora);
        $descansa = ($horario !== null && ! $hoy) || ($hoy && ($festivo || $novedadHoy));
        $desde = self::desdeCuandoMarca($hoy, $descansa, $ahora);

        return [
            'razon' => match (true) {
                $novedadHoy !== null => $novedadHoy->tipoTexto().($novedadHoy->hasta->isSameDay($ahora) ? '' : ' hasta el '.$novedadHoy->hasta->copy()->locale('es')->translatedFormat('j \d\e F')),
                $festivo !== null => 'Festivo: '.$festivo,
                default => null,
            },
            'estado' => match (true) {
                $llegada?->salida_at !== null => 'termino',
                $llegada !== null => 'trabajando',
                $descansa => 'descansa',
                default => 'por_marcar',
            },
            'sede' => $sede?->nombre,
            // «7:00 a. m.» mientras todavía es muy temprano para marcar la llegada.
            'marca_desde' => ! $llegada && $desde && $ahora->lt($desde) ? Horario::hora($desde->format('H:i')) : null,
            'entrada_esperada' => Horario::hora($hoy['entrada'] ?? null) ?: null,
            'salida_esperada' => Horario::hora($hoy['salida'] ?? null) ?: null,
            'llegada' => $llegada ? Horario::hora($llegada->entrada_at->format('H:i')) : null,
            'salida' => $llegada?->salida_at ? Horario::hora($llegada->salida_at->format('H:i')) : null,
            'minutos_tarde' => $llegada?->minutosTarde(),
            // Falta mucho para su salida: la app le pregunta antes de marcarla (un toque sin querer cierra su día).
            'salida_temprano' => $llegada && ! $llegada->salida_at && ($hoy['salida'] ?? null)
                && $ahora->lt($ahora->copy()->setTimeFromTimeString($hoy['salida'])->subMinutes(self::SALIDA_TEMPRANO_MINUTOS)),
            'vuelve' => $descansa && ! $llegada && $horario !== null ? self::proximoDia($horario, $ahora, $novedades) : null,
            'olvido' => self::datosOlvido(self::salidaOlvidada($negocio, $user, $ahora), $ahora),
            // Su sede pide el código de la pantalla: la app abre la cámara en vez de marcar con el botón.
            'con_codigo' => PantallasSede::pideCodigo($negocio, $miembro),
        ];
    }

    /** Minutos de espera que se pueden elegir para el aviso (null = apagado). */
    public const ESPERAS_AVISO = [10, 15, 30, 60];

    /**
     * Le avisa al dueño (y a quien vea las llegadas) quién no ha llegado:
     * le tocaba hoy (sin festivo ni novedad), ya pasaron los minutos de espera
     * después de su hora de entrada, todavía no termina su turno, no marcó y
     * no se le había avisado. Los que se cumplen juntos van en un solo aviso.
     * Solo en negocios que de verdad usan las llegadas (alguna en la última
     * semana): si no, todos los días saldrían todos.
     *
     * @return int cuántos trabajadores entraron en el aviso
     */
    public static function avisarPendientes(Negocio $negocio, ?CarbonInterface $ahora = null): int
    {
        $ahora ??= now();
        // Un negocio recién creado en memoria no trae el valor por defecto de la columna.
        if (! array_key_exists('aviso_llegadas_min', $negocio->getAttributes())) {
            $negocio->refresh();
        }
        $espera = $negocio->aviso_llegadas_min;
        if ($espera === null || $negocio->archivado_at || ! Gestion::tieneModulo($negocio, 'personal') || Festivos::esFestivo($ahora)) {
            return 0;
        }
        if (! $negocio->llegadas()->whereDate('fecha', '>=', $ahora->copy()->subDays(7)->toDateString())->exists()) {
            return 0;
        }

        $hoy = $ahora->toDateString();
        $yaLlegaron = $negocio->llegadas()->whereDate('fecha', $hoy)->pluck('user_id')->all();
        $yaAvisados = DB::table('avisos_llegada')->where('negocio_id', $negocio->id)->whereDate('fecha', $hoy)->pluck('user_id')->all();
        $conNovedad = $negocio->novedadesPersonal()->whereDate('desde', '<=', $hoy)->whereDate('hasta', '>=', $hoy)->pluck('user_id')->all();
        $sedes = $negocio->sedes()->pluck('nombre', 'id');

        $faltan = self::trabajadores($negocio)->orderBy('name')->get()
            ->reject(fn (User $m) => in_array($m->id, [...$yaLlegaron, ...$yaAvisados, ...$conNovedad], true))
            ->filter(function (User $m) use ($ahora, $espera) {
                $turno = Horario::leer($m->pivot->horario)[$ahora->isoWeekday()] ?? null;
                if (! $turno || ! $turno['entrada']) {
                    return false;
                }
                $entrada = $ahora->copy()->setTimeFromTimeString($turno['entrada']);
                $salida = $turno['salida'] ? $ahora->copy()->setTimeFromTimeString($turno['salida']) : $entrada->copy()->endOfDay();

                return $ahora->gte($entrada->copy()->addMinutes($espera)) && $ahora->lt($salida);
            })
            ->values();
        if ($faltan->isEmpty()) {
            return 0;
        }

        DB::table('avisos_llegada')->insertOrIgnore($faltan->map(fn (User $m) => [
            'negocio_id' => $negocio->id, 'user_id' => $m->id, 'fecha' => $hoy, 'created_at' => $ahora,
        ])->all());

        $quienes = $faltan->map(fn (User $m) => [
            'nombre' => trim($m->name.' '.$m->apellidos),
            'sede' => $m->pivot->sede_id && $sedes->count() > 1 ? ($sedes[$m->pivot->sede_id] ?? null) : null,
            'entrada' => Horario::hora((Horario::leer($m->pivot->horario)[$ahora->isoWeekday()] ?? [])['entrada'] ?? null),
        ])->all();
        Push::enviar(self::destinatariosAviso($negocio), new LlegadasPendientes($negocio, $quienes));

        return count($quienes);
    }

    /** El dueño, los administradores del negocio y quien tenga «Ver llegadas». */
    public static function destinatariosAviso(Negocio $negocio): Collection
    {
        return $negocio->miembrosActivos()->get()
            ->filter(fn (User $m) => $negocio->administra($m) || Gestion::puede($m, $negocio, 'personal.llegadas'))
            ->values();
    }

    /** Días hacia atrás en los que todavía se le pregunta por la salida que no marcó. */
    public const DIAS_PARA_OLVIDO = 7;

    /** La última llegada de días anteriores sin salida (si es de esta semana). */
    public static function salidaOlvidada(Negocio $negocio, User $user, ?CarbonInterface $ahora = null): ?Llegada
    {
        $ahora ??= now();

        return $negocio->llegadas()->where('user_id', $user->id)->whereNull('salida_at')
            ->whereDate('fecha', '<', $ahora->toDateString())
            ->whereDate('fecha', '>=', $ahora->copy()->subDays(self::DIAS_PARA_OLVIDO)->toDateString())
            ->latest('fecha')->first();
    }

    /** Lo que muestra la app para preguntarle a qué hora salió. @return array<string, mixed>|null */
    private static function datosOlvido(?Llegada $llegada, CarbonInterface $ahora): ?array
    {
        if (! $llegada) {
            return null;
        }
        $dia = $llegada->fecha;

        return [
            'id' => $llegada->id,
            'dia' => $dia->isSameDay($ahora->copy()->subDay()) ? 'ayer' : 'el '.mb_strtolower(Horario::DIAS[$dia->isoWeekday()]).' '.$dia->day,
            'llegada' => Horario::hora($llegada->entrada_at->format('H:i')),
            // «17:30» y «5:30 p. m.»: la salida de su horario, para ofrecerla primero.
            'salida_esperada' => $llegada->salida_esperada,
            'salida_esperada_texto' => Horario::hora($llegada->salida_esperada) ?: null,
            // Desde qué hora puede decir que salió (después de llegar).
            'desde' => $llegada->entrada_at->format('H:i'),
        ];
    }

    /**
     * «Olvidé marcar la salida»: el trabajador dice a qué hora salió un día
     * anterior. Queda como puesta por él (el dueño lo ve) y en el historial.
     */
    public static function decirSalida(Negocio $negocio, User $user, int $llegadaId, string $hora, ?CarbonInterface $ahora = null): Llegada
    {
        $ahora ??= now();
        abort_unless(self::miembro($negocio, $user) && Gestion::tieneModulo($negocio, 'personal'), 403, 'Este negocio no lleva las llegadas en Vitrina.');
        $llegada = self::salidaOlvidada($negocio, $user, $ahora);
        if (! $llegada || $llegada->id !== $llegadaId) {
            throw ValidationException::withMessages(['hora' => 'Esa salida ya quedó o ya pasó mucho tiempo. Si hay que corregirla, díselo al dueño.']);
        }
        $salida = self::aHora($llegada->fecha, $hora, 'hora');
        if ($salida->lte($llegada->entrada_at)) {
            throw ValidationException::withMessages(['hora' => 'La salida debe ser después de tu llegada ('.Horario::hora($llegada->entrada_at->format('H:i')).').']);
        }

        $antes = $llegada->horas();
        $llegada->update(['salida_at' => $salida, 'salida_origen' => 'trabajador']);
        $llegada->cambios()->create(['user_id' => $user->id, 'tipo' => 'salida_olvidada', 'antes' => $antes, 'despues' => $llegada->horas()]);

        return $llegada;
    }

    /**
     * El dueño (o quien tenga «Corregir llegadas y salidas») agrega o corrige
     * la llegada de un trabajador un día. El motivo es obligatorio y todo
     * queda en el historial con quién lo hizo.
     */
    public static function corregir(Negocio $negocio, User $autor, int $trabajadorId, string $fecha, string $entrada, ?string $salida, string $motivo, ?CarbonInterface $ahora = null): Llegada
    {
        $ahora ??= now();
        abort_unless(Gestion::tieneModulo($negocio, 'personal') && Gestion::puede($autor, $negocio, 'personal.corregir'), 403, 'No tienes permiso para corregir llegadas.');
        $trabajador = self::trabajadores($negocio)->whereKey($trabajadorId)->first();
        if (! $trabajador) {
            throw ValidationException::withMessages(['user_id' => 'Esa persona no trabaja en el negocio.']);
        }
        if (! preg_match('/\A\d{4}-\d{2}-\d{2}\z/', $fecha) || ! ($dia = Carbon::createFromFormat('Y-m-d', $fecha)?->startOfDay()) || $dia->format('Y-m-d') !== $fecha) {
            throw ValidationException::withMessages(['fecha' => 'Elige un día válido.']);
        }
        if ($dia->gt($ahora->copy()->startOfDay())) {
            throw ValidationException::withMessages(['fecha' => 'No se puede marcar un día que todavía no llega.']);
        }
        $desde = self::aHora($dia, $entrada, 'entrada');
        $hasta = $salida !== null && $salida !== '' ? self::aHora($dia, $salida, 'salida') : null;
        if ($desde->gt($ahora)) {
            throw ValidationException::withMessages(['entrada' => 'La llegada no puede ser más tarde que ahora.']);
        }
        if ($hasta && $hasta->lte($desde)) {
            throw ValidationException::withMessages(['salida' => 'La salida debe ser después de la llegada.']);
        }
        if ($hasta && $hasta->gt($ahora)) {
            throw ValidationException::withMessages(['salida' => 'La salida no puede ser más tarde que ahora.']);
        }
        $motivo = trim($motivo);
        if ($motivo === '') {
            throw ValidationException::withMessages(['motivo' => 'Escribe el motivo: queda en el historial.']);
        }

        $llegada = $negocio->llegadas()->where('user_id', $trabajador->id)->whereDate('fecha', $dia->toDateString())->first();
        $antes = $llegada?->horas();
        if ($llegada) {
            $llegada->fill(['entrada_at' => $desde, 'salida_at' => $hasta]);
            if ($llegada->isDirty('entrada_at')) {
                $llegada->origen = 'negocio';
            }
            if ($llegada->isDirty('salida_at')) {
                $llegada->salida_origen = $hasta ? 'negocio' : null;
            }
            if (! $llegada->isDirty()) {
                throw ValidationException::withMessages(['entrada' => 'No cambiaste nada.']);
            }
            $llegada->save();
        } else {
            $turno = Horario::leer($trabajador->pivot->horario)[$dia->isoWeekday()] ?? null;
            $llegada = $negocio->llegadas()->create([
                'user_id' => $trabajador->id,
                'sede_id' => $trabajador->pivot->sede_id,
                'fecha' => $dia->toDateString(),
                'entrada_at' => $desde,
                'salida_at' => $hasta,
                'salida_origen' => $hasta ? 'negocio' : null,
                'entrada_esperada' => $turno['entrada'] ?? null,
                'salida_esperada' => $turno['salida'] ?? null,
                'origen' => 'negocio',
            ]);
        }
        $llegada->cambios()->create([
            'user_id' => $autor->id,
            'tipo' => $antes ? 'corregida' : 'agregada',
            'antes' => $antes,
            'despues' => $llegada->horas(),
            'motivo' => mb_substr($motivo, 0, 200),
        ]);

        return $llegada;
    }

    /** «17:30» de ese día; error en $campo si no es una hora. */
    private static function aHora(CarbonInterface $dia, string $hora, string $campo): Carbon
    {
        if (! preg_match('/\A([01]\d|2[0-3]):([0-5]\d)\z/', $hora)) {
            throw ValidationException::withMessages([$campo => 'Escribe la hora completa (por ejemplo 5:30 p. m.).']);
        }

        return Carbon::parse($dia->toDateString().' '.$hora);
    }

    /**
     * Desde qué hora puede marcar la llegada hoy, o null si a cualquier hora:
     * sin hora de entrada fija, o un día de descanso (festivo, novedad) en el que igual vino.
     *
     * @param  array{entrada: ?string, salida: ?string}|null  $turno
     */
    private static function desdeCuandoMarca(?array $turno, bool $descansa, CarbonInterface $ahora): ?Carbon
    {
        if ($descansa || ! ($turno['entrada'] ?? null)) {
            return null;
        }

        return Carbon::instance($ahora)->setTimeFromTimeString($turno['entrada'])->subMinutes(self::MARCAR_ANTES_MINUTOS);
    }

    /** Con `$pantalla`, la marca viene del código escaneado en esa sede. */
    public static function marcarLlegada(Negocio $negocio, User $user, ?CarbonInterface $ahora = null, ?PantallaSede $pantalla = null): Llegada
    {
        $ahora ??= now();
        $miembro = self::miembro($negocio, $user);
        abort_unless($miembro && Gestion::tieneModulo($negocio, 'personal'), 403, 'Este negocio no lleva las llegadas en Vitrina.');
        self::exigirCodigo($negocio, $miembro, $pantalla, 'llegada');
        $ya = $negocio->llegadas()->where('user_id', $user->id)->whereDate('fecha', $ahora->toDateString())->first();
        if ($ya) {
            throw ValidationException::withMessages(['llegada' => 'Ya marcaste tu llegada hoy a las '.Horario::hora($ya->entrada_at->format('H:i'))]);
        }
        $desde = self::hoyPara($negocio, $user, $ahora)['marca_desde'];
        if ($desde) {
            throw ValidationException::withMessages(['llegada' => 'Todavía es temprano: puedes marcar tu llegada desde las '.$desde]);
        }
        $hoy = Horario::leer($miembro->pivot->horario)[$ahora->isoWeekday()] ?? null;

        return $negocio->llegadas()->create([
            'user_id' => $user->id,
            // Con el código, la sede donde de verdad está; con el botón, la suya.
            'sede_id' => $pantalla?->sede_id ?? $miembro->pivot->sede_id,
            'fecha' => $ahora->toDateString(),
            'entrada_at' => $ahora,
            'entrada_esperada' => $hoy['entrada'] ?? null,
            'salida_esperada' => $hoy['salida'] ?? null,
            'origen' => $pantalla ? 'sede' : 'app',
        ]);
    }

    /** Su sede pide el código y llegó sin él (el botón de una app vieja o una petición a mano). */
    private static function exigirCodigo(Negocio $negocio, User $miembro, ?PantallaSede $pantalla, string $campo): void
    {
        if (! $pantalla && PantallasSede::pideCodigo($negocio, $miembro)) {
            throw ValidationException::withMessages([$campo => 'En tu sede se marca con el código de la pantalla: escanéalo desde la app.']);
        }
    }

    public static function marcarSalida(Negocio $negocio, User $user, ?CarbonInterface $ahora = null, ?PantallaSede $pantalla = null): Llegada
    {
        $ahora ??= now();
        $miembro = self::miembro($negocio, $user);
        abort_unless($miembro && Gestion::tieneModulo($negocio, 'personal'), 403, 'Este negocio no lleva las llegadas en Vitrina.');
        self::exigirCodigo($negocio, $miembro, $pantalla, 'salida');
        $llegada = $negocio->llegadas()->where('user_id', $user->id)->whereDate('fecha', $ahora->toDateString())->first();
        if (! $llegada) {
            throw ValidationException::withMessages(['salida' => 'Primero marca tu llegada.']);
        }
        if ($llegada->salida_at) {
            throw ValidationException::withMessages(['salida' => 'Ya marcaste tu salida a las '.Horario::hora($llegada->salida_at->format('H:i'))]);
        }
        $llegada->update(['salida_at' => $ahora, 'salida_origen' => $pantalla ? 'sede' : 'app']);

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
        $llegadas = $negocio->llegadas()->whereDate('fecha', $dia->toDateString())->with('cambios.autor')->get()->keyBy('user_id');
        $sedes = $negocio->sedes()->pluck('nombre', 'id');
        // Festivo o novedad (permiso, incapacidad, vacaciones): ese día no se le espera.
        $festivo = Festivos::nombre($dia);
        $novedades = $negocio->novedadesPersonal()->whereDate('desde', '<=', $dia->toDateString())->whereDate('hasta', '>=', $dia->toDateString())->get()->keyBy('user_id');

        $filas = self::trabajadores($negocio)->orderBy('name')->get()
            ->filter(fn (User $m) => ! $sede || $m->pivot->sede_id === null || (int) $m->pivot->sede_id === $sede->id)
            ->map(function (User $m) use ($llegadas, $dia, $ahora, $esHoy, $sedes, $festivo, $novedades) {
                $horario = Horario::leer($m->pivot->horario);
                $turno = $horario[$dia->isoWeekday()] ?? null;
                $llegada = $llegadas->get($m->id);
                $tarde = $llegada?->minutosTarde();
                $entrada = $turno['entrada'] ?? null;
                $novedad = $novedades->get($m->id);

                $grupo = match (true) {
                    $llegada !== null && $tarde > 0 => 'tarde',
                    $llegada !== null && $tarde === 0 => 'a_tiempo',
                    // Llegó, pero ese día no tenía hora (descanso o sin horario): no suma a «a tiempo».
                    $llegada !== null => 'sin_hora',
                    $horario !== null && ! $turno => 'descansa',
                    $novedad !== null || ($festivo !== null && ($turno || $horario === null)) => 'descansa',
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
                    'en_descanso' => ($horario !== null && ! $turno) || $novedad !== null || $festivo !== null,
                    // Por qué descansa ese día, si no es su día libre: «vacaciones» o «festivo».
                    'motivo' => $novedad ? mb_strtolower($novedad->tipoTexto()) : ($festivo && $turno ? 'festivo' : null),
                    // Ya pasó el día y no marcó la salida.
                    'sin_salida' => $llegada !== null && ! $llegada->salida_at && ! $esHoy,
                    'salida_la_puso' => $llegada?->salida_origen === 'trabajador' ? 'trabajador' : null,
                    // Llegó escaneando el código de la pantalla de la sede.
                    'con_codigo' => $llegada?->origen === 'sede',
                    // La última corrección del dueño (no la del trabajador): «Ismael: se le olvidó».
                    'correccion' => ($c = $llegada?->cambios->firstWhere('tipo', '!=', 'salida_olvidada'))
                        ? ($c->autor?->name ?? 'Alguien').' '.mb_strtolower(LlegadaCambio::TIPOS[$c->tipo] ?? 'La cambió').' el '.$c->created_at->format('d/m g:i a').($c->motivo ? ': '.$c->motivo : '')
                        : null,
                    // Para abrir el formulario de corrección ya lleno.
                    'formulario' => [
                        'user_id' => $m->id,
                        'fecha' => $dia->toDateString(),
                        'entrada' => $llegada?->entrada_at->format('H:i') ?? $entrada,
                        'salida' => $llegada?->salida_at?->format('H:i') ?? ($llegada ? ($turno['salida'] ?? null) : null),
                        'nuevo' => $llegada === null,
                    ],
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
            'festivo' => $festivo,
            'sinRegistro' => $sinRegistro,
        ];
    }

    /** «Mañana» o «el lunes»: el próximo día que le toca. */
    /** Se salta festivos y novedades (vacaciones de dos semanas: vuelve después). */
    private static function proximoDia(array $horario, CarbonInterface $ahora, ?Collection $novedades = null): ?string
    {
        for ($i = 1; $i <= 60; $i++) {
            $dia = $ahora->copy()->addDays($i)->startOfDay();
            if (! isset($horario[$dia->isoWeekday()]) || Festivos::esFestivo($dia) || $novedades?->contains(fn ($n) => $n->cubre($dia))) {
                continue;
            }
            $hora = Horario::hora($horario[$dia->isoWeekday()]['entrada'] ?? null);
            $cuando = match (true) {
                $i === 1 => 'mañana',
                $i < 7 => 'el '.mb_strtolower(Horario::DIAS[$dia->isoWeekday()]),
                default => 'el '.mb_strtolower(Horario::DIAS[$dia->isoWeekday()]).' '.$dia->copy()->locale('es')->translatedFormat('j \d\e F'),
            };

            return $cuando.($hora ? ' a las '.$hora : '');
        }

        return null;
    }

    private static function trabajadores(Negocio $negocio)
    {
        return $negocio->miembrosActivos()->wherePivot('rol', '!=', Negocio::ROL_PROPIETARIO);
    }
}
