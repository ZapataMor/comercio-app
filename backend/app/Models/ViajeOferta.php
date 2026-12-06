<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Respuesta de un conductor a una solicitud: el precio (el mismo del pasajero
 * o uno distinto) y en cuántos minutos llega a recogerlo.
 */
class ViajeOferta extends Model
{
    protected $table = 'viaje_ofertas';

    protected $fillable = ['viaje_id', 'conductor_id', 'precio', 'minutos', 'estado'];

    protected $attributes = ['estado' => 'pendiente'];

    protected function casts(): array
    {
        return ['precio' => 'integer', 'minutos' => 'integer'];
    }

    public function viaje(): BelongsTo
    {
        return $this->belongsTo(Viaje::class);
    }

    public function conductor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'conductor_id');
    }
}
