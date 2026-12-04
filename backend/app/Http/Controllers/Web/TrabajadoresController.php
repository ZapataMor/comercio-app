<?php

namespace App\Http\Controllers\Web;

use App\Gestion\DiasTrabajados;
use App\Gestion\Gestion;
use App\Gestion\Horario;
use App\Gestion\Llegadas;
use App\Http\Controllers\Controller;
use App\Models\InvitacionTrabajo;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\TareaTrabajo;
use App\Models\User;
use App\Notifications\TareaAsignada;
use App\Support\EquipoNegocio;
use App\Support\ErrorEquipo;
use App\Support\ExcelSimple;
use App\Support\Parcial;
use App\Support\Push;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Trabajadores del panel web (módulo del núcleo «equipo»). El dueño no es un
 * trabajador: no sale en la lista ni se le asignan tareas.
 * - se asocian con el código público que cada persona tiene en su app; se
 *   crea una invitación y la persona la acepta desde la app,
 * - cada uno tiene su sede (si hay varias), su cargo y sus días y horas,
 * - el dueño o el administrador del negocio le da los permisos de Vitrina y
 *   los de los módulos,
 * - se le asignan tareas, que pueden ser atender un pedido en curso,
 * - si el negocio tiene Personal o Pagos al personal, sus pestañas salen aquí
 *   (Modulos: dentro_de «equipo»).
 */
class TrabajadoresController extends Controller
{
    /** Permisos de Vitrina (los de la app) con su texto para la web. */
    public const PERMISOS_VITRINA = [
        'gestionar_pedidos' => 'Atender los pedidos',
        'modificar_inventario' => 'Cambiar el catálogo',
        'cambiar_estado' => 'Abrir y cerrar el negocio',
        'administrador' => 'Administrador del negocio (todos los permisos)',
    ];

