<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Middleware\InformacionLimitada;
use App\Models\Empleo;
use App\Models\EmpleoPostulacion;
use App\Models\Negocio;
use App\Models\User;
use App\Notifications\AvisoEmpleo;
use App\Rules\Telefono;
use App\Support\Busqueda;
use App\Support\Push;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Empleos: vacantes de trabajo en la ciudad.
 *
 * Cualquier persona publica las suyas (o las de un negocio que administra) y
 * quien busca trabajo las ve en Explorar → «Empleos», primero las más
 * recientes. «Me postulo» (con cuenta) deja su celular, un mensaje y, si
 * quiere, su hoja de vida; quien publica ve a los postulados, abre su hoja de
 * vida y les escribe por WhatsApp. Vitrina no cobra
 * nada ni maneja pagos: el salario se acuerda directo entre las partes.
 */
class EmpleoController extends Controller
{
    private const POR_PAGINA = 20;

    /** Listado de quien busca trabajo: lo más reciente primero. */
    public function index(Request $request): JsonResponse
    {
        $filtros = $request->validate([
            'area' => ['sometimes', Rule::in(Empleo::AREAS)],
            'jornada' => ['sometimes', Rule::in(Empleo::JORNADAS)],
            'buscar' => ['sometimes', 'nullable', 'string', 'max:100'],
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);

        $query = Empleo::query()->publicadas()->with('negocio:id,imagen')
            ->when($filtros['area'] ?? null, fn ($q, $area) => $q->where('area', $area))
            ->when($filtros['jornada'] ?? null, fn ($q, $jornada) => $q->where('jornada', $jornada))
            ->orderByDesc('publicada_at')->orderByDesc('id');
        if (filled($filtros['buscar'] ?? null)) {
            $terminos = Busqueda::terminos($filtros['buscar']);
            // Sin cuenta se busca solo por el título: lo demás trae la ubicación.
            InformacionLimitada::aplica($request)
                ? Busqueda::nombreContieneTodos($query, 'empleos.busqueda', $terminos)
                : Busqueda::contieneTodos($query, 'empleos.busqueda', $terminos);
        }

        $pagina = $query->paginate(self::POR_PAGINA);
        $mias = $this->postuladas($request->user('sanctum'), $pagina->getCollection()->pluck('id')->all());

        return response()->json([
            'empleos' => $pagina->getCollection()
                ->map(fn (Empleo $e) => $this->resumen($e, in_array($e->id, $mias, true)))->values(),
            'meta' => ['pagina' => $pagina->currentPage(), 'ultima_pagina' => $pagina->lastPage(), 'total' => $pagina->total()],
        ]);
    }

    /** Detalle: lo ve cualquiera si está publicada; si no, quien la publicó y quien se postuló. */
    public function show(Request $request, int $id): JsonResponse
    {
        $empleo = Empleo::with('negocio:id,imagen')->findOrFail($id);
        $yo = $request->user('sanctum');
        $mia = $empleo->user_id === $yo?->id;
        $postulacion = $yo ? $empleo->postulaciones()->where('user_id', $yo->id)->first() : null;
        abort_unless(
            $mia || $postulacion || Empleo::query()->publicadas()->whereKey($id)->exists(),
            404,
            'Esta vacante ya no está publicada.',
        );

        return response()->json(['empleo' => $this->detalle($empleo, $mia, $postulacion)]);
    }

    /** «Mis vacantes»: las que publiqué, con cuántos se han postulado. */
    public function mias(Request $request): JsonResponse
    {
        $empleos = $request->user()->empleos()->with('negocio:id,imagen')->withCount('postulaciones')->latest('id')->get()
            ->map(fn (Empleo $e) => $this->detalle($e, true, null, conLista: false));

        return response()->json(['empleos' => $empleos]);
    }

    /** «Mis postulaciones»: las vacantes a las que me postulé, la última primero. */
    public function postulaciones(Request $request): JsonResponse
    {
        $postulaciones = EmpleoPostulacion::where('user_id', $request->user()->id)
            ->with('empleo.negocio:id,imagen')->latest('id')->get()
            ->filter(fn (EmpleoPostulacion $p) => $p->empleo)
            ->map(fn (EmpleoPostulacion $p) => $this->detalle($p->empleo, false, $p))->values();

        return response()->json(['empleos' => $postulaciones]);
    }

    public function store(Request $request): JsonResponse
    {
        $empleo = $this->guardar($request, $request->user()->empleos()->make());

        return response()->json(['empleo' => $this->detalle($empleo, true, null)], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $empleo = $this->guardar($request, $this->propia($request, $id));

        return response()->json(['empleo' => $this->detalle($empleo, true, null)]);
    }

    /** Pausar (o ya se llenó) y volver a publicar; si estaba vencida, vuelve a contar sus 30 días. */
    public function estado(Request $request, int $id): JsonResponse
    {
        $empleo = $this->propia($request, $id);
        $activa = $request->validate(['activa' => ['required', 'boolean']])['activa'];
        $empleo->activa = $activa;
        if ($activa && $empleo->vencida()) {
            $empleo->renovar();
        }
        $empleo->save();

        return response()->json(['empleo' => $this->detalle($empleo, true, null)]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $empleo = $this->propia($request, $id);
        $hojas = $empleo->postulaciones()->whereNotNull('hoja_vida')->pluck('hoja_vida')->all();
        $empleo->delete();
        Storage::disk('local')->delete($hojas);

        return response()->json(['message' => 'Vacante eliminada.']);
    }

    /**
     * «Me postulo». Postularse otra vez solo cambia el celular, el mensaje o la
     * hoja de vida (una nueva reemplaza la anterior; `quitar_hoja_vida` la borra).
     */
    public function postular(Request $request, int $id): JsonResponse
    {
        $yo = $request->user();
        if (is_string($request->input('mensaje'))) {
            $request->merge(['mensaje' => trim($request->input('mensaje')) ?: null]);
        }
        $datos = $request->validate([
            'telefono' => ['required', 'string', new Telefono],
            'mensaje' => ['nullable', 'string', 'max:500'],
            'hoja_vida' => ['nullable', 'file', 'mimes:pdf,doc,docx,jpg,jpeg,png', 'max:5120'],
            'quitar_hoja_vida' => ['nullable', 'boolean'],
        ], [
            'telefono.required' => 'Escribe el celular donde te pueden escribir.',
            'hoja_vida.file' => 'No se pudo leer el archivo de la hoja de vida. Elígelo de nuevo.',
            'hoja_vida.uploaded' => 'No se pudo subir la hoja de vida. Intenta con un archivo de menos de 5 MB.',
            'hoja_vida.mimes' => 'La hoja de vida debe ser PDF, Word (.doc o .docx) o una foto (JPG o PNG).',
            'hoja_vida.max' => 'La hoja de vida pesa más de 5 MB. Elige un archivo más liviano.',
        ]);
        $archivo = $request->file('hoja_vida');
        $quitar = (bool) ($datos['quitar_hoja_vida'] ?? false);
        unset($datos['hoja_vida'], $datos['quitar_hoja_vida']);

        $empleo = Empleo::query()->publicadas()->find($id);
        abort_unless($empleo, 404, 'Esta vacante ya no está publicada.');
        abort_if($empleo->user_id === $yo->id, 422, 'Es tu vacante: no puedes postularte.');

        $postulacion = $empleo->postulaciones()->where('user_id', $yo->id)->first()
            ?? $empleo->postulaciones()->make()->forceFill(['user_id' => $yo->id]);
        $nueva = ! $postulacion->exists;
        $anterior = $postulacion->hoja_vida;
        $postulacion->fill($datos);
        if ($archivo) {
            $postulacion->forceFill([
                'hoja_vida' => $archivo->store(EmpleoPostulacion::CARPETA_HOJAS, 'local'),
                'hoja_vida_nombre' => $this->nombreArchivo($archivo->getClientOriginalName(), $archivo->extension()),
            ]);
        } elseif ($quitar) {
            $postulacion->forceFill(['hoja_vida' => null, 'hoja_vida_nombre' => null]);
        }
        $postulacion->save();
        if ($anterior !== null && $anterior !== $postulacion->hoja_vida) {
            Storage::disk('local')->delete($anterior);
        }
        if ($nueva) {
            // Un aviso por persona: actualizar el mensaje no vuelve a sonar.
            DB::afterCommit(fn () => Push::enviar($empleo->user, new AvisoEmpleo($empleo, $yo->name)));
        }

        return response()->json(['empleo' => $this->detalle($empleo->load('negocio:id,imagen'), false, $postulacion)]);
    }

    /** «Retirar postulación». */
    public function retirar(Request $request, int $id): JsonResponse
    {
        $empleo = Empleo::with('negocio:id,imagen')->findOrFail($id);
        $mias = $empleo->postulaciones()->where('user_id', $request->user()->id);
        $hojas = (clone $mias)->whereNotNull('hoja_vida')->pluck('hoja_vida')->all();
        $mias->delete();
        Storage::disk('local')->delete($hojas);
        $mia = $empleo->user_id === $request->user()->id;
        // Si ya no está publicada, la postulación igual se borra; no hay detalle que mostrar.
        $visible = $mia || Empleo::query()->publicadas()->whereKey($id)->exists();

        return response()->json(['empleo' => $visible ? $this->detalle($empleo, $mia, null) : null]);
    }

    /**
     * Abrir la hoja de vida de un postulado. Va con enlace firmado y que vence
     * (ver EmpleoPostulacion::hojaVida), que solo reciben quien publicó la
     * vacante y quien se postuló.
     */
    public function hojaVida(EmpleoPostulacion $postulacion): StreamedResponse
    {
        $ruta = $postulacion->hoja_vida;
        abort_unless($ruta && Storage::disk('local')->exists($ruta), 404);

        return Storage::disk('local')->download($ruta, $postulacion->hoja_vida_nombre ?: basename($ruta), [
            'Cache-Control' => 'private, max-age=86400',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /** Nombre del archivo para mostrar y descargar: sin rutas ni caracteres raros, con su extensión. */
    private function nombreArchivo(string $original, ?string $extension): string
    {
        // El teléfono manda el nombre con los espacios y tildes codificados («Hoja%20de%20vida.pdf»).
        $base = pathinfo(rawurldecode($original), PATHINFO_FILENAME);
        $base = trim(preg_replace('/[^\pL\pN ._()-]+/u', '', $base) ?? '', ' .');
        $base = mb_substr($base !== '' ? $base : 'hoja-de-vida', 0, 120);

        return $base.'.'.($extension ?: pathinfo($original, PATHINFO_EXTENSION) ?: 'pdf');
    }

    /** Una vacante del usuario; la de otro responde 404 (no se revela que existe). */
    private function propia(Request $request, int $id): Empleo
    {
        return $request->user()->empleos()->with('negocio:id,imagen')->findOrFail($id);
    }

    /** De estas vacantes, a cuáles se postuló esta persona. */
    private function postuladas(?User $yo, array $ids): array
    {
        if (! $yo || $ids === []) {
            return [];
        }

        return EmpleoPostulacion::where('user_id', $yo->id)->whereIn('empleo_id', $ids)
            ->pluck('empleo_id')->map(fn ($v) => (int) $v)->all();
    }

    private function guardar(Request $request, Empleo $empleo): Empleo
    {
        $datos = $this->validar($request);
        $negocio = null;
        if (filled($datos['negocio_id'] ?? null)) {
            $negocio = Negocio::whereNull('archivado_at')->find($datos['negocio_id']);
            abort_unless($negocio && $negocio->administra($request->user()), 422, 'Solo puedes publicar a nombre de un negocio que administras.');
        }
        unset($datos['negocio_id']);
        // Sin salario no hay periodo: «A convenir».
        if (empty($datos['salario'])) {
            $datos['salario'] = $datos['periodo_pago'] = null;
        }
        if (blank($datos['empresa'] ?? null)) {
            $datos['empresa'] = $negocio?->nombre;
        }

        $empleo->fill($datos);
        $empleo->negocio()->associate($negocio);
        $empleo->save();

        return $empleo->load('negocio:id,imagen')->loadCount('postulaciones');
    }

    private function validar(Request $request): array
    {
        foreach (['titulo', 'descripcion', 'requisitos', 'empresa', 'lugar', 'barrio', 'contacto_nombre'] as $campo) {
            if (is_string($request->input($campo))) {
                $request->merge([$campo => trim($request->input($campo)) ?: null]);
            }
        }

        return $request->validate([
            'area' => ['required', Rule::in(Empleo::AREAS)],
            'titulo' => ['required', 'string', 'max:120'],
            'descripcion' => ['required', 'string', 'max:3000'],
            'requisitos' => ['nullable', 'string', 'max:2000'],
            'jornada' => ['required', Rule::in(Empleo::JORNADAS)],
            'salario' => ['nullable', 'integer', 'min:1000', 'max:100000000'],
            'periodo_pago' => ['nullable', 'required_with:salario', Rule::in(Empleo::PERIODOS)],
            'negocio_id' => ['nullable', 'integer'],
            'empresa' => ['required_without:negocio_id', 'nullable', 'string', 'max:100'],
            'lugar' => ['nullable', 'string', 'max:191'],
            'barrio' => ['nullable', 'string', 'max:100', 'regex:/\A[\p{L}\p{N}][\p{L}\p{N}. -]*\z/u'],
            'vacantes' => ['required', 'integer', 'min:1', 'max:100'],
            'contacto_nombre' => ['required', 'string', 'max:100'],
            'contacto_telefono' => ['required', 'string', new Telefono],
            'activa' => ['sometimes', 'boolean'],
        ], [
            'titulo.required' => 'Escribe el cargo, por ejemplo «Vendedor de mostrador».',
            'descripcion.required' => 'Cuenta qué hará la persona.',
            'jornada.required' => 'Elige la jornada.',
            'salario.min' => 'El pago debe ser de al menos $1.000.',
            'periodo_pago.required_with' => 'Elige si el pago es al mes, al día…',
            'empresa.required_without' => 'Escribe quién contrata.',
            'vacantes.required' => 'Escribe cuántas personas necesitas.',
        ]);
    }

    /** Lo que necesita la tarjeta del listado. */
    public static function resumen(Empleo $e, bool $mePostule): array
    {
        return [
            'id' => $e->id,
            'area' => $e->area,
            'titulo' => $e->titulo,
            'empresa' => $e->empresa,
            'negocio_id' => $e->negocio_id,
            // La base guarda la ruta dentro del disco público (como en el catálogo).
            'logo' => $e->negocio?->imagen ? '/storage/'.$e->negocio->imagen : null,
            'jornada' => $e->jornada,
            'salario' => $e->salario,
            'periodo_pago' => $e->periodo_pago,
            'barrio' => $e->barrio,
            'vacantes' => $e->vacantes,
            'publicada_at' => $e->publicada_at?->toIso8601String(),
            'me_postule' => $mePostule,
        ];
    }

    private function detalle(Empleo $e, bool $mia, ?EmpleoPostulacion $postulacion, bool $conLista = true): array
    {
        return $this->resumen($e, $postulacion !== null) + [
            'descripcion' => $e->descripcion,
            'requisitos' => $e->requisitos,
            'lugar' => $e->lugar,
            'contacto_nombre' => $e->contacto_nombre,
            'contacto_telefono' => $e->contacto_telefono,
            'activa' => $e->activa,
            'vencida' => $e->vencida(),
            'vence_el' => $e->venceEl()?->toIso8601String(),
            'es_mia' => $mia,
            'postulaciones' => $mia ? (int) ($e->postulaciones_count ?? $e->postulaciones()->count()) : null,
            // Solo quien publica ve a los postulados: el celular que cada uno
            // dejó al tocar «Me postulo» (para escribirle) y su mensaje.
            'lista_postulaciones' => $mia && $conLista
                ? $e->postulaciones()->with('user:id,name,apellidos')->oldest('id')->get()
                    ->map(fn (EmpleoPostulacion $p) => [
                        'id' => $p->id,
                        'nombre' => trim(($p->user?->name ?? 'Usuario').' '.($p->user?->apellidos ?? '')),
                        'telefono' => $p->telefono,
                        'mensaje' => $p->mensaje,
                        'hoja_vida' => $p->hojaVida(),
                        'fecha' => $p->created_at?->toIso8601String(),
                    ])->values()
                : null,
            'mi_postulacion' => $postulacion ? [
                'telefono' => $postulacion->telefono,
                'mensaje' => $postulacion->mensaje,
                'hoja_vida' => $postulacion->hojaVida(),
                'fecha' => $postulacion->created_at?->toIso8601String(),
            ] : null,
        ];
    }
}
