<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Alguien tocó «Llamar al 123» durante un viaje. Queda con el conductor y el
 * punto de ese momento para que el administrador haga seguimiento.
 */
class ViajeEmergencia extends Model
{
    protected $table = 'viaje_emergencias';

    protected $fillable = ['viaje_id', 'user_id', 'conductor_id', 'lat', 'lng', 'atendida_at', 'atendida_por', 'nota'];

    protected function casts(): array
    {
        return ['lat' => 'float', 'lng' => 'float', 'atendida_at' => 'datetime'];
    }

    public function viaje(): BelongsTo
    {
        return $this->belongsTo(Viaje::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function conductor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'conductor_id');
    }

    public function scopeSinAtender(Builder $q): Builder
    {
        return $q->whereNull('atendida_at');
    }
}
