<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Los cupos que una persona apartó en una salida (ver Salida). */
class SalidaReserva extends Model
{
    protected $table = 'salida_reservas';

    protected $fillable = ['salida_id', 'pasajero_id', 'cupos', 'notas', 'estado', 'cancelada_at', 'estrellas_conductor', 'estrellas_pasajero'];

    protected $attributes = ['estado' => 'confirmada'];

    protected function casts(): array
    {
        return ['cupos' => 'integer', 'cancelada_at' => 'datetime', 'estrellas_conductor' => 'integer', 'estrellas_pasajero' => 'integer'];
    }

    public function salida(): BelongsTo
    {
        return $this->belongsTo(Salida::class);
    }

    public function pasajero(): BelongsTo
    {
        return $this->belongsTo(User::class, 'pasajero_id');
    }
}
