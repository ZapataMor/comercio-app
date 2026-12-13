<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Lo que un negocio le ofrece a una consulta: sus productos con precio, el
 * domicilio y en cuántos minutos llega. Una por negocio; la puede cambiar
 * mientras la persona no haya elegido.
 */
class SolicitudOferta extends Model
{
    protected $table = 'solicitud_ofertas';

    protected $fillable = [
        'solicitud_id', 'negocio_id', 'user_id', 'estado', 'lineas', 'subtotal', 'costo_domicilio',
        'minutos', 'distancia_m', 'mensaje', 'motivo_reporte', 'reportada_at',
    ];

    protected $attributes = ['estado' => 'pendiente'];

    protected function casts(): array
    {
        return [
            'lineas' => 'array',
            'subtotal' => 'integer',
            'costo_domicilio' => 'integer',
            'minutos' => 'integer',
            'distancia_m' => 'integer',
            'reportada_at' => 'datetime',
        ];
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
