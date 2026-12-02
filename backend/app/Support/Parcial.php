<?php

namespace App\Support;

use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\View\View;

/**
 * Carga parcial del panel web (public/panel-parcial.js).
 *
 * La misma URL con ?parcial=<nombre> devuelve solo ese pedazo, con la
 * cabecera X-Parcial: el navegador cambia esa zona sin recargar la página. El
 * pedazo es el mismo partial Blade que incluye la página completa y recibe
 * los mismos datos: la consulta, los filtros y los permisos son uno solo.
 * Si no llega X-Parcial (sesión vencida, error), el navegador navega normal.
 */
final class Parcial
{
    /**
     * Pedazo «pagina»: toda la sección 'contenido' de la vista (sin el menú).
     * Para las pestañas que cambian de página dentro de un módulo (Materiales,
     * Herramientas, Producción, Modelos). La vista lo activa declarando la
     * sección 'raiz' con la clave de la página; el layout la envuelve en la zona.
     */
    public const PAGINA = '@pagina';

    /**
     * @param  array<string, string>  $pedazos  nombre => vista del pedazo
     */
    public static function o(Request $request, string $vista, array $datos, array $pedazos): View|Response
    {
        $nombre = $request->query('parcial');
        if (is_string($nombre) && isset($pedazos[$nombre])) {
            if ($pedazos[$nombre] === self::PAGINA) {
                $secciones = view($vista, $datos)->renderSections();
                $titulo = html_entity_decode(trim($secciones['titulo'] ?? 'Panel'), ENT_QUOTES).' - '.($request->attributes->get('negocio_web')?->nombre ?? 'Vitrina');

                return response(self::marca(html_entity_decode($secciones['raiz'] ?? '', ENT_QUOTES), $titulo).($secciones['contenido'] ?? ''))
                    ->header('X-Parcial', $nombre);
            }

            return response()->view($pedazos[$nombre], $datos)->header('X-Parcial', $nombre);
        }

        return view($vista, $datos);
    }

    /**
     * Dice qué página es la que se ve y su título: con eso, Atrás y Adelante
     * saben si tienen que cambiar la página entera o solo una lista.
     */
    public static function marca(string $raiz, string $titulo): string
    {
        return '<span hidden data-parcial-raiz="'.e($raiz).'" data-parcial-titulo="'.e($titulo).'"></span>';
    }

    /** Una dirección sin ?parcial= (los enlaces que se arman dentro de un pedazo). */
    public static function limpiar(?string $url): ?string
    {
        if ($url === null || ! str_contains($url, 'parcial=')) {
            return $url;
        }
        [$base, $consulta] = explode('?', $url, 2);
        parse_str($consulta, $params);
        unset($params['parcial']);

        return $base.($params ? '?'.http_build_query($params) : '');
    }
}
