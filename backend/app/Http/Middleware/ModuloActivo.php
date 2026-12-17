<?php

namespace App\Http\Middleware;

use App\Support\ModulosApp;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * `->middleware('modulo:transporte')`: con el módulo apagado en el panel web
 * (Módulos de la app) responde 403 con `codigo: modulo_apagado`.
 *
 * Solo va en lo que descubre o empieza algo nuevo (ver listas, publicar, pedir,
 * agendar, postularse). Lo que ya está en curso (pedidos, viajes, citas) y la
 * gestión de lo propio (editar o borrar mis publicaciones) siguen andando:
 * así nada queda a medias al apagar un módulo.
 */
class ModuloActivo
{
    public function handle(Request $request, Closure $next, string $modulo): Response
    {
        if (! ModulosApp::activo($modulo)) {
            $nombre = ModulosApp::MODULOS[$modulo]['nombre'] ?? $modulo;

            return response()->json([
                'message' => "{$nombre} no está disponible por ahora en Vitrina.",
                'codigo' => 'modulo_apagado',
                'modulo' => $modulo,
            ], 403);
        }

        return $next($request);
    }
}
