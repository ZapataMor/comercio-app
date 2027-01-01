<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Cita;
use App\Models\Negocio;
use App\Models\User;
use App\Notifications\CitaActualizada;
use App\Support\AgendaCitas;
use App\Support\HorarioNegocio;
use App\Support\Personalizacion;
use App\Support\Push;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class CitaController extends Controller
{
    private const MENSAJES = [
        'hora.regex' => AgendaCitas::MENSAJE_HORA,
        'a_nombre_de.regex' => 'Escribe el nombre de la persona solo con letras.',
    ];

    public function disponibilidad(Request $request, Negocio $negocio): JsonResponse
    {
        abort_if($negocio->aprobado_at === null || $negocio->archivado_at || $negocio->desactivado_at || $negocio->estaVetado(), 404);
        $d = $request->validate([
            'fecha' => ['required', 'date_format:Y-m-d', 'after_or_equal:today', 'before_or_equal:'.now()->addDays(90)->format('Y-m-d')],
            'servicio_id' => ['required', 'integer'], 'profesional_id' => ['nullable', 'integer'],
            'cita_id' => ['nullable', 'integer'],
            // «Cualquiera»: horas en que al menos un profesional está libre.
            'cualquiera' => ['nullable', 'boolean'],
        ]);
        $servicio = $negocio->servicios()->where('disponible', true)->where('permite_citas', true)->findOrFail($d['servicio_id']);
        $profesionales = $negocio->miembrosActivos()->orderBy('name')->get();
        $cualquiera = (bool) ($d['cualquiera'] ?? false);
        $profesional = isset($d['profesional_id']) ? $profesionales->firstWhere('id', $d['profesional_id']) : $profesionales->first();
        abort_unless($cualquiera ? $profesionales->isNotEmpty() : $profesional, 422, 'Selecciona un profesional activo del negocio.');
        $dia = Carbon::parse($d['fecha'])->startOfDay();
        // Al reprogramar, la cita propia no ocupa su horario ni cuenta para el límite diario.
        $excepto = isset($d['cita_id']) ? Cita::where('cliente_id', $request->user()->id)->where('negocio_id', $negocio->id)->findOrFail($d['cita_id'])->id : null;
        if ($cualquiera) {
            $horas = $profesionales->flatMap(fn ($p) => AgendaCitas::horasLibres($negocio, $servicio, $p->id, $dia, $excepto))
                ->unique()->sort()->values()->all();
        } else {
            $horas = AgendaCitas::horasLibres($negocio, $servicio, $profesional->id, $dia, $excepto);
        }

        return response()->json([
            'fecha' => $d['fecha'], 'profesional_id' => $cualquiera ? null : $profesional->id,
            'profesionales' => $profesionales->map(fn ($p) => ['id' => $p->id, 'nombre' => trim($p->name.' '.$p->apellidos)]),
            'horas' => $horas, 'duracion_minutos' => $servicio->duracion_minutos,
            // Las de ahora: quien agenda pudo abrir el servicio hace rato.
            'entrega_minutos' => $servicio->entrega_minutos,
            'precio' => $servicio->precio, 'personalizacion' => $servicio->personalizacion ?? [],
            'citas_del_dia' => AgendaCitas::citasDelDia($request->user()->id, $negocio->id, $dia, $excepto),
            'max_citas_dia' => AgendaCitas::MAX_CITAS_DIA,
            'mensaje' => ! $negocio->horario ? 'El negocio debe configurar su horario automático para recibir citas.' : null,
        ]);
    }

    public function store(Request $request, Negocio $negocio): JsonResponse
    {
        return $this->crear($request, $negocio, false);
    }

    public function presencial(Request $request, Negocio $negocio): JsonResponse
    {
        abort_unless($negocio->esMiembroActivo($request->user()), 403);
        // El trabajador agenda a su nombre; a otro, solo el dueño o el administrador.
        abort_unless($negocio->administra($request->user()) || (int) $request->input('profesional_id') === $request->user()->id, 403, 'Solo puedes agendar citas a tu nombre.');

        return $this->crear($request, $negocio, true);
    }

    private function crear(Request $request, Negocio $negocio, bool $presencial): JsonResponse
    {
        $d = $request->validate([
            // Sin profesional («Cualquiera»), se asigna uno libre a esa hora.
            'servicio_id' => ['required', 'integer'], 'profesional_id' => ['nullable', 'integer'],
            'fecha' => ['required', 'date_format:Y-m-d'], 'hora' => ['required', AgendaCitas::REGLA_HORA],
            'notas' => ['nullable', 'string', 'max:1000'],
            'cliente_nombre' => [$presencial ? 'required' : 'nullable', 'string', 'max:150'],
            'cliente_telefono' => ['nullable', 'string', new \App\Rules\Telefono],
            'a_nombre_de' => ['nullable', 'string', 'max:150', AgendaCitas::REGLA_NOMBRE],
            // Cómo quiere el servicio, si el negocio puso características.
            ...Personalizacion::reglasEleccion(),
        ], self::MENSAJES);
        $cita = AgendaCitas::crear($negocio, $request->user(), $d, $presencial);
        if (! $presencial) {
            AgendaCitas::avisar($cita, true);
        }

        return response()->json(['cita' => $presencial ? AgendaCitas::datos($cita) : AgendaCitas::datosCliente($cita)], 201);
    }

    public function index(Request $request): JsonResponse
    {
        AgendaCitas::vencer(clienteId: $request->user()->id);
        AgendaCitas::cancelarInasistencias(clienteId: $request->user()->id);

        return $this->lista(Cita::where('cliente_id', $request->user()->id), paraCliente: true);
    }

    public function negocio(Request $request, Negocio $negocio): JsonResponse
    {
        abort_unless($negocio->esMiembroActivo($request->user()), 403);
        $d = $request->validate(['fecha' => ['nullable', 'date_format:Y-m-d']]);
        AgendaCitas::vencer(negocioId: $negocio->id);
        AgendaCitas::cancelarInasistencias(negocioId: $negocio->id);

        return $this->lista(Cita::where('negocio_id', $negocio->id)
            // Cada trabajador ve sus citas; el dueño y el administrador, todas.
            ->when(! $negocio->administra($request->user()), fn ($q) => $q->where('profesional_id', $request->user()->id))
            ->when($d['fecha'] ?? null, fn ($q, $fecha) => $q->whereDate('inicio', $fecha)));
    }

    /** ¿Puede atender esta cita? La suya, o cualquiera si administra el negocio. */
    private function esSuya(Request $request, Negocio $negocio, Cita $cita): bool
    {
        return $cita->profesional_id === $request->user()->id || $negocio->administra($request->user());
    }

    private function lista($query, bool $paraCliente = false): JsonResponse
    {
        $pagina = $query->with(['negocio', 'profesional'])
            ->orderByRaw("CASE WHEN estado = 'pendiente' THEN 0 WHEN estado = 'confirmada' AND fin > ? THEN 1 ELSE 2 END", [now()])
            ->orderBy('inicio')->orderBy('id')->paginate(30);

        return response()->json(['citas' => $pagina->getCollection()->map(fn ($c) => $paraCliente ? AgendaCitas::datosCliente($c) : AgendaCitas::datos($c)), 'pagina' => $pagina->currentPage(), 'ultima_pagina' => $pagina->lastPage()]);
    }

    public function actualizar(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        abort_unless($negocio->esMiembroActivo($request->user()), 403);
        $d = $request->validate(['estado' => ['required', Rule::in(['confirmada', 'rechazada', 'cancelada', 'completada'])], 'motivo' => ['required_if:estado,rechazada,cancelada', 'nullable', 'string', 'max:500']]);
        AgendaCitas::vencer(negocioId: $negocio->id);
        AgendaCitas::cancelarInasistencias(negocioId: $negocio->id);
        $cita = DB::transaction(function () use ($negocio, $request, $id, $d) {
            $negocio = Negocio::lockForUpdate()->findOrFail($negocio->id);
            abort_unless($negocio->esMiembroActivo($request->user()), 403);
            $cita = Cita::where('negocio_id', $negocio->id)->findOrFail($id);
            abort_unless($this->esSuya($request, $negocio, $cita), 403, 'Solo puedes atender tus propias citas.');
            User::whereKey($cita->profesional_id)->lockForUpdate()->first();
            $cita = Cita::lockForUpdate()->findOrFail($id);
            $permitidos = ['pendiente' => ['confirmada', 'rechazada', 'cancelada'], 'confirmada' => ['cancelada', 'completada']];
            abort_unless(in_array($d['estado'], $permitidos[$cita->estado] ?? []), 409, 'La cita ya cambió de estado. Actualiza la agenda.');
            if ($d['estado'] === 'confirmada') {
                abort_unless($cita->confirmar_antes_de?->gt(now()) && $cita->inicio->gt(now()), 409, 'La solicitud ya venció.');
                abort_unless($cita->profesional && $negocio->esMiembroActivo($cita->profesional), 409, 'El profesional ya no pertenece al negocio. Rechaza esta solicitud.');
                abort_if($negocio->archivado_at || $negocio->estaVetado(), 409, 'Negocio no disponible.');
                abort_unless(AgendaCitas::disponible($negocio, $cita->inicio, $cita->fin), 409, 'El horario de atención cambió. Rechaza la solicitud para que el cliente elija otra hora.');
                abort_if(AgendaCitas::ocupadas($cita->profesional_id)->whereKeyNot($cita->id)->where('inicio', '<', $cita->fin)->where('fin', '>', $cita->inicio)->lockForUpdate()->first(['id']) !== null, 409, 'El profesional ya tiene otra cita en ese horario.');
            }
            if ($d['estado'] === 'completada') {
                abort_unless($cita->llegada_at, 422, 'Registra primero la llegada del cliente.');
                abort_unless($cita->fin->lte(now()), 422, 'Todavía no termina la cita.');
            }
            abort_if($cita->estado === 'confirmada' && ! $cita->llegada_at && $cita->inicio->lt(now()->subMinutes(AgendaCitas::MINUTOS_TOLERANCIA)), 409, 'La cita se canceló por inasistencia. Actualiza la agenda.');
            $cita->update(['estado' => $d['estado'], 'motivo' => $d['motivo'] ?? null] + ($d['estado'] === 'confirmada'
                // Los recordatorios cuyo momento ya pasó al confirmar no se envían.
                ? ['recordatorio_minutos' => AgendaCitas::recordatorioAlcanzado($cita->inicio)] : []));

            return $cita;
        });
        AgendaCitas::avisar($cita);

        return response()->json(['cita' => AgendaCitas::datos($cita)]);
    }

    public function cancelar(Request $request, int $id): JsonResponse
    {
        $cita = Cita::where('cliente_id', $request->user()->id)->findOrFail($id);
        AgendaCitas::vencer(clienteId: $request->user()->id);
        $cita = DB::transaction(function () use ($cita) {
            Negocio::whereKey($cita->negocio_id)->lockForUpdate()->first();
            $cita = Cita::lockForUpdate()->findOrFail($cita->id);
            abort_unless(in_array($cita->estado, ['pendiente', 'confirmada']) && $cita->inicio->gt(now()), 409, 'Esta cita ya no se puede cancelar.');
            $cita->update(['estado' => 'cancelada', 'motivo' => 'Cancelada por el cliente.']);

            return $cita;
        });
        AgendaCitas::avisar($cita, true);

        return response()->json(['cita' => AgendaCitas::datosCliente($cita)]);
    }

    public function reprogramar(Request $request, int $id): JsonResponse
    {
        $cita = Cita::where('cliente_id', $request->user()->id)->findOrFail($id);
        $d = $request->validate([
            'profesional_id' => ['nullable', 'integer'],
            'fecha' => ['required', 'date_format:Y-m-d'], 'hora' => ['required', AgendaCitas::REGLA_HORA],
        ], self::MENSAJES);
        AgendaCitas::vencer(clienteId: $request->user()->id);
        $cita = AgendaCitas::reprogramar($cita, $request->user(), $d);
        Push::enviar($cita->negocio->miembrosActivos()->get(), new CitaActualizada($cita, true, reprogramada: true));

        return response()->json(['cita' => AgendaCitas::datosCliente($cita)]);
    }

    public function llegada(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        abort_unless($negocio->esMiembroActivo($request->user()), 403);
        AgendaCitas::cancelarInasistencias(negocioId: $negocio->id);
        $cita = DB::transaction(function () use ($request, $negocio, $id) {
            $negocio = Negocio::lockForUpdate()->findOrFail($negocio->id);
            abort_unless($negocio->esMiembroActivo($request->user()), 403);
            $cita = Cita::where('negocio_id', $negocio->id)->lockForUpdate()->findOrFail($id);
            abort_unless($this->esSuya($request, $negocio, $cita), 403, 'Solo puedes atender tus propias citas.');
            abort_unless($cita->estado === 'confirmada', 409, 'Esta cita ya no permite registrar la llegada.');
            if (! $cita->llegada_at) {
                abort_unless(now()->gte($cita->inicio->copy()->startOfDay()) && $cita->inicio->gte(now()->subMinutes(AgendaCitas::MINUTOS_TOLERANCIA)), 422, 'Registra la llegada el día de la cita, dentro del tiempo de tolerancia.');
                $cita->update(['llegada_at' => now()]);
            }

            return $cita;
        });

        return response()->json(['cita' => AgendaCitas::datos($cita)]);
    }

    public function reasignar(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        abort_unless($negocio->administra($request->user()), 403);
        $datos = $request->validate(['profesional_id' => ['required', 'integer']]);
        AgendaCitas::vencer(negocioId: $negocio->id);
        $cita = DB::transaction(function () use ($request, $negocio, $id, $datos) {
            $negocio = Negocio::lockForUpdate()->findOrFail($negocio->id);
            abort_unless($negocio->administra($request->user()), 403);
            $cita = Cita::where('negocio_id', $negocio->id)->findOrFail($id);
            User::whereIn('id', [$cita->profesional_id, $datos['profesional_id']])->orderBy('id')->lockForUpdate()->get();
            $cita = Cita::lockForUpdate()->findOrFail($id);
            abort_unless(in_array($cita->estado, ['pendiente', 'confirmada']) && $cita->inicio->gt(now()), 409, 'Solo se reasignan citas futuras pendientes o confirmadas.');
            $profesional = User::findOrFail($datos['profesional_id']);
            abort_unless($negocio->esMiembroActivo($profesional) && ! $profesional->suspendido_at, 422, 'Elige a un trabajador activo del negocio.');
            abort_if($cita->profesional_id === $profesional->id, 422, 'Selecciona otro trabajador.');
            abort_if(AgendaCitas::ocupadas($profesional->id)->whereKeyNot($id)->where('inicio', '<', $cita->fin)->where('fin', '>', $cita->inicio)->lockForUpdate()->first(['id']), 409, 'Ese trabajador ya tiene una cita en ese horario.');
            $cita->update(['profesional_id' => $profesional->id]);

            return $cita->load('profesional');
        });
        Push::enviar(User::whereKey($cita->cliente_id)->get(), new CitaActualizada($cita, false, true));

        return response()->json(['cita' => AgendaCitas::datos($cita)]);
    }
}
