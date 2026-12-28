<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Middleware\InformacionLimitada;
use App\Models\Actividad;
use App\Models\User;
use App\Rules\Telefono;
use App\Support\Busqueda;
use App\Support\FotoOptimizada;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

/**
 * Actividades: planes para reunirse (trote, bicicleta, baile, carreras…).
 *
 * Cualquier persona publica las suyas y el cliente las ve en Explorar → Más →
 * «Actividades», ordenadas por la próxima vez que se hacen. Quien quiera ir
 * toca «Me uno» (con cuenta); quien organiza ve quiénes van. No se cobra nada
 * por Vitrina: si tiene costo, se le paga directo a quien organiza.
 */
class ActividadController extends Controller
{
    private const POR_PAGINA = 20;

    /** Peso máximo de la foto (el servidor admite 12 MB por archivo). */
    private const MAX_KB_FOTO = 10240;

    /** Listado del cliente: primero lo que viene más pronto. */
    public function index(Request $request): JsonResponse
    {
        $filtros = $request->validate([
            'tipo' => ['sometimes', Rule::in(Actividad::TIPOS)],
            'buscar' => ['sometimes', 'nullable', 'string', 'max:100'],
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);

        $query = Actividad::query()->publicadas()->withCount('participantes')
            ->when($filtros['tipo'] ?? null, fn ($q, $tipo) => $q->where('tipo', $tipo));
        if (filled($filtros['buscar'] ?? null)) {
            $terminos = Busqueda::terminos($filtros['buscar']);
            // Sin cuenta se busca solo por el título: lo demás trae la ubicación.
            InformacionLimitada::aplica($request)
                ? Busqueda::nombreContieneTodos($query, 'actividades.busqueda', $terminos)
                : Busqueda::contieneTodos($query, 'actividades.busqueda', $terminos);
        }

        // Pocas por ciudad: se ordenan aquí por la próxima fecha (en las
        // semanales depende del día de hoy, no de una columna).
        $todas = $query->get()->sortBy(fn (Actividad $a) => $a->proxima()?->timestamp ?? PHP_INT_MAX)->values();
        $pagina = (int) ($filtros['page'] ?? 1);
        $ultima = max(1, (int) ceil($todas->count() / self::POR_PAGINA));
        $mias = $this->unidas($request->user('sanctum'), $todas->pluck('id')->all());

        return response()->json([
            'actividades' => $todas->forPage($pagina, self::POR_PAGINA)
                ->map(fn (Actividad $a) => $this->resumen($a, in_array($a->id, $mias, true)))->values(),
            'meta' => ['pagina' => $pagina, 'ultima_pagina' => $ultima, 'total' => $todas->count()],
        ]);
    }

    /** Detalle: lo ve cualquiera si está publicada; si no, solo quien la organiza. */
    public function show(Request $request, int $id): JsonResponse
    {
        $actividad = Actividad::withCount('participantes')->findOrFail($id);
        $yo = $request->user('sanctum');
        $mia = $actividad->user_id === $yo?->id;
        abort_unless($mia || Actividad::query()->publicadas()->whereKey($id)->exists(), 404, 'Esta actividad ya no está publicada.');

        return response()->json(['actividad' => $this->detalle($actividad, $mia, $this->unidas($yo, [$id]) !== [])]);
    }

    public function mias(Request $request): JsonResponse
    {
        $actividades = $request->user()->actividades()->withCount('participantes')->latest('id')->get()
            ->map(fn (Actividad $a) => $this->detalle($a, true, false));

        return response()->json(['actividades' => $actividades]);
    }

    public function store(Request $request): JsonResponse
    {
        $actividad = $this->guardar($request, $request->user()->actividades()->make());

        return response()->json(['actividad' => $this->detalle($actividad->loadCount('participantes'), true, false)], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $actividad = $this->guardar($request, $this->propia($request, $id));

        return response()->json(['actividad' => $this->detalle($actividad->loadCount('participantes'), true, false)]);
    }

    /** Pausar (o cancelar) y volver a publicar. */
    public function estado(Request $request, int $id): JsonResponse
    {
        $actividad = $this->propia($request, $id);
        $actividad->update($request->validate(['activa' => ['required', 'boolean']]));

        return response()->json(['actividad' => $this->detalle($actividad->loadCount('participantes'), true, false)]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $actividad = $this->propia($request, $id);
        $foto = $actividad->foto;
        $actividad->delete();
        $this->borrarFoto($foto);

        return response()->json(['message' => 'Actividad eliminada.']);
    }

    /** «Me uno». Si hay cupo y no ha pasado; unirse dos veces no suma dos. */
    public function unirme(Request $request, int $id): JsonResponse
    {
        $yo = $request->user();
        $actividad = DB::transaction(function () use ($id, $yo) {
            // Bloqueada mientras se cuenta: dos personas no se llevan el último cupo.
            $actividad = Actividad::query()->publicadas()->lockForUpdate()->find($id);
            abort_unless($actividad, 404, 'Esta actividad ya no está publicada.');
            abort_if($actividad->user_id === $yo->id, 422, 'Es tu actividad: ya cuentas como organizador.');
            if (! $actividad->participantes()->whereKey($yo->id)->exists()) {
                abort_if($actividad->cupo !== null && $actividad->participantes()->count() >= $actividad->cupo, 422, 'Ya no hay cupos en esta actividad.');
                $actividad->participantes()->attach($yo->id);
            }

            return $actividad->loadCount('participantes');
        });

        return response()->json(['actividad' => $this->detalle($actividad, false, true)]);
    }

    /** «Ya no voy». */
    public function salir(Request $request, int $id): JsonResponse
    {
        $actividad = Actividad::findOrFail($id);
        $actividad->participantes()->detach($request->user()->id);
        $mia = $actividad->user_id === $request->user()->id;

        return response()->json(['actividad' => $this->detalle($actividad->loadCount('participantes'), $mia, false)]);
    }

    /** Una actividad del usuario; la de otro responde 404 (no se revela que existe). */
    private function propia(Request $request, int $id): Actividad
    {
        return $request->user()->actividades()->findOrFail($id);
    }

    /** De estas actividades, a cuáles se unió esta persona. */
    private function unidas(?User $yo, array $ids): array
    {
        if (! $yo || $ids === []) {
            return [];
        }

        return DB::table('actividad_participantes')->where('user_id', $yo->id)->whereIn('actividad_id', $ids)
            ->pluck('actividad_id')->map(fn ($v) => (int) $v)->all();
    }

    private function guardar(Request $request, Actividad $actividad): Actividad
    {
        $datos = $this->validar($request, $actividad);
        $anterior = $actividad->foto;
        $quitar = (bool) ($datos['quitar_foto'] ?? false);
        unset($datos['foto'], $datos['quitar_foto']);

        // Una sola vez o cada semana: lo otro se borra.
        if (($datos['repite'] ?? false)) {
            $datos['fecha'] = null;
            $datos['dias'] = array_values(array_unique(array_map('intval', $datos['dias'])));
            sort($datos['dias']);
        } else {
            $datos['dias'] = null;
        }
        unset($datos['repite']);
        // Sin ubicación completa no hay pin.
        if (! isset($datos['lat'], $datos['lng'])) {
            $datos['lat'] = $datos['lng'] = null;
        }

        $actividad->fill($datos);
        if ($request->hasFile('foto')) {
            $actividad->foto = FotoOptimizada::guardar($request->file('foto'), 'actividades');
        } elseif ($quitar) {
            $actividad->foto = null;
        }
        $actividad->save();
        if ($anterior && $anterior !== $actividad->foto) {
            $this->borrarFoto($anterior);
        }

        return $actividad;
    }

    private function validar(Request $request, Actividad $actividad): array
    {
        // Multipart: los días llegan como JSON.
        if (is_string($request->input('dias'))) {
            $request->merge(['dias' => json_decode($request->input('dias'), true)]);
        }
        foreach (['titulo', 'descripcion', 'lugar', 'barrio', 'contacto_nombre'] as $campo) {
            if (is_string($request->input($campo))) {
                $request->merge([$campo => trim($request->input($campo))]);
            }
        }
        $repite = $request->boolean('repite');
        // Al editar se puede dejar la fecha que ya tenía aunque haya pasado (para pausarla o borrarla).
        $fechaMinima = $actividad->exists && $request->input('fecha') === $actividad->fecha?->toDateString()
            ? null : 'after_or_equal:today';

        return $request->validate([
            'tipo' => ['required', Rule::in(Actividad::TIPOS)],
            'titulo' => ['required', 'string', 'max:120'],
            'descripcion' => ['required', 'string', 'max:3000'],
            'repite' => ['sometimes', 'boolean'],
            'fecha' => array_filter([$repite ? 'nullable' : 'required', 'date_format:Y-m-d', $repite ? null : $fechaMinima, 'before:+1 year']),
            'dias' => [$repite ? 'required' : 'nullable', 'array', 'min:1', 'max:7'],
            'dias.*' => ['integer', 'between:1,7'],
            'hora' => ['required', 'date_format:H:i'],
            'lugar' => ['required', 'string', 'max:191'],
            'barrio' => ['nullable', 'string', 'max:100', 'regex:/\A[\p{L}\p{N}][\p{L}\p{N}. -]*\z/u'],
            'lat' => ['nullable', 'numeric', 'between:-90,90', 'required_with:lng'],
            'lng' => ['nullable', 'numeric', 'between:-180,180', 'required_with:lat'],
            'precio' => ['nullable', 'integer', 'min:1', 'max:10000000'],
            'cupo' => ['nullable', 'integer', 'min:1', 'max:10000'],
            'contacto_nombre' => ['required', 'string', 'max:100'],
            'contacto_telefono' => ['required', 'string', new Telefono],
            'activa' => ['sometimes', 'boolean'],
            'foto' => ['sometimes', 'nullable', 'image', 'max:'.self::MAX_KB_FOTO],
            'quitar_foto' => ['sometimes', 'boolean'],
        ], [
            'fecha.required' => 'Elige el día de la actividad.',
            'fecha.after_or_equal' => 'La fecha ya pasó: elige hoy o un día que venga.',
            'fecha.before' => 'Elige una fecha dentro del próximo año.',
            'dias.required' => 'Elige qué días de la semana se hace.',
            'hora.required' => 'Elige la hora.',
            'lugar.required' => 'Escribe dónde se encuentran.',
            'foto.max' => 'La foto puede pesar hasta 10 MB.',
        ]);
    }

    private function borrarFoto(?string $foto): void
    {
        if (is_string($foto) && str_starts_with($foto, '/storage/actividades/')) {
            Storage::disk('public')->delete(substr($foto, strlen('/storage/')));
        }
    }

    /** Lo que necesita la tarjeta del listado. */
    public static function resumen(Actividad $a, bool $meUni): array
    {
        return [
            'id' => $a->id,
            'tipo' => $a->tipo,
            'titulo' => $a->titulo,
            'fecha' => $a->fecha?->toDateString(),
            'dias' => $a->dias,
            'hora' => substr((string) $a->hora, 0, 5),
            'proxima' => $a->proxima()?->toIso8601String(),
            'lugar' => $a->lugar,
            'barrio' => $a->barrio,
            'lat' => $a->lat,
            'lng' => $a->lng,
            'precio' => $a->precio,
            'cupo' => $a->cupo,
            'participantes' => (int) ($a->participantes_count ?? $a->participantes()->count()),
            'foto' => $a->foto,
            'me_uni' => $meUni,
        ];
    }

    private function detalle(Actividad $a, bool $mia, bool $meUni): array
    {
        return $this->resumen($a, $meUni) + [
            'descripcion' => $a->descripcion,
            'contacto_nombre' => $a->contacto_nombre,
            'contacto_telefono' => $a->contacto_telefono,
            'activa' => $a->activa,
            'ya_paso' => $a->yaPaso(),
            'es_mia' => $mia,
            // Solo quien organiza ve quiénes van, y solo el nombre: su celular
            // no se comparte (quien quiera hablar le escribe al organizador).
            'lista_participantes' => $mia
                ? $a->participantes()->orderBy('actividad_participantes.created_at')->get()
                    ->map(fn (User $u) => ['id' => $u->id, 'nombre' => trim($u->name.' '.($u->apellidos ?? ''))])->values()
                : null,
            'publicada_at' => $a->created_at?->toIso8601String(),
        ];
    }
}
