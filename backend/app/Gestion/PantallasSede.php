<?php

namespace App\Gestion;

use App\Models\Negocio;
use App\Models\PantallaSede;
use App\Models\Sede;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

/**
 * Pantalla de la sede (módulo «personal»): una tablet o un computador del
 * taller muestra un código QR que cambia cada VENTANA segundos. El trabajador
 * lo escanea con su app y la llegada (o la salida) queda en esa sede, así nadie
 * la marca desde la casa. No usa GPS ni fotos de la cara.
 *
 * - El dueño la abre desde el panel en el mismo equipo: ahí se cierra su sesión
 *   y queda una cookie que solo sirve para ver el código (nadie entra al panel
 *   desde la tablet del taller).
 * - El código sale de un secreto de la pantalla y de la hora: vale el actual y
 *   el anterior (lo que tarda en escanearlo y en llegar la petición).
 * - Cada sede decide si pide el código (sedes.llegada_con_qr); si no, el botón
 *   de la app sigue sirviendo como antes.
 * - Si la cámara no lee el QR (celular viejo, poca luz, pantalla rayada), la
 *   pantalla también muestra un código corto de 6 letras para escribirlo en la
 *   app. Sale del mismo secreto y vale un poco más (lo que tarda en escribirlo).
 */
final class PantallasSede
{
    /** Cada cuántos segundos cambia el código. */
    public const VENTANA = 20;

    /** Cookie con la que el equipo se reconoce como pantalla. */
    public const COOKIE = 'pantalla_sede';

    /** Cuánto se ve el saludo en la pantalla después de marcar. */
    public const SEGUNDOS_SALUDO = 15;

    /** Ventanas que vale el código escrito: la actual y las dos anteriores (hasta un minuto). */
    public const VENTANAS_CODIGO_ESCRITO = 3;

    /** Letras del código corto: sin 0/O ni 1/I/L, que se confunden al leerlas. */
    private const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

    /** Pantallas activas en un negocio, más que suficiente para sus sedes. */
    public const MAXIMO = 20;

    /** Crea la pantalla y devuelve el token que va en la cookie del equipo. @return array{0: PantallaSede, 1: string} */
    public static function crear(Negocio $negocio, Sede $sede, User $autor, ?string $nombre = null): array
    {
        $token = Str::random(48);
        $pantalla = $negocio->pantallasSede()->create([
            'sede_id' => $sede->id,
            'nombre' => $nombre ?: 'Pantalla de '.$sede->nombre,
            'token_hash' => hash('sha256', $token),
            'secreto' => Str::random(40),
            'creada_por' => $autor->id,
        ]);

        return [$pantalla, $token];
    }

    /** La pantalla activa de este equipo (por su cookie), o null. */
    public static function delToken(?string $token): ?PantallaSede
    {
        if (! $token || strlen($token) !== 48) {
            return null;
        }
        $pantalla = PantallaSede::activas()->with(['negocio', 'sede'])->where('token_hash', hash('sha256', $token))->first();
        // Si el negocio se archivó o la sede se cerró, la pantalla deja de servir.
        if (! $pantalla || $pantalla->negocio?->archivado_at || ! $pantalla->sede?->activa) {
            return null;
        }

        return $pantalla;
    }

    private static function ventana(?CarbonInterface $ahora = null): int
    {
        return intdiv(($ahora ?? now())->getTimestamp(), self::VENTANA);
    }

    private static function codigo(PantallaSede $p, int $ventana): string
    {
        return strtoupper(substr(hash_hmac('sha256', (string) $ventana, $p->secreto), 0, 12));
    }

    /** Lo que dice el QR: «vitrina-sede:15-1A2B3C4D5E6F». */
    public static function contenidoQr(PantallaSede $p, ?CarbonInterface $ahora = null): string
    {
        return 'vitrina-sede:'.$p->id.'-'.self::codigo($p, self::ventana($ahora));
    }

    /** El código corto para escribir a mano: «K7P2M4» (la pantalla lo muestra «K7P 2M4»). */
    public static function codigoEscrito(PantallaSede $p, ?CarbonInterface $ahora = null): string
    {
        return self::corto($p, self::ventana($ahora));
    }

    private static function corto(PantallaSede $p, int $ventana): string
    {
        $bytes = hash_hmac('sha256', 'escrito:'.$ventana, $p->secreto, true);
        $codigo = '';
        for ($i = 0; $i < 6; $i++) {
            $codigo .= self::LETRAS[ord($bytes[$i]) % strlen(self::LETRAS)];
        }

        return $codigo;
    }

