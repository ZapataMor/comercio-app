<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Sitio de la ciudad sin cuenta en Vitrina (un D1, una gasolinera, un banco)
 * que el administrador marca en el mapa. Se encuentra en el buscador de los
 * mapas y sale alrededor de una propiedad, para ver lo que tiene cerca.
 */
class LugarReferencia extends Model
{
    protected $table = 'lugares_referencia';

    /**
     * Categorías de los lugares cercanos, en el orden de los filtros de la app.
     * Las comparten los lugares del administrador y los negocios de Vitrina
     * (ver App\Support\LugaresCercanos::grupoDeNegocio).
     */
    public const CATEGORIAS = [
        'supermercado' => 'Supermercado',
        'tienda' => 'Tienda',
        'salud' => 'Salud y droguería',
        'gasolinera' => 'Gasolinera',
        'llanteria' => 'Llantería y taller',
        'peluqueria' => 'Peluquería y belleza',
        'comida' => 'Comida',
        'ferreteria' => 'Ferretería',
        'banco' => 'Banco y cajero',
        'colegio' => 'Colegio',
        'transporte' => 'Transporte',
        'parque' => 'Parque y deporte',
        'iglesia' => 'Iglesia',
        'otro' => 'Otro',
    ];

    protected $fillable = ['nombre', 'categoria', 'direccion', 'lat', 'lng', 'activo'];

    protected $attributes = ['activo' => true];

    protected function casts(): array
    {
        return ['lat' => 'float', 'lng' => 'float', 'activo' => 'boolean'];
    }
}
