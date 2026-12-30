<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Catálogo a la vista sin cuenta: se ven las fotos, los nombres, las
 * descripciones y las reseñas, pero no los precios, si está abierto, el
 * horario, dónde queda ni cómo contactarlo. Eso pide iniciar sesión.
 *
 * Va sobre la respuesta y no en cada controlador: así un listado nuevo del
 * catálogo sale limitado sin tener que acordarse. Los datos quedan en null y
 * lo que perdió alguno lleva `limitado: true`, para que la app no confunda «no
 * se puede ver» con «Gratis», «Cerrado» o «Pago a convenir».
 */
class InformacionLimitada
{
    /** Lo que solo se ve con la sesión iniciada, en cualquier parte de la respuesta. */
    private const OCULTOS = [
        // Precios y salarios.
        'precio', 'precio_formateado', 'precio_token', 'precio_vence_at', 'negociable', 'salario', 'periodo_pago', 'precio_cupo',
        // Si atiende ahora y a qué horas.
        'abierto', 'activo', 'estado_texto', 'abre_texto', 'horario', 'horario_hoy', 'minutos_para_cerrar',
        // Dónde queda.
        'direccion', 'barrio', 'lugar', 'lat', 'lng', 'punto_encuentro',
        // Cómo contactarlo o pagarle.
        'telefono', 'contacto_nombre', 'contacto_telefono', 'acepta_transferencia',
    ];

    /** Filtros que revelarían lo oculto (preguntar «hasta $X» o «solo abiertos» y ver quién sale). */
    private const FILTROS = ['abierto', 'precio_max'];

    /** ¿Quien pregunta no ha iniciado sesión? Las rutas son públicas: el token es opcional. */
    public static function aplica(Request $request): bool
    {
        return $request->user('sanctum') === null;
    }

    public function handle(Request $request, Closure $next): Response
    {
        if (! self::aplica($request)) {
            return $next($request);
        }

        foreach (self::FILTROS as $filtro) {
            $request->query->remove($filtro);
        }

        $respuesta = $next($request);
        if ($respuesta instanceof JsonResponse && $respuesta->isSuccessful()) {
            $respuesta->setData(self::limitar($respuesta->getData(true)));
        }

        return $respuesta;
    }

    private static function limitar(array $datos): array
    {
        $limitado = false;
        foreach ($datos as $clave => $valor) {
            if (is_string($clave) && in_array($clave, self::OCULTOS, true)) {
                $datos[$clave] = null;
                $limitado = true;
            } elseif (is_array($valor)) {
                $datos[$clave] = self::limitar($valor);
            }
        }

        return $limitado ? $datos + ['limitado' => true] : $datos;
    }
}
