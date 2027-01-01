<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Middleware\InformacionLimitada;
use App\Models\Negocio;
use App\Models\Servicio;
use App\Models\ServicioGeneral;
use App\Support\Busqueda;
use App\Support\HorarioNegocio;
use App\Support\Resenas;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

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

    /** Servicios por página de una sección. */
    public const POR_PAGINA = 30;

    /**
     * Los servicios que ofrecen los negocios en una sección («Técnico de
     * aires»): los que el negocio puso en ella, se llame como se llame el
     * negocio. Los que aún no están en ninguna sección salen si su nombre o el
     * tipo de su negocio traen la palabra de la sección. Primero los de negocios
     * abiertos (con cuenta) y, entre ellos, los puestos en la sección.
     */
    public function servicios(Request $request, int $id): JsonResponse
    {
        $seccion = ServicioGeneral::query()->where('activo', true)->find($id);
        if (! $seccion) {
            return response()->json(['message' => 'Esa sección de servicios ya no está.'], 404);
        }

        // Solo la palabra tal cual, sin las parecidas: aquí nadie la tecleó.
        $terminos = array_map(fn (array $t) => array_slice($t, 0, 1), Busqueda::terminos($seccion->textoBusqueda()));
        $enSeccion = fn ($q) => $q->whereKey($seccion->id);

        $pagina = Servicio::query()
            ->where('disponible', true)
            ->whereHas('negocio', fn ($q) => $q->publicos())
            ->where(fn ($q) => $q
                ->whereHas('secciones', $enSeccion)
                ->when($terminos !== [], fn ($q) => $q->orWhere(function ($q) use ($terminos) {
                    $q->whereDoesntHave('secciones');
                    foreach ($terminos as $alternativas) {
                        $q->where(fn ($qq) => Busqueda::nombreContiene($qq, 'servicios.busqueda', $alternativas)
                            ->orWhereHas('negocio.tiposNegocio', fn ($t) => Busqueda::contieneAlguna($t, 'tipos_negocio.busqueda', $alternativas)));
                    }
                })))
            ->with('negocio')
            ->withExists(['secciones as en_seccion' => $enSeccion])
            ->unless(InformacionLimitada::aplica($request), fn ($q) => $q
                ->orderByDesc(Negocio::select('activo')->whereColumn('negocios.id', 'servicios.negocio_id')->limit(1)))
            ->orderByDesc('en_seccion')
            ->orderBy('nombre')
            ->orderBy('id')
            ->paginate(self::POR_PAGINA);

        return response()->json([
            'seccion' => ['id' => $seccion->id, 'nombre' => $seccion->nombre, 'icono' => $seccion->icono],
            'servicios' => collect($pagina->items())->map(fn (Servicio $s) => [
                'id' => $s->id,
                'nombre' => $s->nombre,
                'descripcion' => $s->descripcion,
                'precio' => $s->precio,
                'duracion_minutos' => $s->duracion_minutos,
                'entrega_minutos' => $s->entrega_minutos,
                'imagen' => collect($s->galeria ?? [])->first(fn ($f) => is_string($f)),
                'negocio' => [
                    'id' => $s->negocio->id,
                    'nombre' => $s->negocio->nombre,
                    'barrio' => $s->negocio->barrio,
                    'abierto' => (bool) $s->negocio->activo,
                    'estado_texto' => HorarioNegocio::estadoTexto($s->negocio),
                    'resenas' => Resenas::resumen($s->negocio),
                ],
            ]),
            'meta' => [
                'pagina' => $pagina->currentPage(),
                'ultima_pagina' => $pagina->lastPage(),
                'total' => $pagina->total(),
            ],
        ]);
    }
}
