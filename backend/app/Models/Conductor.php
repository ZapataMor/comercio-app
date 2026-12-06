<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Quien lleva pasajeros en Transporte: su vehículo y si está «en línea»
 * (recibe solicitudes). Cualquier persona con cuenta y celular puede serlo;
 * sigue siendo cliente. Su posición es la de users.ubicacion_*.
 */
class Conductor extends Model
{
    protected $table = 'conductores';

    public const VEHICULOS = ['moto', 'carro', 'carga'];

    protected $fillable = ['vehiculo', 'marca', 'color', 'placa', 'en_linea'];

    protected $attributes = ['en_linea' => false];

    protected function casts(): array
    {
        return ['en_linea' => 'boolean'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** «AKT 125 negra · ABC12D». */
    public function descripcion(): string
    {
        return trim($this->marca.' '.mb_strtolower($this->color)).' · '.$this->placa;
    }
}
