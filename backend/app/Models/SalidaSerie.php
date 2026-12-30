<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Un viaje programado que se repite ciertos días de la semana (ver App\Support\SeriesSalida). */
class SalidaSerie extends Model
{
    protected $table = 'salida_series';

    protected $fillable = ['conductor_id', 'vehiculo', 'origen', 'destino', 'punto_encuentro', 'dias', 'hora', 'desde', 'cupos', 'precio_cupo', 'notas', 'activa'];

    protected $attributes = ['activa' => true];

    protected function casts(): array
    {
        return ['dias' => 'array', 'desde' => 'date', 'cupos' => 'integer', 'precio_cupo' => 'integer', 'activa' => 'boolean'];
    }

    public function conductor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'conductor_id');
    }

    public function salidas(): HasMany
    {
        return $this->hasMany(Salida::class, 'serie_id');
    }
}
