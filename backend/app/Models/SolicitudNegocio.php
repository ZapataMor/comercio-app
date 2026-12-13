<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A qué negocio le llegó una consulta, a qué distancia, y si dijo «No lo tengo». */
class SolicitudNegocio extends Model
{
    protected $table = 'solicitud_negocios';

    protected $fillable = ['solicitud_id', 'negocio_id', 'distancia_m', 'descartada_at'];

    protected function casts(): array
    {
        return ['distancia_m' => 'integer', 'descartada_at' => 'datetime'];
    }

    public function solicitud(): BelongsTo
    {
        return $this->belongsTo(Solicitud::class);
    }

    public function negocio(): BelongsTo
    {
        return $this->belongsTo(Negocio::class);
    }
}
