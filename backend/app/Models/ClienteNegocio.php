<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Un cliente en un negocio, con su nivel (ver App\Gestion\ClientesPreferenciales). */
class ClienteNegocio extends Model
{
    protected $table = 'clientes_negocio';

    protected $fillable = ['negocio_id', 'user_id', 'nivel_cliente_id', 'asignado_por', 'asignado_at', 'nota'];

    protected function casts(): array
    {
        return ['asignado_at' => 'datetime'];
    }

    public function negocio(): BelongsTo
    {
        return $this->belongsTo(Negocio::class);
    }

    public function cliente(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function nivel(): BelongsTo
    {
        return $this->belongsTo(NivelCliente::class, 'nivel_cliente_id');
    }
}
