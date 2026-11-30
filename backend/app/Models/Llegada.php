<?php

namespace App\Models;

use App\Gestion\Llegadas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * La llegada (y la salida) de un trabajador un día. Las reglas están en
 * App\Gestion\Llegadas.
 */
class Llegada extends Model
{
    protected $fillable = ['user_id', 'sede_id', 'fecha', 'entrada_at', 'salida_at', 'entrada_esperada', 'salida_esperada', 'origen'];

    protected function casts(): array
    {
        return [
            'fecha' => 'date',
            'entrada_at' => 'datetime',
            'salida_at' => 'datetime',
        ];
    }

    public function negocio(): BelongsTo
    {
        return $this->belongsTo(Negocio::class);
    }

    public function trabajador(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function sede(): BelongsTo
    {
        return $this->belongsTo(Sede::class);
    }

    /**
     * Minutos que llegó tarde según su horario, contando la tolerancia
     * (0 = a tiempo). Null si ese día no tenía hora de entrada.
     */
    public function minutosTarde(): ?int
    {
        if (! $this->entrada_esperada) {
            return null;
        }
        $esperada = $this->fecha->copy()->setTimeFromTimeString($this->entrada_esperada);
        $tarde = (int) floor($esperada->diffInMinutes($this->entrada_at, false));

        return $tarde > Llegadas::TOLERANCIA_MINUTOS ? $tarde : 0;
    }
}
