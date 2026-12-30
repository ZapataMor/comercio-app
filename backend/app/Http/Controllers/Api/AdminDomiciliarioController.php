<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\RegistroDomiciliario;
use App\Support\AprobacionDomiciliarios;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Validation\Rule;

/** El administrador revisa a quienes quieren ser domiciliarios (solo en el panel web). */
class AdminDomiciliarioController extends Controller
{
    public const ESTADOS = ['pendientes', 'aprobados', 'rechazados'];

    /** `?estado=` (por defecto, los que esperan revisión: el más antiguo primero). */
    public static function listar(Request $request): LengthAwarePaginator
    {
        $estado = $request->validate(['estado' => ['sometimes', Rule::in(self::ESTADOS)]])['estado'] ?? 'pendientes';

        return RegistroDomiciliario::with('user')->whereHas('user', fn ($q) => $q->whereNull('eliminado_at'))
            ->when($estado === 'pendientes', fn ($q) => $q->porRevisar())
            ->when($estado === 'aprobados', fn ($q) => $q->whereNotNull('aprobado_at'))
            ->when($estado === 'rechazados', fn ($q) => $q->whereNotNull('rechazado_at'))
            ->oldest('updated_at')->orderBy('id')->paginate(20)->withQueryString();
    }

    public function aprobar(Request $request, int $id): JsonResponse
    {
        $registro = AprobacionDomiciliarios::aprobar($id, $request->user());

        return response()->json(['message' => "{$registro->user->nombre_completo} ya es domiciliario. Le avisamos."]);
    }

    /** Pedir que corrija, o quitarle el permiso a uno ya aprobado. */
    public function rechazar(Request $request, int $id): JsonResponse
    {
        $motivo = $request->validate(['motivo' => ['required', 'string', 'min:5', 'max:200']], [
            'motivo.required' => 'Escribe qué debe corregir.',
            'motivo.min' => 'Explica un poco más qué debe corregir.',
        ])['motivo'];
        $registro = AprobacionDomiciliarios::rechazar($id, trim($motivo));

        return response()->json(['message' => "Le avisamos a {$registro->user->nombre_completo} qué debe corregir."]);
    }
}
