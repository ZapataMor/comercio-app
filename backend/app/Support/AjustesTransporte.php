<?php

namespace App\Support;

use App\Models\Ajuste;
use App\Models\Conductor;
use Illuminate\Support\Carbon;

/**
 * Lo que el administrador cambia de Transporte en el panel: las tarifas con
 * que se calcula el precio, el recargo nocturno y los sitios que se piden con
 * un toque. Mientras no guarde nada, valen los de config/viajes.php.
 */
class AjustesTransporte
{
    private const TARIFAS = 'transporte_tarifas';

    private const NOCHE = 'transporte_noche';

    private const MUNICIPIOS = 'transporte_municipios';

    private const LUGARES = 'transporte_lugares';

    /** Íconos para un sitio (los de la app, ver Icon.tsx) y cómo se llaman en el panel. */
    public const ICONOS = [
        'hospital' => 'Hospital o clínica',
        'bus' => 'Terminal o parada',
        'tienda' => 'Centro o comercio',
        'carrito' => 'Mercado o supermercado',
        'banco' => 'Banco',
        'maletin' => 'Oficina o colegio',
        'bandera' => 'Otro sitio',
    ];

    /** @return array<string, array{base: int, km: int, minuto: int, minima: int}> */
    public static function tarifas(): array
    {
        $guardadas = self::leer(self::TARIFAS) ?? [];

        return collect(Conductor::VEHICULOS)
            ->mapWithKeys(fn (string $v) => [$v => array_map('intval', $guardadas[$v] ?? config("viajes.tarifas.{$v}"))])->all();
    }

    /** @return array{activo: bool, pct: int, desde: string, hasta: string} */
    public static function noche(): array
    {
        return self::leer(self::NOCHE) ?? config('viajes.noche');
    }

    /** Porcentaje que se suma a esta hora: 0 de día o si el recargo está apagado. */
    public static function recargo(?Carbon $hora = null): int
    {
        $n = self::noche();
        if (! $n['activo']) {
            return 0;
        }
        $hora = ($hora ?? now())->format('H:i');
        // De 21:00 a 05:00 pasa por la medianoche; de 01:00 a 05:00, no.
        $esNoche = $n['desde'] < $n['hasta']
            ? $hora >= $n['desde'] && $hora < $n['hasta']
            : $hora >= $n['desde'] || $hora < $n['hasta'];

        return $esNoche ? (int) $n['pct'] : 0;
    }

    /** ¿Se puede pedir un viaje a otro municipio? Sí, mientras no lo apague el administrador. */
    public static function municipios(): bool
    {
        return Ajuste::valor(self::MUNICIPIOS, '1') === '1';
    }

    public static function guardarMunicipios(bool $activo): void
    {
        Ajuste::guardar(self::MUNICIPIOS, $activo ? '1' : '0');
    }

    /** @return list<array{nombre: string, detalle: ?string, icono: string, lat: float, lng: float}> */
    public static function lugares(): array
    {
        return self::leer(self::LUGARES) ?? config('viajes.lugares');
    }

    public static function guardarTarifas(array $tarifas, array $noche): void
    {
        Ajuste::guardar(self::TARIFAS, json_encode($tarifas));
        Ajuste::guardar(self::NOCHE, json_encode($noche));
    }

    public static function guardarLugares(array $lugares): void
    {
        Ajuste::guardar(self::LUGARES, json_encode(array_values($lugares), JSON_UNESCAPED_UNICODE));
    }

    private static function leer(string $clave): ?array
    {
        return json_decode((string) Ajuste::valor($clave), true);
    }
}
