<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Valores de la plataforma que el admin cambia sin tocar código: la tarifa de
 * domicilio y lo de Transporte (App\Support\AjustesTransporte). Se leen con caché.
 */
class Ajuste extends Model
{
    protected $table = 'ajustes';

    protected $primaryKey = 'clave';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['clave', 'valor'];

    /** Lo que cobra cada domicilio (COP), igual para todos los pedidos. */
    public const TARIFA_DOMICILIO = 'tarifa_domicilio';

    public static function valor(string $clave, mixed $porDefecto = null): mixed
    {
        return Cache::rememberForever("ajuste:{$clave}", fn () => self::find($clave)?->valor) ?? $porDefecto;
    }

    public static function guardar(string $clave, mixed $valor): void
    {
        self::updateOrCreate(['clave' => $clave], ['valor' => (string) $valor]);
        Cache::forget("ajuste:{$clave}");
        // El panel web guarda dentro de una transacción: quien lea antes de que
        // termine volvería a dejar el valor viejo en la caché.
        DB::afterCommit(fn () => Cache::forget("ajuste:{$clave}"));
    }

    public static function tarifaDomicilio(): int
    {
        return (int) self::valor(self::TARIFA_DOMICILIO, 0);
    }
}
