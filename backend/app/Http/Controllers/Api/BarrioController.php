<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Barrio;
use App\Rules\Direccion;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class BarrioController extends Controller
{
    /**
     * Lista pública de barrios aprobados (para el selector de la app).
     * Es pública porque el registro de cuenta la necesita antes de tener token.
     */
    public function index(): JsonResponse
    {
        $barrios = Barrio::aprobados()
            ->orderBy('nombre')
            ->get(['id', 'nombre']);

        return response()->json(['barrios' => $barrios]);
    }

    /**
     * Más o menos dónde queda un barrio: con eso el mapa para marcar la casa
     * abre en el barrio y no en toda la ciudad.
     */
    public function centro(Request $request): JsonResponse
    {
        $datos = $request->validate(['nombre' => ['required', 'string', 'max:120']]);

        return response()->json(['centro' => Barrio::centro($datos['nombre'])]);
    }

    /**
     * ADMIN: barrios sugeridos por clientes, pendientes de aprobación.
     */
    public function pendientes(): JsonResponse
    {
        $barrios = Barrio::where('aprobado', false)
            ->with('creador:id,name,apellidos')
            ->latest()
            ->get()
            ->map(fn ($b) => [
                'id' => $b->id,
                'nombre' => $b->nombre,
                'sugerido_por' => $b->creador?->nombre_completo,
                'fecha' => $b->created_at?->toDateString(),
            ]);

        return response()->json(['barrios' => $barrios]);
    }

    /**
     * ADMIN (panel web): agrega un barrio a la lista pública. Si alguien ya lo
     * había sugerido, esa sugerencia queda aprobada con el nombre que escribió
     * el administrador. El nombre cumple la misma regla y el mismo largo que
     * los formularios donde después se elige.
     */
    public function crear(Request $request): JsonResponse
    {
        $request->merge(['nombre' => Str::squish((string) $request->input('nombre'))]);
        $datos = $request->validate([
            'nombre' => ['required', 'string', 'max:100', 'regex:'.Direccion::BARRIO],
        ], [
            'nombre.required' => 'Escribe el nombre del barrio.',
            'nombre.max' => 'El nombre del barrio puede tener hasta 100 letras.',
            'nombre.regex' => 'El nombre del barrio solo puede llevar letras, números, espacios, puntos y guiones.',
        ]);

        $existente = Barrio::parecido($datos['nombre']);
        if ($existente?->aprobado) {
            throw ValidationException::withMessages(['nombre' => "El barrio «{$existente->nombre}» ya está en la lista."]);
        }

        $barrio = $existente ?? new Barrio;
        $barrio->fill(['nombre' => $datos['nombre'], 'aprobado' => true])->save();

        return response()->json([
            'message' => $existente
                ? "«{$barrio->nombre}» ya estaba sugerido: quedó aprobado y ya sale en la lista de barrios."
                : "«{$barrio->nombre}» ya sale en la lista de barrios.",
            'barrio' => ['id' => $barrio->id, 'nombre' => $barrio->nombre],
        ], 201);
    }

    /**
     * ADMIN: aprueba un barrio sugerido → pasa a la lista pública.
     */
    public function aprobar(int $id): JsonResponse
    {
        $barrio = Barrio::findOrFail($id);
        $barrio->update(['aprobado' => true]);

        return response()->json(['message' => 'Barrio aprobado.', 'barrio' => ['id' => $barrio->id, 'nombre' => $barrio->nombre]]);
    }

    /**
     * ADMIN: rechaza (elimina) un barrio sugerido. No afecta al usuario que
     * lo escribió: su dirección conserva el texto que él puso.
     */
    public function rechazar(int $id): JsonResponse
    {
        $barrio = Barrio::where('aprobado', false)->findOrFail($id);
        $barrio->delete();

        return response()->json(['message' => 'Barrio rechazado.']);
    }
}
