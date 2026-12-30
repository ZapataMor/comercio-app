<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Un viaje programado que publica un conductor, con cupos para apartar.
 *
 *   programada → se ve en la búsqueda y se apartan cupos hasta la hora de salir.
 *   en_camino  → el conductor tocó «Ya salimos».
 *   terminada  → llegaron (o se cerró sola horas después).
 *   cancelada  → la canceló el conductor (o dejó de poder trabajar).
 *
 * En un camión los cupos son espacios de carga, no personas.
 */
class Salida extends Model
{
    public const ACTIVAS = ['programada', 'en_camino'];

    /** Los que publican salidas: la moto y el motocarro no van a otro municipio. */
    public const VEHICULOS = ['taxi', 'carro', 'carga'];

    protected $fillable = [
        'conductor_id', 'serie_id', 'vehiculo', 'origen', 'destino', 'punto_encuentro', 'sale_at', 'cupos', 'precio_cupo', 'notas',
        'estado', 'recordada_at', 'inicio_at', 'terminada_at', 'cancelada_at', 'motivo_cancelacion',
    ];

    protected $attributes = ['estado' => 'programada'];

    protected function casts(): array
    {
        return [
            'cupos' => 'integer', 'precio_cupo' => 'integer', 'sale_at' => 'datetime', 'recordada_at' => 'datetime',
            'inicio_at' => 'datetime', 'terminada_at' => 'datetime', 'cancelada_at' => 'datetime',
        ];
    }

    public function conductor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'conductor_id');
    }

    /** Si es de un viaje que se repite. */
    public function serie(): BelongsTo
    {
        return $this->belongsTo(SalidaSerie::class, 'serie_id');
    }

    public function reservas(): HasMany
    {
        return $this->hasMany(SalidaReserva::class);
    }

    public function confirmadas(): HasMany
    {
        return $this->reservas()->where('estado', 'confirmada');
    }

    /** Publicada y sin salir todavía: es lo que se ve al buscar. */
    public function scopeAbiertas(Builder $q): Builder
    {
        return $q->where('salidas.estado', 'programada')->where('salidas.sale_at', '>', now());
    }

    public function abierta(): bool
    {
        return $this->estado === 'programada' && $this->sale_at->isFuture();
    }

    public function esCarga(): bool
    {
        return $this->vehiculo === 'carga';
    }

    public function ruta(): string
    {
        return $this->origen === $this->destino ? "dentro de {$this->origen}" : "{$this->origen} → {$this->destino}";
    }
}
