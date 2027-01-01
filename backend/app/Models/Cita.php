<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Cita extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['inicio' => 'datetime', 'fin' => 'datetime', 'confirmar_antes_de' => 'datetime', 'llegada_at' => 'datetime',
            'elecciones' => 'array', 'precio' => 'integer', 'entrega_minutos' => 'integer'];
    }

    public function negocio(): BelongsTo
    {
        return $this->belongsTo(Negocio::class);
    }

    public function profesional(): BelongsTo
    {
        return $this->belongsTo(User::class, 'profesional_id');
    }

    /**
     * ¿El cliente ve la dirección de quien atiende en su casa? Solo con la cita
     * confirmada y hasta que termina: al cancelarla, atenderla o pedir otra
     * hora deja de verla. (La de un local es pública y está en la tienda.)
     */
    public function clienteVeLaCasa(): bool
    {
        return (bool) $this->negocio?->desde_casa && $this->estado === 'confirmada' && $this->fin->isFuture();
    }
}
