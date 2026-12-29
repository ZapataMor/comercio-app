<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Sabores que maneja un negocio («Sabores de helado»: vainilla, chocolate...).
 * La misma lista sirve para todos sus productos de ese tipo; marcar un sabor
 * como agotado aquí lo quita de todos a la vez.
 */
class ListaSabores extends Model
{
    public const MAX_SABORES = 60;

    /** Porciones que puede traer un producto (dos docenas de donas). */
    public const MAX_PORCIONES = 24;

    /** Cómo se llama cada porción para el cliente: «Elige 3 bolas». */
    public const UNIDADES = ['bola', 'porcion', 'sabor'];

    protected $table = 'listas_sabores';

    protected $fillable = ['nombre', 'sabores'];

    protected function casts(): array
    {
        return ['sabores' => 'array'];
    }

    public function negocio(): BelongsTo
    {
        return $this->belongsTo(Negocio::class);
    }

    public function productos(): HasMany
    {
        return $this->hasMany(Producto::class);
    }

    /** @return array<int, string> Los que hay ahora, en el orden del negocio. */
    public function disponibles(): array
    {
        return collect($this->sabores ?? [])->filter(fn ($s) => $s['disponible'] ?? true)->pluck('nombre')->values()->all();
    }
}
