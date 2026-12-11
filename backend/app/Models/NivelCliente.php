<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Un nivel de cliente de un negocio: «1A», 10 % menos en todo el catálogo. */
class NivelCliente extends Model
{
    protected $table = 'niveles_cliente';

    protected $fillable = ['nombre', 'descuento'];

    protected function casts(): array
    {
        return ['descuento' => 'integer'];
    }

    public function negocio(): BelongsTo
    {
        return $this->belongsTo(Negocio::class);
    }

    public function clientes(): HasMany
    {
        return $this->hasMany(ClienteNegocio::class);
    }
}
