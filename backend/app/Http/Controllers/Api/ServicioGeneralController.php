<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ServicioGeneral;
use Illuminate\Http\JsonResponse;

/**
 * Servicios generales de la sección Servicios: los «más pedidos» de la
 * cuadrícula y todos por grupo para «Más servicios». Se ven sin cuenta.
 */
class ServicioGeneralController extends Controller
{
    public function index(): JsonResponse
    {
        $servicios = ServicioGeneral::query()->visibles()->get();
        $json = fn (ServicioGeneral $s) => [
            'id' => $s->id,
            'nombre' => $s->nombre,
            'icono' => $s->icono,
            'buscar' => $s->textoBusqueda(),
        ];

        $grupos = [];
        foreach (ServicioGeneral::GRUPOS as $clave => $nombre) {
            $delGrupo = $servicios->where('grupo', $clave)->sortBy('nombre', SORT_NATURAL | SORT_FLAG_CASE);
            if ($delGrupo->isNotEmpty()) {
                $grupos[] = ['clave' => $clave, 'nombre' => $nombre, 'servicios' => $delGrupo->map($json)->values()];
            }
        }

        return response()->json([
            'destacados' => $servicios->where('destacado', true)->take(ServicioGeneral::MAX_DESTACADOS)->map($json)->values(),
            'grupos' => $grupos,
        ]);
    }
}
