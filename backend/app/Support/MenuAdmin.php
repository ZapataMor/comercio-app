<?php

namespace App\Support;

use App\Models\Conductor;
use App\Models\Negocio;
use App\Models\PedidoReporte;
use App\Models\PreRegistro;
use App\Models\RegistroDomiciliario;
use App\Models\Resena;
use App\Models\ViajeEmergencia;

/**
 * El menú del panel web: pocas entradas, y adentro de cada una sus pestañas.
 * Las direcciones de las páginas no cambian; solo cómo se llega a ellas.
 */
class MenuAdmin
{
    /**
     * Cada pestaña: ruta, texto, las rutas en las que queda marcada (también
     * los detalles, como un negocio o un pedido) y qué número muestra.
     *
     * @return list<array{titulo: string, pestanas: list<array{ruta: string, texto: string, activa: list<string>, cuenta?: string}>}>
     */
    public const GRUPOS = [
        ['titulo' => 'Resumen', 'pestanas' => [
            ['ruta' => 'admin.panel', 'texto' => 'Resumen', 'activa' => ['admin.panel']],
        ]],
        ['titulo' => 'Usuarios', 'pestanas' => [
            ['ruta' => 'admin.usuarios', 'texto' => 'Usuarios', 'activa' => ['admin.usuarios*', 'admin.usuario']],
            ['ruta' => 'admin.pre-registros', 'texto' => 'Pre-registros', 'activa' => ['admin.pre-registros*'], 'cuenta' => 'pre_registros'],
            ['ruta' => 'admin.probadores', 'texto' => 'Probadores', 'activa' => ['admin.probadores*']],
        ]],
        ['titulo' => 'Negocios', 'pestanas' => [
            ['ruta' => 'admin.negocios', 'texto' => 'Negocios', 'activa' => ['admin.negocios', 'admin.negocio', 'admin.negocio.*'], 'cuenta' => 'negocios'],
            ['ruta' => 'admin.negocios.eliminados', 'texto' => 'Tiendas eliminadas', 'activa' => ['admin.negocios.eliminados']],
            ['ruta' => 'admin.categorias', 'texto' => 'Categorías', 'activa' => ['admin.categorias']],
            ['ruta' => 'admin.servicios', 'texto' => 'Servicios de la app', 'activa' => ['admin.servicios*']],
            ['ruta' => 'admin.gestion', 'texto' => 'Vitrina Gestión', 'activa' => ['admin.gestion*']],
        ]],
        ['titulo' => 'Pedidos y domicilios', 'pestanas' => [
            ['ruta' => 'admin.pedidos', 'texto' => 'Pedidos', 'activa' => ['admin.pedidos', 'admin.pedido', 'admin.exportar']],
            ['ruta' => 'admin.mapa', 'texto' => 'Domiciliarios', 'activa' => ['admin.mapa']],
            ['ruta' => 'admin.domiciliarios', 'texto' => 'Revisión de domiciliarios', 'activa' => ['admin.domiciliarios'], 'cuenta' => 'domiciliarios'],
            ['ruta' => 'admin.configuracion', 'texto' => 'Tarifa y barrios', 'activa' => ['admin.configuracion']],
        ]],
        ['titulo' => 'Transporte', 'pestanas' => [
            ['ruta' => 'admin.conductores', 'texto' => 'Conductores', 'activa' => ['admin.conductores'], 'cuenta' => 'conductores'],
            ['ruta' => 'admin.emergencias', 'texto' => 'Emergencias', 'activa' => ['admin.emergencias'], 'cuenta' => 'emergencias'],
            ['ruta' => 'admin.transporte', 'texto' => 'Tarifas y sitios', 'activa' => ['admin.transporte*']],
        ]],
        ['titulo' => 'Quejas y calidad', 'pestanas' => [
            ['ruta' => 'admin.reportes', 'texto' => 'Reportes', 'activa' => ['admin.reportes*'], 'cuenta' => 'reportes'],
            ['ruta' => 'admin.resenas', 'texto' => 'Reseñas', 'activa' => ['admin.resenas'], 'cuenta' => 'resenas'],
            ['ruta' => 'admin.reputacion', 'texto' => 'Reputación', 'activa' => ['admin.reputacion*']],
        ]],
        ['titulo' => 'Historial', 'pestanas' => [
            ['ruta' => 'admin.historial', 'texto' => 'Actividad de los usuarios', 'activa' => ['admin.historial']],
            ['ruta' => 'admin.auditoria', 'texto' => 'Registro de acciones', 'activa' => ['admin.auditoria']],
        ]],
        ['titulo' => 'Ajustes', 'pestanas' => [
            ['ruta' => 'admin.modulos', 'texto' => 'Módulos de la app', 'activa' => ['admin.modulos*']],
            ['ruta' => 'admin.lugares', 'texto' => 'Lugares cercanos', 'activa' => ['admin.lugares*']],
        ]],
    ];

    /** Lo que espera al administrador. Los pre-registros se cuentan todos (no se «atienden»). */
    private const PENDIENTES = ['negocios', 'domiciliarios', 'conductores', 'emergencias', 'reportes', 'resenas'];

    /**
     * El menú de la página actual: cada grupo con su enlace (su primera
     * pestaña), si está abierto y cuántas cosas esperan en él.
     *
     * @return list<array{titulo: string, url: string, activo: bool, pendientes: int, urgente: bool, pestanas: list<array{texto: string, url: string, activa: bool, cuenta: ?int, urgente: bool}>}>
     */
    public static function grupos(): array
    {
        $cuentas = self::cuentas();

        return array_map(function (array $g) use ($cuentas) {
            $pestanas = array_map(fn (array $p) => [
                'texto' => $p['texto'],
                'url' => route($p['ruta']),
                'activa' => request()->routeIs(...$p['activa']),
                'cuenta' => isset($p['cuenta']) ? $cuentas[$p['cuenta']] : null,
                'pendiente' => in_array($p['cuenta'] ?? null, self::PENDIENTES, true),
                'urgente' => ($p['cuenta'] ?? null) === 'emergencias',
            ], $g['pestanas']);
            $pendientes = collect($pestanas)->where('pendiente', true)->sum('cuenta');

            return [
                'titulo' => $g['titulo'],
                'url' => $pestanas[0]['url'],
                'activo' => collect($pestanas)->contains('activa', true),
                'pendientes' => $pendientes,
                'urgente' => collect($pestanas)->contains(fn ($p) => $p['urgente'] && $p['cuenta'] > 0),
                'pestanas' => $pestanas,
            ];
        }, self::GRUPOS);
    }

    /** @return array<string, int> */
    private static function cuentas(): array
    {
        return once(fn () => [
            'pre_registros' => PreRegistro::count(),
            'negocios' => Negocio::whereNull('aprobado_at')->whereNull('rechazado_at')->whereNull('archivado_at')->count(),
            'domiciliarios' => RegistroDomiciliario::porRevisar()->count(),
            'conductores' => Conductor::porRevisar()->count() + Conductor::documentosPorRevisar()->count(),
            'emergencias' => ViajeEmergencia::sinAtender()->count(),
            'reportes' => PedidoReporte::whereNull('resuelto_at')->count(),
            'resenas' => Resena::reportadas()->count(),
        ]);
    }
}
