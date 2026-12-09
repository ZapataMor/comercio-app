<?php

namespace App\Providers;

use App\Support\Telefono\CodigosTelefono;
use App\Support\Telefono\EnviadorCodigos;
use App\Support\Telefono\EnviadorLog;
use App\Support\Telefono\EnviadorWhatsApp;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Canal de los códigos por celular (ver config/services.php → whatsapp).
        $this->app->bind(EnviadorCodigos::class, fn () => config('services.whatsapp.driver') === 'cloud'
            ? EnviadorWhatsApp::desdeConfig()
            : new EnviadorLog);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->limitesDeIntentos();
    }

    /**
     * Límites de intentos de las rutas públicas (anti fuerza bruta).
     *
     * Cada límite tiene su propia llave: con `throttle:6,1` a secas todas las
     * rutas públicas compartían el mismo contador por IP (dos logins fallidos
     * bloqueaban "olvidé mi contraseña"), y en Colombia muchos teléfonos salen
     * a internet con la misma IP del operador. Por eso las de cuenta cuentan
     * por correo + IP.
     */
    private function limitesDeIntentos(): void
    {
        $respuesta = fn (Request $r, array $headers) => response()->json([
            'message' => 'Has realizado demasiadas solicitudes. Espera un minuto e inténtalo de nuevo.',
        ], 429, $headers);
        // Toda la API. Con sesión cuenta por persona: los celulares de un
        // mismo operador pueden salir con la misma IP pública (CGNAT) y no
        // deben repartirse un solo cupo. Sin sesión (o con un token que no
        // sirve), por IP.
        RateLimiter::for('api-ip', function (Request $r) use ($respuesta) {
            $user = $r->user('sanctum');

            return $user
                ? Limit::perMinute(config('vitrina.limite_api_usuario'))->by('api|u'.$user->id)->response($respuesta)
                : Limit::perMinute(config('vitrina.limite_api_ip'))->by('ip|'.$r->ip())->response($respuesta);
        });
        RateLimiter::for('api-usuario', fn (Request $r) => [
            Limit::perMinute(120)->by('usuario|'.$r->user()->id)->response($respuesta),
            Limit::perMinute($r->isMethod('GET') ? 120 : 40)
                ->by(($r->isMethod('GET') ? 'lectura|' : 'escritura|').$r->user()->id)->response($respuesta),
        ]);
        // Correo o celular con que se identifica la persona (recuperar la clave).
        $correo = fn (Request $r) => filled($r->input('email'))
            ? mb_strtolower((string) $r->input('email'))
            : (string) (CodigosTelefono::normalizar($r->input('telefono')) ?? '');
        $celular = fn (Request $r) => (string) (CodigosTelefono::normalizar($r->input('telefono')) ?? '');
        $muchosCodigos = fn () => response()->json([
            'message' => 'Pediste muchos códigos para este número. Inténtalo más tarde.',
        ], 429);

        // Login y registro (API y web): 6 por minuto por correo (o celular, o usuario) e IP.
        RateLimiter::for('acceso', fn (Request $r) => Limit::perMinute(6)->by('acceso|'.($celular($r) ?: substr(hash('sha256', (string) $r->input('dispositivo')), 0, 16)).'|'.$r->ip()));

        // Entrar con Google: 10 por minuto por IP (cada intento verifica un token).
        RateLimiter::for('google', fn (Request $r) => Limit::perMinute(10)->by('google|'.$r->ip()));

        // Pedir código de recuperación: 3 por minuto y 10 por hora por correo
        // o celular. Por WhatsApp cada código cuesta, así que también hay tope por IP.
        RateLimiter::for('codigo-clave', fn (Request $r) => [
            Limit::perMinute(3)->by('codigo-min|'.$correo($r).'|'.$r->ip()),
            Limit::perHour(10)->by('codigo-hora|'.$correo($r)),
            Limit::perHour(30)->by('codigo-ip|'.$r->ip())->response($muchosCodigos),
        ]);

        // Códigos por WhatsApp para confirmar un celular (registro y Mi
        // información). Además de la espera de 60 s entre envíos
        // (CodigosTelefono), topes por número y por IP para que nadie
        // dispare mensajes pagos en masa.
        RateLimiter::for('codigo-telefono', fn (Request $r) => [
            Limit::perMinute(3)->by('tel-min|'.$celular($r).'|'.$r->ip()),
            Limit::perHour(5)->by('tel-hora|'.$celular($r))->response($muchosCodigos),
            Limit::perDay(10)->by('tel-dia|'.$celular($r))->response($muchosCodigos),
            Limit::perHour(20)->by('tel-ip|'.$r->ip())->response($muchosCodigos),
        ]);

        // Escribir el código (además, el código se anula tras 5 fallos).
        RateLimiter::for('verificar-telefono', fn (Request $r) => Limit::perMinute(6)->by('tel-verificar|'.$celular($r).'|'.$r->ip()));

        // Usar el código (además, el código se anula tras 5 fallos).
        RateLimiter::for('restablecer-clave', fn (Request $r) => Limit::perMinute(6)->by('restablecer|'.$correo($r).'|'.$r->ip()));

        // Eliminar la cuenta desde la web pública.
        RateLimiter::for('eliminar-cuenta', fn (Request $r) => Limit::perMinute(5)->by('eliminar|'.mb_strtolower(trim((string) $r->input('usuario', $r->input('email')))).'|'.$r->ip()));

        // Pre-registro público (temporal). Holgado por IP: en un evento muchos
        // lo llenan desde el mismo wifi.
        RateLimiter::for('pre-registro', fn (Request $r) => [
            Limit::perMinute(10)->by('pre-registro-min|'.$r->ip()),
            Limit::perHour(60)->by('pre-registro-hora|'.$r->ip()),
        ]);

        // Códigos de recogida y entrega: 4 dígitos, así que se limitan los
        // intentos por persona y pedido para que no se puedan adivinar.
        RateLimiter::for('codigo-pedido', fn (Request $r) => Limit::perMinute(6)
            ->by('codigo-pedido|'.$r->user()?->id.'|'.$r->route('id'))
            ->response(fn () => response()->json(['message' => 'Demasiados intentos. Espera un minuto e inténtalo de nuevo.'], 429)));

        // Lecturas públicas sin sesión (lista de barrios).
        RateLimiter::for('publico', fn (Request $r) => Limit::perMinute(60)->by('publico|'.$r->ip()));

        // Catálogo a la vista sin cuenta: con sesión cuenta por persona; sin
        // ella, por IP, con margen porque los operadores móviles ponen a
        // muchos clientes detrás de la misma IP.
        RateLimiter::for('catalogo', function (Request $r) use ($respuesta) {
            $user = $r->user('sanctum');

            return $user
                ? Limit::perMinute(120)->by('catalogo|u'.$user->id)->response($respuesta)
                : Limit::perMinute(300)->by('catalogo|ip|'.$r->ip())->response($respuesta);
        });

        // GPS del domiciliario: moviéndose, la app lo manda cada ~2 s (30 por
        // minuto) para que el cliente lo vea avanzar seguido; esto deja margen
        // y frena un celular que se quede enviando en bucle.
        RateLimiter::for('ubicacion', fn (Request $r) => Limit::perMinute(60)->by('ubicacion|'.$r->user()?->id));

        // Rutas de «Cómo llegar»: la app recalcula solo al desviarse (como
        // mucho una vez cada pocos segundos); el servidor de rutas es compartido.
        RateLimiter::for('rutas', fn (Request $r) => Limit::perMinute(20)->by('rutas|'.$r->user()?->id)
            ->response(fn () => response()->json(['message' => 'Demasiadas rutas seguidas. Espera un momento.'], 429)));
    }
}
