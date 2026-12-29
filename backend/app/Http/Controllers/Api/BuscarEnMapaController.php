<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Support\DestinosViaje;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * El buscador de todos los mapas de la app: se escribe una dirección, un sitio,
 * un barrio o un negocio y el mapa va hasta allá. Sirve sin cuenta y aunque
 * Transporte esté apagado.
 */
class BuscarEnMapaController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'buscar' => ['required', 'string', 'max:120'],
            'lat' => ['nullable', 'required_with:lng', 'numeric', 'between:-90,90'],
            'lng' => ['nullable', 'required_with:lat', 'numeric', 'between:-180,180'],
        ]);
        $cerca = isset($datos['lat']) ? ['lat' => (float) $datos['lat'], 'lng' => (float) $datos['lng']] : null;

        return response()->json(['resultados' => DestinosViaje::buscar(trim($datos['buscar']), cerca: $cerca)]);
    }
}
