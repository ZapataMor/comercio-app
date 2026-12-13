<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Una consulta abierta («Tengo cólicos»): la ven los negocios cercanos de su
 * tipo y le ofrecen productos. Reglas en App\Support\Solicitudes.
 */
class Solicitud extends Model
{
    protected $table = 'solicitudes';

    public const TIPOS = ['drogueria', 'mercado'];

    public const ESTADOS = ['abierta', 'elegida', 'vencida', 'cancelada'];

    /** Para quién es (droguería). */
    public const PARA = [
        'adulto' => 'Adulto',
        'nino' => 'Niño o niña',
        'embarazo' => 'Embarazada o lactando',
        'mayor' => 'Adulto mayor',
    ];

    /** Desde cuándo le pasa (droguería). */
    public const DESDE = [
        'hoy' => 'Desde hoy',
        'dias' => 'Hace unos días',
        'semana' => 'Más de una semana',
    ];

    protected $fillable = [
        'user_id', 'tipo', 'estado', 'texto', 'datos', 'formula_foto', 'direccion_id', 'barrio',
        'lat', 'lng', 'alerta_confirmada', 'expira_at', 'oferta_id', 'pedido_id', 'elegida_at', 'cerrada_at',
    ];

    protected $attributes = ['estado' => 'abierta'];

    protected function casts(): array
    {
        return [
            'datos' => 'array',
            'lat' => 'float',
            'lng' => 'float',
            'alerta_confirmada' => 'boolean',
            'expira_at' => 'datetime',
            'elegida_at' => 'datetime',
            'cerrada_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function ofertas(): HasMany
    {
        return $this->hasMany(SolicitudOferta::class);
    }

    public function destinos(): HasMany
    {
        return $this->hasMany(SolicitudNegocio::class);
    }

    public function pedido(): BelongsTo
    {
        return $this->belongsTo(Pedido::class);
    }

    public function abierta(): bool
    {
        return $this->estado === 'abierta';
    }

    /** Abierta, pero ya pasó su tiempo (se cierra al leerla: Solicitudes::vencer). */
    public function vencida(): bool
    {
        return $this->abierta() && $this->expira_at->isPast();
    }

    /** ¿Le llegó a este negocio? */
    public function llegoA(int $negocioId): bool
    {
        return $this->destinos()->where('negocio_id', $negocioId)->exists();
    }
}
