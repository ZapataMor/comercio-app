<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Alguien espera un viaje programado en esa ruta: se le avisa cuando lo publiquen. */
class SalidaAviso extends Model
{
    protected $table = 'salida_avisos';

    protected $fillable = ['user_id', 'tipo', 'origen', 'destino', 'fecha', 'vence'];

    protected function casts(): array
    {
        return ['fecha' => 'date', 'vence' => 'date'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function scopeVigentes(Builder $q): Builder
    {
        return $q->whereDate('vence', '>=', today());
    }

    /** Los que esperan un viaje como ese. */
    public function scopeDe(Builder $q, Salida $s): Builder
    {
        return $q->where('tipo', $s->esCarga() ? 'carga' : 'personas')
            ->where(fn ($w) => $w->whereNull('origen')->orWhere('origen', $s->origen))
            ->where(fn ($w) => $w->whereNull('destino')->orWhere('destino', $s->destino))
            ->where(fn ($w) => $w->whereNull('fecha')->orWhereDate('fecha', $s->sale_at));
    }
}