    public function index(Request $request): View|Response
    {
        $negocio = $this->negocio($request);
        $user = $request->user();
        $sedes = $negocio->sedes()->where('activa', true)->orderByDesc('principal')->orderBy('nombre')->get();

        $sede = $sedes->firstWhere('id', (int) $request->query('sede'));
        $todos = $this->trabajadores($negocio)->orderBy('name')->get();
        $miembros = $todos
            ->when($sede, fn ($c) => $c->filter(fn (User $m) => $m->pivot->sede_id === null || (int) $m->pivot->sede_id === $sede->id))
            // Primero los administradores del negocio.
            ->sortBy([fn ($a, $b) => (int) $b->pivot->administrador <=> (int) $a->pivot->administrador, fn ($a, $b) => strcasecmp($a->name, $b->name)])
            ->values();

        $estado = in_array($request->query('estado'), ['hechas', 'todas'], true) ? $request->query('estado') : 'pendientes';
        $de = (int) $request->query('trabajador');
        $tareas = $negocio->tareas()->with(['trabajador', 'creador', 'sede', 'pedido.cliente'])
            ->when($estado === 'pendientes', fn ($q) => $q->where('estado', '!=', 'hecha'))
            ->when($estado === 'hechas', fn ($q) => $q->where('estado', 'hecha'))
            ->when($de, fn ($q) => $q->where('user_id', $de))
            ->orderByRaw("CASE WHEN estado = 'hecha' THEN 1 ELSE 0 END")
            ->orderByRaw('fecha IS NULL')->orderBy('fecha')->orderByDesc('urgente')->latest('id')
            ->limit(300)->get();

        // Personal (Llegadas, Días trabajados) y Pagos suman sus pestañas aquí
        // si el negocio los tiene y la persona los puede ver.
        $deModulos = Gestion::pestanasDe($user, $negocio, 'equipo');
        $pestana = $request->query('pestana');

        // Llegadas: el tablero de un día (hoy si no se pide otro; nunca el futuro).
        $dia = today();
        if (is_string($request->query('dia')) && preg_match('/\A\d{4}-\d{2}-\d{2}\z/', $request->query('dia'))) {
            $pedido = Carbon::createFromFormat('Y-m-d', $request->query('dia'))->startOfDay();
            $dia = $pedido->lte(today()) ? $pedido : today();
        }

        // Llegadas y Días trabajados sin recargar: solo el pedazo de la pestaña
        // (panel-parcial.js lo cambia en la página).
        $comunes = [
            'sedes' => $sedes,
            'sedeFiltro' => $sede,
            'variasSedes' => $sedes->count() > 1,
            'puedeCorregir' => isset($deModulos['llegadas']) && Gestion::puede($user, $negocio, 'personal.corregir'),
            'administra' => $negocio->administra($user),
        ];
        if ($request->query('parcial') === 'dias' && isset($deModulos['dias'])) {
            return response()->view('negocio._dias', [...$comunes, ...$this->diasTrabajados($request, $negocio, $sede, true)])
                ->header('X-Parcial', 'dias');
        }
        if ($request->query('parcial') === 'llegadas' && isset($deModulos['llegadas'])) {
            return response()->view('negocio._llegadas', [...$comunes, 'diaLlegadas' => $dia, 'llegadas' => Llegadas::tablero($negocio, $dia, $sede)])
                ->header('X-Parcial', 'llegadas');
        }

        // La lista de trabajadores, la de tareas y los indicadores también
        // cambian sin recargar (filtros y avisos en vivo «equipo» y «tareas»).
        // Sus pedazos no necesitan Llegadas ni Días trabajados: se calculan solo
        // para la página completa.
        $pedazos = [
            'resumen' => 'negocio._trabajadores_resumen',
            'trabajadores' => 'negocio._trabajadores_lista',
            'tareas' => 'negocio._trabajadores_tareas',
        ];
        $esPedazo = is_string($request->query('parcial')) && isset($pedazos[$request->query('parcial')]);
        $contar = fn (int $n, string $uno, string $varios) => $n.' '.($n === 1 ? $uno : $varios);
        $filtradoTareas = $estado !== 'pendientes' || $de;

        return Parcial::o($request, 'negocio.trabajadores', [
            ...$comunes,
            'pestana' => in_array($pestana, ['tareas', ...array_keys($deModulos)], true) ? $pestana : 'trabajadores',
            'pestanasModulos' => $deModulos,
            // Para la ficha de cada trabajador: cómo va hoy.
            'llegadasHoy' => isset($deModulos['llegadas']) ? $negocio->llegadas()->whereDate('fecha', today())->get()->keyBy('user_id') : collect(),
            'miembros' => $miembros,
            'cuentaTrabajadores' => $sede ? $miembros->count().' de '.$contar($todos->count(), 'trabajador', 'trabajadores') : $contar($todos->count(), 'trabajador', 'trabajadores'),
            'todos' => $todos,
            'totalTrabajadores' => $todos->count(),
            'invitaciones' => $negocio->invitaciones()->where('estado', InvitacionTrabajo::PENDIENTE)->with(['invitado', 'sede'])->latest()->get(),
            'tareas' => $tareas,
            'estado' => $estado,
            'trabajadorFiltro' => $de,
            'filtradoTareas' => $filtradoTareas,
            'cuentaTareas' => $contar($tareas->count(), 'tarea', 'tareas'),
            // Para la tarjeta y el modal de cada trabajador, sin importar el filtro.
            'tareasDe' => $negocio->tareas()->where('estado', '!=', 'hecha')->with('pedido')
                ->orderByRaw('fecha IS NULL')->orderBy('fecha')->orderByDesc('urgente')->get()->groupBy('user_id'),
            'totalPendientes' => $negocio->tareas()->where('estado', '!=', 'hecha')->count(),
            'fechas' => $this->fechas(),
            'pedidosEnCurso' => $negocio->pedidos()->whereIn('estado', Pedido::EN_CURSO)->with('cliente')->latest()->limit(60)->get(),
            'asignables' => Gestion::permisosAsignables($negocio),
            'puedeAsignar' => $this->puedeAsignar($request),
            ...($esPedazo ? [] : [
                'diaLlegadas' => $dia,
                'llegadas' => isset($deModulos['llegadas']) ? Llegadas::tablero($negocio, $dia, $sede) : null,
                // Días trabajados: la lista del mes y el calendario de quien se eligió (el primero si no).
                ...$this->diasTrabajados($request, $negocio, $sede, isset($deModulos['dias'])),
            ]),
        ], $pedazos);
    }

