<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Un cambio a una llegada: quién, qué había, qué quedó y por qué. */
class LlegadaCambio extends Model
{
    public const UPDATED_AT = null;

    public const TIPOS = [
        'agregada' => 'La agregó',
        'corregida' => 'La corrigió',
        'salida_olvidada' => 'Dijo a qué hora salió',
    ];

    protected $fillable = ['user_id', 'tipo', 'antes', 'despues', 'motivo'];

    protected function casts(): array
    {
        return [
            'antes' => 'array',
            'despues' => 'array',
        ];
    }

    public function llegada(): BelongsTo
    {
        return $this->belongsTo(Llegada::class);
    }

    public function autor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