    /**
     * La pantalla de un código escrito a mano, entre las de los negocios donde
     * trabaja (el código corto no dice de qué pantalla es), o null.
     */
    public static function leerEscrito(string $escrito, User $user, ?CarbonInterface $ahora = null): ?PantallaSede
    {
        // Sin espacios ni guiones y en mayúsculas.
        $leido = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $escrito));
        if (strlen($leido) !== 6) {
            return null;
        }
        $negocios = $user->negociosActivos()->wherePivot('rol', '!=', Negocio::ROL_PROPIETARIO)->pluck('negocios.id');
        $pantallas = PantallaSede::activas()->with(['negocio', 'sede'])->whereIn('negocio_id', $negocios)->get();
        $ventana = self::ventana($ahora);
        foreach ($pantallas as $p) {
            if ($p->negocio?->archivado_at || ! $p->sede?->activa) {
                continue;
            }
            for ($v = $ventana; $v > $ventana - self::VENTANAS_CODIGO_ESCRITO; $v--) {
                if (hash_equals(self::corto($p, $v), $leido)) {
                    return $p;
                }
            }
        }

        return null;
    }

    /** Segundos que le quedan al código actual. */
    public static function segundosRestantes(?CarbonInterface $ahora = null): int
    {
        return self::VENTANA - (($ahora ?? now())->getTimestamp() % self::VENTANA);
    }

    /** La pantalla de un QR escaneado si el código todavía vale, o null. */
    public static function leer(string $qr, ?CarbonInterface $ahora = null): ?PantallaSede
    {
        if (! preg_match('/^vitrina-sede:(\d{1,10})-([0-9A-F]{12})$/i', trim($qr), $m)) {
            return null;
        }
        $pantalla = PantallaSede::activas()->with(['negocio', 'sede'])->find((int) $m[1]);
        if (! $pantalla || $pantalla->negocio?->archivado_at || ! $pantalla->sede?->activa) {
            return null;
        }
        $leido = strtoupper($m[2]);
        $ventana = self::ventana($ahora);
        foreach ([$ventana, $ventana - 1] as $v) {
            if (hash_equals(self::codigo($pantalla, $v), $leido)) {
                return $pantalla;
            }
        }

        return null;
    }

    /**
     * ¿Este trabajador tiene que marcar con el código? Sí, si su sede (la
     * principal cuando no tiene una fija) lo pide y el negocio tiene al menos
     * una pantalla activa: si quitan todas, nadie se queda sin poder marcar.
     */
    public static function pideCodigo(Negocio $negocio, User $miembro): bool
    {
        $sedeId = $miembro->pivot?->sede_id;
        $sede = $sedeId
            ? $negocio->sedes()->find($sedeId)
            : $negocio->sedes()->where('activa', true)->orderByDesc('principal')->orderBy('id')->first();

        return (bool) $sede?->llegada_con_qr && $negocio->pantallasSede()->activas()->exists();
    }

    /** Anota que el equipo sigue mostrando el código (a lo sumo una vez por minuto). */
    public static function vista(PantallaSede $p): void
    {
        if (! $p->vista_at || $p->vista_at->lt(now()->subMinute())) {
            $p->forceFill(['vista_at' => now()])->saveQuietly();
        }
    }

    /** El saludo que sale un momento en la pantalla: «¡Hola, Carlos! Llegada 7:24 a. m.». */
    public static function anotarMarca(PantallaSede $p, User $user, string $accion, CarbonInterface $hora): void
    {
        $clave = self::claveMarcas($p);
        $marcas = collect(Cache::get($clave, []))
            ->filter(fn (array $m) => $m['at'] > now()->getTimestamp() - self::SEGUNDOS_SALUDO)
            ->push([
                'id' => (string) Str::uuid(),
                'nombre' => $user->name ?: 'Trabajador',
                'accion' => $accion,
                'hora' => Horario::hora($hora->format('H:i')),
                'at' => now()->getTimestamp(),
            ])
            ->take(-5)->values()->all();
        Cache::put($clave, $marcas, self::SEGUNDOS_SALUDO * 2);
    }

    /** Los saludos que todavía se deben ver. @return list<array{id: string, nombre: string, accion: string, hora: string}> */
    public static function marcasRecientes(PantallaSede $p): array
    {
        return collect(Cache::get(self::claveMarcas($p), []))
            ->filter(fn (array $m) => $m['at'] > now()->getTimestamp() - self::SEGUNDOS_SALUDO)
            ->map(fn (array $m) => collect($m)->except('at')->all())
            ->values()->all();
    }

    private static function claveMarcas(PantallaSede $p): string
    {
        return 'pantalla-sede:'.$p->id.':marcas';
    }
}
