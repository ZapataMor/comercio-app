<?php

namespace App\Http\Middleware;

use App\Support\Telefono\CodigosTelefono;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Cierra el login web mientras config('vitrina.login_web') sea false
 * (VITRINA_LOGIN_WEB=false en el .env): /login muestra un aviso y los pasos
 * para entrar (QR, WhatsApp, Google, usuario y contraseña) no responden.
 *
 * Excepción: los celulares de VITRINA_LOGIN_WEB_PERMITIDOS (el del
 * administrador) sí entran, solo por WhatsApp (celular + clave + código),
 * desde /login?administrador. AccesoWebController revisa el celular.
 *
 * No toca el login de la app (API) ni las sesiones ya abiertas, ni salir.
 */
class LoginWebAbierto
{
    /** Marca de sesión: esta persona abrió /login?administrador. */
    private const SESION = 'login_administrador';

    public function handle(Request $request, Closure $next): Response
    {
        if (config('vitrina.login_web')) {
            return $next($request);
        }

        if (self::hayPermitidos()) {
            $paginaLogin = $request->routeIs('login') && $request->isMethod('GET');
            if ($paginaLogin && ($request->has('administrador') || $request->session()->get(self::SESION))) {
                $request->session()->put(self::SESION, true);

                return $next($request);
            }
            if ($request->routeIs('login.celular', 'login.celular.codigo')) {
                return $next($request);
            }
        }

        if ($request->expectsJson()) {
            return response()->json(['message' => 'El inicio de sesión está cerrado por ahora.'], 503);
        }

        return $request->isMethod('GET')
            ? response()->view('sitio.login-cerrado', ['administrador' => self::hayPermitidos()], 503)
            : redirect('/login');
    }

    /** ¿Puede entrar este celular? Siempre, con el login abierto; cerrado, solo los permitidos. */
    public static function permitido(?string $telefono): bool
    {
        if (config('vitrina.login_web')) {
            return true;
        }
        $telefono = CodigosTelefono::normalizar($telefono) ?? $telefono;

        return $telefono !== null && in_array($telefono, self::permitidos(), true);
    }

    /** ¿Solo se entra por WhatsApp? (login cerrado, abierto solo para los permitidos). */
    public static function soloPermitidos(): bool
    {
        return ! config('vitrina.login_web');
    }

    private static function hayPermitidos(): bool
    {
        return self::permitidos() !== [];
    }

    /** @return list<string> */
    private static function permitidos(): array
    {
        return collect(explode(',', (string) config('vitrina.login_web_permitidos')))
            ->map(fn ($t) => CodigosTelefono::normalizar(trim($t)))
            ->filter()->values()->all();
    }
}
