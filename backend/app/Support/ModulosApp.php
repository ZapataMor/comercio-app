<?php

namespace App\Support;

use App\Models\Ajuste;

/**
 * Los módulos (catálogos) de la app móvil que el administrador enciende o
 * apaga desde el panel web: Productos, Servicios, Propiedades, Empleos,
 * Transporte y Actividades. Uno apagado no sale en la barra de Explorar ni
 * en «Mi espacio». Lo ya publicado no se borra: vuelve a verse al encenderlo.
 * Se guardan los apagados, así un módulo nuevo nace encendido.
 */
class ModulosApp
{
    private const CLAVE = 'modulos_apagados';

    /** Cada módulo con su nombre y qué trae (en el orden de la barra de la app). */
    public const MODULOS = [
        'productos' => ['nombre' => 'Productos', 'detalle' => 'Tiendas y restaurantes: carrito, pedidos y domicilios.'],
        'servicios' => ['nombre' => 'Servicios', 'detalle' => 'Barberías, talleres y demás: se agendan como citas.'],
        'propiedades' => ['nombre' => 'Propiedades', 'detalle' => 'Casas en venta o alquiler y patios para eventos.'],
        'empleos' => ['nombre' => 'Empleos', 'detalle' => 'Vacantes de trabajo y postulaciones.'],
        'transporte' => ['nombre' => 'Transporte', 'detalle' => 'Moto, taxi y acarreos con «propón tu precio».'],
        'actividades' => ['nombre' => 'Actividades', 'detalle' => 'Trote, bici, baile y otros planes para reunirse.'],
    ];

    /** @return array<string, bool> cada módulo y si está encendido */
    public static function estado(): array
    {
        $apagados = self::apagados();

        return collect(self::MODULOS)->mapWithKeys(fn ($m, string $clave) => [$clave => ! in_array($clave, $apagados, true)])->all();
    }

    public static function activo(string $modulo): bool
    {
        return self::estado()[$modulo] ?? false;
    }

    /** @param  list<string>  $activos  los módulos que quedan encendidos */
    public static function guardar(array $activos): void
    {
        $apagados = array_values(array_diff(array_keys(self::MODULOS), $activos));
        Ajuste::guardar(self::CLAVE, json_encode($apagados));
    }

    /** @return list<string> */
    private static function apagados(): array
    {
        $valor = json_decode((string) Ajuste::valor(self::CLAVE, '[]'), true);

        return is_array($valor) ? array_values(array_filter($valor, 'is_string')) : [];
    }
}
