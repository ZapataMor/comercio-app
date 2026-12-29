<?php

namespace App\Http\Middleware;

use App\Support\Historial;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Deja en el historial (/admin/historial) cada acción que cambia datos y salió
 * bien, con quién la hizo. Qué se escribe de cada una: Historial::acciones().
 */
class RegistrarHistorial
{
    public function handle(Request $request, Closure $next): Response
    {
        $accion = $request->isMethodSafe() ? null : (Historial::acciones()[$request->route()?->getActionName()] ?? null);
        if (! $accion) {
            return $next($request);
        }

        // Antes de la acción: después de salir ya no hay sesión, y después de borrar ya no hay nombre.
        $user = $request->is('api/*') ? $request->user('sanctum') : $request->user();
        $dato = Historial::datoPrevio($request, $accion);

        $response = $next($request);

        if ($response->getStatusCode() < 400 && ! $this->fallo($request)) {
            Historial::deAccion($request, $response, $accion, $user?->id, $dato);
        }

        return $response;
    }

    /** En el panel web un error también es una redirección: se reconoce por el aviso que deja. */
    private function fallo(Request $request): bool
    {
        if ($request->is('api/*') || ! $request->hasSession()) {
            return false;
        }
        // NegocioWeb devolvió a la entrada sin llegar a la acción.
        if ($request->routeIs('negocio.*') && ! $request->routeIs('negocio.salir') && ! $request->attributes->has('negocio_web')) {
            return true;
        }

        return (bool) array_intersect(['errors', 'error'], $request->session()->get('_flash.new', []));
    }
}
