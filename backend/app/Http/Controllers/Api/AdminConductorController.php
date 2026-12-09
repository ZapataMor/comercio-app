<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Conductor;
use App\Support\AprobacionConductores;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Validation\Rule;

/** El administrador revisa a los conductores de Transporte (app y panel web). */
class AdminConductorController extends Controller
{
    public const ESTADOS = ['pendientes', 'documentos', 'aprobados', 'rechazados', 'incompletos'];

    /** `?estado=` (por defecto, los que esperan revisión: el más antiguo primero). */
    public function index(Request $request): JsonResponse
    {
        $pagina = self::listar($request);

        return response()->json([
            'conductores' => $pagina->getCollection()->map(fn (Conductor $c) => [
                'id' => $c->id,
                'nombre' => $c->user->nombre_completo,
                'telefono' => $c->user->telefono,
                'vehiculo' => $c->vehiculo,
                'marca' => $c->marca,
                'color' => $c->color,
                'placa' => $c->placa,
                'foto_persona' => $c->urlFoto('persona'),
                'foto_vehiculo' => $c->urlFoto('vehiculo'),
                'en_linea' => $c->en_linea,
                'revision' => $c->estadoRevision(),
                'motivo' => $c->rechazo_motivo,
                'documentos' => ConductorController::documentos($c),
                'tecnomecanica_nueva' => $c->tecnomecanica_nueva,
                'documentos_por_revisar' => $c->documentos_revisar_at !== null,
            ])->values(),
            'pagina' => $pagina->currentPage(),
            'ultima_pagina' => $pagina->lastPage(),
            'por_aprobar' => Conductor::porRevisar()->count(),
            'documentos_por_revisar' => Conductor::documentosPorRevisar()->count(),
        ]);
    }

    public static function listar(Request $request): LengthAwarePaginator
    {
        $estado = $request->validate(['estado' => ['sometimes', Rule::in(self::ESTADOS)]])['estado'] ?? 'pendientes';

        return Conductor::with('user')->whereHas('user', fn ($q) => $q->whereNull('eliminado_at'))
            ->when($estado === 'pendientes', fn ($q) => $q->porRevisar())
            ->when($estado === 'documentos', fn ($q) => $q->documentosPorRevisar())
            ->when($estado === 'aprobados', fn ($q) => $q->whereNotNull('aprobado_at'))
            ->when($estado === 'rechazados', fn ($q) => $q->whereNull('aprobado_at')->whereNotNull('rechazado_at'))
            ->when($estado === 'incompletos', fn ($q) => $q->whereNull('aprobado_at')->whereNull('rechazado_at')
                ->whereNot(fn ($f) => $f->completos()))
            ->oldest('updated_at')->orderBy('id')->paginate(20)->withQueryString();
    }

    public function aprobar(Request $request, int $id): JsonResponse
    {
        $conductor = AprobacionConductores::aprobar(Conductor::findOrFail($id), $request->user());

        return response()->json(['message' => "{$conductor->user->nombre_completo} ya puede llevar pasajeros. Le avisamos."]);
    }

    /** Los documentos que renovó un conductor aprobado están bien. */
    public function documentosRevisados(int $id): JsonResponse
    {
        $conductor = Conductor::findOrFail($id);
        AprobacionConductores::documentosRevisados($conductor);

        return response()->json(['message' => "Listo: los documentos de {$conductor->user->nombre_completo} quedaron revisados."]);
    }

    /** Pedir que corrija, o quitarle el permiso a uno ya aprobado. */
    public function rechazar(Request $request, int $id): JsonResponse
    {
        $motivo = $request->validate(['motivo' => ['required', 'string', 'min:5', 'max:200']], [
            'motivo.required' => 'Escribe qué debe corregir el conductor.',
            'motivo.min' => 'Explica un poco más qué debe corregir.',
        ])['motivo'];
        $conductor = AprobacionConductores::rechazar(Conductor::findOrFail($id), trim($motivo));

        return response()->json(['message' => "Le avisamos a {$conductor->user->nombre_completo} qué debe corregir."]);
    }
}
