<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Cierra el login web mientras config('vitrina.login_web') sea false
 * (VITRINA_LOGIN_WEB=false en el .env): /login muestra un aviso y los pasos
 * para entrar (QR, WhatsApp, Google, usuario y contraseña) no responden.
 * No toca el login de la app (API) ni las sesiones ya abiertas, ni salir.
 */
class LoginWebAbierto
{
    public function handle(Request $request, Closure $next): Response
    {
        if (config('vitrina.login_web')) {
            return $next($request);
        }

        if ($request->expectsJson()) {
            return response()->json(['message' => 'El inicio de sesión está cerrado por ahora.'], 503);
        }

        return $request->isMethod('GET')
            ? response()->view('sitio.login-cerrado', [], 503)
            : redirect('/login');
    }
}