    /** Vista previa antes de invitar: de quién es el código. */
    public function resolverCodigo(Request $request): JsonResponse
    {
        $negocio = $this->negocio($request);
        abort_unless($negocio->administra($request->user()), 403, 'Solo el dueño o el administrador del negocio asocia trabajadores.');
        $codigo = $request->validate(['codigo' => ['required', 'string', 'max:12']])['codigo'];
        $persona = EquipoNegocio::porCodigo($codigo);
        if (! $persona) {
            return response()->json(['message' => 'No existe nadie con ese código. Revisa que esté igual al de su app.'], 404);
        }

        $aviso = match (true) {
            $persona->id === $request->user()->id => 'Ese es tu propio código.',
            $negocio->miembros()->whereKey($persona->id)->exists() => 'Ya hace parte del negocio.',
            $negocio->invitaciones()->where('user_id', $persona->id)->where('estado', InvitacionTrabajo::PENDIENTE)->exists() => 'Ya tiene una invitación pendiente.',
            default => null,
        };

        return response()->json([
            'nombre' => $persona->nombre_completo,
            'codigo' => $persona->codigo_publico,
            'aviso' => $aviso,
        ]);
    }

    public function invitar(Request $request): RedirectResponse
    {
        $negocio = $this->negocio($request);
        abort_unless($negocio->administra($request->user()), 403, 'Solo el dueño o el administrador del negocio asocia trabajadores.');
        $request->validate(['codigo' => ['required', 'string', 'max:12']], [], ['codigo' => 'código']);
        $datos = $this->datosTrabajador($request, $negocio);

        try {
            $invitacion = EquipoNegocio::invitar($negocio, $request->user(), $request->input('codigo'), [
                ...$datos['pivote'],
                'horario' => $datos['horario'],
                'permisos_gestion' => $datos['modulos'],
            ]);
        } catch (ErrorEquipo $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }

        return redirect()->route('negocio.equipo')->with('ok', 'Se le envió la invitación a '.$invitacion->invitado->nombre_completo.'. Queda asociado cuando la acepte en su app.');
    }

    public function cancelarInvitacion(Request $request, int $invitacion): RedirectResponse
    {
        $negocio = $this->negocio($request);
        abort_unless($negocio->administra($request->user()), 403, 'Solo el dueño o el administrador del negocio cancela invitaciones.');
        $modelo = $negocio->invitaciones()->where('estado', InvitacionTrabajo::PENDIENTE)->findOrFail($invitacion);
        $modelo->delete();

        return redirect()->route('negocio.equipo')->with('ok', 'Se canceló la invitación de '.($modelo->invitado?->nombre_completo ?? 'esa persona').'.');
    }

    /** Sede, cargo, días y horas y permisos de un trabajador. */
    public function guardar(Request $request, int $miembro): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $quien = $request->user();
        abort_unless($negocio->administra($quien), 403, 'Solo el dueño o el administrador del negocio cambia los datos de los trabajadores.');
        $persona = $this->trabajadores($negocio)->whereKey($miembro)->firstOrFail();
        $datos = $this->datosTrabajador($request, $negocio);

        // Nadie se quita a sí mismo los permisos por error.
        $conPermisos = $persona->id !== $quien->id;
        DB::transaction(function () use ($negocio, $persona, $datos, $conPermisos) {
            $pivote = ['horario' => $datos['horario'] !== null ? json_encode($datos['horario']) : null] + $datos['pivote'];
            if (! $conPermisos) {
                $pivote = array_diff_key($pivote, array_flip(Negocio::PERMISOS));
            }
            $negocio->miembros()->updateExistingPivot($persona->id, $pivote);
            if ($conPermisos) {
                Gestion::guardarPermisos($negocio, $persona, $datos['modulos']);
            }
        });

