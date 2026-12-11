<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Un equipo del taller que muestra el código QR para marcar la llegada en la
 * sede. Las reglas están en App\Gestion\PantallasSede.
 */
class PantallaSede extends Model
{
    protected $table = 'pantallas_sede';

    protected $fillable = ['sede_id', 'nombre', 'token_hash', 'secreto', 'creada_por', 'vista_at', 'quitada_at'];

    protected $hidden = ['token_hash', 'secreto'];

    protected function casts(): array
    {
        return [
            'vista_at' => 'datetime',
            'quitada_at' => 'datetime',
        ];
    }

    public function negocio(): BelongsTo
    {
        return $this->belongsTo(Negocio::class);
    }

    public function sede(): BelongsTo
    {
        return $this->belongsTo(Sede::class);
    }

    public function creadaPor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'creada_por');
    }

    /** @param  Builder<PantallaSede>  $q */
    public function scopeActivas(Builder $q): void
    {
        $q->whereNull('quitada_at');
    }

    /** La página preguntó hace poco: el equipo está prendido y mostrando el código. */
    public function enLinea(): bool
    {
        return $this->vista_at !== null && $this->vista_at->gt(now()->subMinutes(2));
    }
}