        return redirect()->route('negocio.equipo')->with('ok', 'Se guardaron los datos de '.$persona->name.'.');
    }

    public function quitar(Request $request, int $miembro): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $persona = $negocio->miembros()->whereKey($miembro)->firstOrFail();
        try {
            EquipoNegocio::quitar($negocio, $persona->id, $request->user());
        } catch (ErrorEquipo $e) {
            abort_if($e->estado === 403, 403, $e->getMessage());

            return back()->with('error', $e->getMessage());
        }

        return redirect()->route('negocio.equipo')->with('ok', $persona->name.' ya no hace parte del negocio.');
    }

    // --------------------------------------------------------------- Tareas

    public function crearTarea(Request $request): RedirectResponse
    {
        $negocio = $this->negocio($request);
        abort_unless($this->puedeAsignar($request), 403, 'No tienes permiso para asignar tareas.');
        $datos = $this->datosTarea($request, $negocio, nueva: true);
        $tarea = $negocio->tareas()->create($datos + ['creada_por' => $request->user()->id]);
        $this->avisarAsignada($tarea, $request);

        return redirect()->route('negocio.equipo', ['pestana' => 'tareas'])
            ->with('ok', 'Se le asignó «'.$tarea->titulo.'» a '.$tarea->trabajador->name.'.');
    }

    public function guardarTarea(Request $request, int $tarea): RedirectResponse
    {
        $negocio = $this->negocio($request);
        abort_unless($this->puedeAsignar($request), 403, 'No tienes permiso para cambiar tareas.');
        $modelo = $negocio->tareas()->findOrFail($tarea);
        $antes = $modelo->user_id;
        $modelo->update($this->datosTarea($request, $negocio, nueva: false, actual: $modelo));
        if ($modelo->user_id !== $antes) {
            $this->avisarAsignada($modelo, $request);
        }

        return redirect()->route('negocio.equipo', ['pestana' => 'tareas'])->with('ok', 'Se guardó la tarea «'.$modelo->titulo.'».');
    }

    /** @return array{mesDias: Carbon, diasMes: \Illuminate\Support\Collection|null, diasDe: array|null, quienDias: int|null} */
    private function diasTrabajados(Request $request, Negocio $negocio, $sede, bool $activa): array
    {
        $mes = DiasTrabajados::mesDe($request->query('mes'));
        if (! $activa) {
            return ['mesDias' => $mes, 'diasMes' => null, 'diasDe' => null, 'quienDias' => null];
        }
        $lista = DiasTrabajados::mes($negocio, $mes, $sede);
        $quien = (int) $request->query('quien') ?: $lista->first()['id'] ?? null;
        $quien = $lista->contains('id', $quien) ? $quien : ($lista->first()['id'] ?? null);

        return [
            'mesDias' => $mes,
            'diasMes' => $lista,
            'diasDe' => $quien ? DiasTrabajados::delTrabajador($negocio, $quien, $mes) : null,
            'quienDias' => $quien,
        ];
    }

    /** Cuántos minutos después de la entrada se avisa quién no ha llegado (o apagar el aviso). */
    public function avisoLlegadas(Request $request): RedirectResponse|JsonResponse
    {
        $negocio = $this->negocio($request);
        abort_unless(Gestion::tieneModulo($negocio, 'personal') && $negocio->administra($request->user()), 403, 'Solo el dueño o el administrador del negocio cambia el aviso.');
        $minutos = $request->validate(['minutos' => ['required', Rule::in(['no', ...array_map('strval', Llegadas::ESPERAS_AVISO)])]])['minutos'];
        $negocio->forceFill(['aviso_llegadas_min' => $minutos === 'no' ? null : (int) $minutos])->save();
        $mensaje = $minutos === 'no'
            ? 'Listo: ya no te avisamos cuando alguien no llegue.'
            : 'Listo: te avisamos cuando alguien lleve '.self::textoEspera((int) $minutos).' sin llegar.';

        // Desde los chips (panel-trabajadores.js) se guarda sin recargar.
        if ($request->expectsJson()) {
            return response()->json(['message' => $mensaje, 'minutos' => $negocio->aviso_llegadas_min]);
        }

        return redirect()->route('negocio.equipo', ['pestana' => 'llegadas'])->with('ok', $mensaje);
    }

    /** «15 minutos» o «1 hora». */
    public static function textoEspera(int $minutos): string
    {
        return $minutos % 60 === 0 ? ($minutos === 60 ? '1 hora' : ($minutos / 60).' horas') : "{$minutos} minutos";
    }

    /** El mes en Excel: Resumen, Detalle (día por día hasta hoy) y Novedades. */
    public function exportarDias(Request $request): BinaryFileResponse
    {
        $negocio = $this->negocio($request);
        abort_unless(Gestion::puedeVerModulo($request->user(), $negocio, 'personal'), 403, 'No tienes permiso para ver los días trabajados.');
        $mes = DiasTrabajados::mesDe($request->query('mes'));
        $sede = $negocio->sedes()->where('activa', true)->find((int) $request->query('sede'));
        $nombre = 'dias-trabajados-'.Str::slug($negocio->nombre).($sede ? '-'.Str::slug($sede->nombre) : '').'-'.$mes->format('Y-m').'.xlsx';

        return ExcelSimple::descargar($nombre, DiasTrabajados::paraExcel($negocio, $mes, $sede));
    }

    /** Permiso, incapacidad o vacaciones de un trabajador. */
    public function crearNovedad(Request $request): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $datos = $request->validate([
            'user_id' => ['required', 'integer'],
            'tipo' => ['required', 'string'],
            'desde' => ['required', 'string'],
            'hasta' => ['nullable', 'string'],
            'nota' => ['nullable', 'string', 'max:200'],
        ], ['user_id.required' => 'Elige el trabajador.', 'tipo.required' => 'Elige qué es.', 'desde.required' => 'Elige el primer día.']);

        $novedad = DiasTrabajados::registrarNovedad($negocio, $request->user(), (int) $datos['user_id'], $datos['tipo'], $datos['desde'], ($datos['hasta'] ?? null) ?: $datos['desde'], $datos['nota'] ?? null);

        return redirect()->route('negocio.equipo', ['pestana' => 'dias', 'mes' => $novedad->desde->format('Y-m'), 'quien' => $novedad->user_id])
            ->with('ok', 'Quedó: '.mb_strtolower($novedad->resumen()).'. Esos días no cuentan como falta.');
    }

    public function quitarNovedad(Request $request, int $novedad): RedirectResponse
    {
        $negocio = $this->negocio($request);
        abort_unless(Gestion::tieneModulo($negocio, 'personal') && Gestion::puede($request->user(), $negocio, 'personal.corregir'), 403, 'No tienes permiso para quitar novedades.');
        $n = $negocio->novedadesPersonal()->findOrFail($novedad);
        $n->delete();

        return redirect()->route('negocio.equipo', ['pestana' => 'dias', 'mes' => $n->desde->format('Y-m'), 'quien' => $n->user_id])
            ->with('ok', 'Se quitó: '.mb_strtolower($n->resumen()).'.');
    }

    /** Agregar o corregir la llegada de un trabajador un día (con motivo; queda en el historial). */
    public function corregirLlegada(Request $request): RedirectResponse
    {
        $negocio = $this->negocio($request);
        abort_unless(Gestion::tieneModulo($negocio, 'personal') && Gestion::puede($request->user(), $negocio, 'personal.corregir'), 403, 'No tienes permiso para corregir llegadas.');
        $datos = $request->validate([
            'user_id' => ['required', 'integer'],
            'fecha' => ['required', 'string'],
            'entrada' => ['required', 'string'],
            'salida' => ['nullable', 'string'],
            'motivo' => ['required', 'string', 'max:200'],
        ], [
            'user_id.required' => 'Elige el trabajador.',
            'entrada.required' => 'Escribe la hora de llegada.',
            'motivo.required' => 'Escribe el motivo: queda en el historial.',
        ]);

        $llegada = Llegadas::corregir($negocio, $request->user(), (int) $datos['user_id'], $datos['fecha'], $datos['entrada'], $datos['salida'] ?? null, $datos['motivo']);
        $quien = $llegada->trabajador?->name ?? 'el trabajador';

        return redirect()->route('negocio.equipo', array_filter([
            'pestana' => 'llegadas',
            'dia' => $llegada->fecha->isToday() ? null : $llegada->fecha->toDateString(),
        ]))->with('ok', 'Quedó la llegada de '.$quien.'. El cambio queda en el historial.');
    }

    /** Pendiente, en curso o hecha. También la cambia el trabajador al que se le asignó. */
    public function estadoTarea(Request $request, int $tarea): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $modelo = $negocio->tareas()->findOrFail($tarea);
        abort_unless($this->puedeAsignar($request) || $modelo->user_id === $request->user()->id, 403, 'Solo quien asigna tareas o el trabajador de esta tarea la cambia.');
        $estado = $request->validate(['estado' => ['required', Rule::in(array_keys(TareaTrabajo::ESTADOS))]])['estado'];
        $modelo->update(['estado' => $estado, 'hecha_at' => $estado === 'hecha' ? ($modelo->hecha_at ?? now()) : null]);

        return back()->with('ok', '«'.$modelo->titulo.'» quedó '.mb_strtolower($modelo->estadoTexto()).'.');
    }

    public function eliminarTarea(Request $request, int $tarea): RedirectResponse
    {
        $negocio = $this->negocio($request);
        abort_unless($this->puedeAsignar($request), 403, 'No tienes permiso para eliminar tareas.');
        $modelo = $negocio->tareas()->findOrFail($tarea);
        $modelo->delete();

        return redirect()->route('negocio.equipo', ['pestana' => 'tareas'])->with('ok', 'Se eliminó la tarea «'.$modelo->titulo.'».');
    }

    // ------------------------------------------------------------- Apoyo

    /**
     * Lo que se pide al asociar o editar a un trabajador.
     *
     * @return array{pivote: array<string, mixed>, horario: ?array, modulos: string[]}
     */
    private function datosTrabajador(Request $request, Negocio $negocio): array
    {
        $datos = $request->validate([
            'cargo' => ['nullable', 'string', 'max:60'],
            'sede_id' => ['nullable', 'integer', Rule::exists('sedes', 'id')->where('negocio_id', $negocio->id)->where('activa', true)],
            'vitrina' => ['array'],
            'vitrina.*' => [Rule::in(Negocio::PERMISOS)],
            'modulos' => ['array'],
            'modulos.*' => [Rule::in(array_keys(Gestion::permisosAsignables($negocio)))],
            'dias' => ['array'],
            'dias.*' => ['integer', 'between:1,7'],
            'entrada' => ['array'],
            'salida' => ['array'],
        ], [
            'modulos.*.in' => 'Ese permiso de módulo no está disponible para el negocio.',
            'sede_id.exists' => 'Elige una sede activa del negocio.',
        ], ['cargo' => 'cargo', 'sede_id' => 'sede']);

        $vitrina = $datos['vitrina'] ?? [];

        return [
            'pivote' => [
                'cargo' => filled($datos['cargo'] ?? null) ? trim($datos['cargo']) : null,
                'sede_id' => $datos['sede_id'] ?? null,
                ...collect(Negocio::PERMISOS)->mapWithKeys(fn ($p) => [$p => in_array($p, $vitrina, true)])->all(),
            ],
            'horario' => Horario::desdeFormulario($request->only(['dias', 'entrada', 'salida'])),
            'modulos' => array_values(array_unique($datos['modulos'] ?? [])),
        ];
    }

    /** @return array<string, mixed> */
    private function datosTarea(Request $request, Negocio $negocio, bool $nueva, ?TareaTrabajo $actual = null): array
    {
        $tipo = $request->input('tipo') === 'pedido' ? 'pedido' : 'tarea';
        $datos = $request->validate([
            'user_id' => ['required', 'integer'],
            'pedido_id' => [Rule::requiredIf($tipo === 'pedido'), 'nullable', 'integer'],
            'titulo' => [Rule::requiredIf($tipo === 'tarea'), 'nullable', 'string', 'max:150'],
            'descripcion' => ['nullable', 'string', 'max:2000'],
            'fecha' => ['nullable', 'date_format:Y-m-d', ...($nueva ? ['after_or_equal:today'] : [])],
        ], [
            'pedido_id.required' => 'Elige el pedido que va a atender.',
            'titulo.required' => 'Escribe qué tiene que hacer.',
            'fecha.after_or_equal' => 'La fecha no puede ser de un día que ya pasó.',
        ], ['user_id' => 'trabajador', 'pedido_id' => 'pedido', 'titulo' => 'tarea', 'descripcion' => 'detalle', 'fecha' => 'fecha']);

        $persona = $this->trabajadores($negocio)->whereKey($datos['user_id'])->first();
        if (! $persona) {
            throw ValidationException::withMessages(['user_id' => 'Elige un trabajador del negocio (al dueño no se le asignan tareas).']);
        }
        $pedido = null;
        if ($tipo === 'pedido') {
            $pedido = $negocio->pedidos()->find($datos['pedido_id']);
            $sigue = $pedido && (in_array($pedido->estado, Pedido::EN_CURSO, true) || $pedido->id === $actual?->pedido_id);
            if (! $sigue) {
                throw ValidationException::withMessages(['pedido_id' => 'Ese pedido ya no está en curso.']);
            }
        }

        return [
            'user_id' => $persona->id,
            'sede_id' => $actual && $actual->user_id === $persona->id ? $actual->sede_id : $persona->pivot->sede_id,
            'pedido_id' => $pedido?->id,
            'titulo' => filled($datos['titulo'] ?? null) ? trim($datos['titulo']) : 'Atender el pedido '.($pedido->codigo ?? '#'.$pedido->id),
            'descripcion' => filled($datos['descripcion'] ?? null) ? trim($datos['descripcion']) : null,
            'fecha' => $datos['fecha'] ?? null,
            'urgente' => $request->boolean('urgente'),
        ];
    }

    /**
     * Las dos próximas semanas para «Para cuándo» (el calendario del
     * navegador cambia en cada uno y a veces no abre).
     *
     * @return array<string, string>
     */
    private function fechas(): array
    {
        $fechas = [];
        for ($i = 0; $i < 14; $i++) {
            $dia = today()->addDays($i)->locale('es');
            $texto = $dia->translatedFormat('l j \d\e F');
            $fechas[$dia->format('Y-m-d')] = match ($i) {
                0 => 'Hoy · '.$texto,
                1 => 'Mañana · '.$texto,
                default => mb_strtoupper(mb_substr($texto, 0, 1)).mb_substr($texto, 1),
            };
        }

        return $fechas;
    }

    /** Push al trabajador, salvo que se la asigne uno mismo. */
    private function avisarAsignada(TareaTrabajo $tarea, Request $request): void
    {
        if ($tarea->user_id !== $request->user()->id && $tarea->trabajador) {
            Push::enviar($tarea->trabajador, new TareaAsignada($tarea));
        }
    }

    /** Miembros activos que no son dueños. */
    private function trabajadores(Negocio $negocio): BelongsToMany
    {
        return $negocio->miembrosActivos()->wherePivot('rol', '!=', Negocio::ROL_PROPIETARIO);
    }

    private function puedeAsignar(Request $request): bool
    {
        return Gestion::puede($request->user(), $this->negocio($request), 'equipo.tareas');
    }

    private function negocio(Request $request): Negocio
    {
        return $request->attributes->get('negocio_web');
    }
}
