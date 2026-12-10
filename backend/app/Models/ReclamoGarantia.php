<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Un reclamo de garantía de un trabajo a la medida ya entregado. Reglas para
 * registrarlo y llevarlo en App\Gestion\Garantias; aquí solo lo que se lee.
 */
class ReclamoGarantia extends Model
{
    protected $table = 'reclamos_garantia';

    public const ESTADOS = [
        'recibido' => 'Recibido',
        'en_revision' => 'En revisión',
        'resuelto' => 'Resuelto',
        'no_procede' => 'No procede',
    ];

    public const ABIERTOS = ['recibido', 'en_revision'];

    /** Abierto desde hace más de estos días: sale como demorado. */
    public const DIAS_DEMORA = 7;

    protected $fillable = ['problema', 'detalle', 'reportado_el', 'revision_at', 'atiende_id'];

    protected $attributes = ['estado' => 'recibido', 'en_garantia' => true];

    protected function casts(): array
    {
        return [
            'fotos' => 'array',
            'numero' => 'integer',
            'en_garantia' => 'boolean',
            'reportado_el' => 'date',
            'revision_at' => 'datetime',
            'cerrado_at' => 'datetime',
        ];
    }

    public function negocio(): BelongsTo
    {
        return $this->belongsTo(Negocio::class);
    }

    /** El trabajo (cotización aprobada y entregada) del que se reclama. */
    public function trabajo(): BelongsTo
    {
        return $this->belongsTo(Cotizacion::class, 'cotizacion_id');
    }

    public function atiende(): BelongsTo
    {
        return $this->belongsTo(User::class, 'atiende_id');
    }

    /** REC-0002 */
    public function codigo(): string
    {
        return 'REC-'.str_pad((string) $this->numero, 4, '0', STR_PAD_LEFT);
    }

    public function abierto(): bool
    {
        return in_array($this->estado, self::ABIERTOS, true);
    }

    /** Días que lleva abierto desde que el cliente lo reportó. */
    public function diasAbierto(): int
    {
        return $this->abierto() ? (int) $this->reportado_el->diffInDays(today()) : 0;
    }

    public function demorado(): bool
    {
        return $this->diasAbierto() > self::DIAS_DEMORA;
    }

    public function estadoTexto(): string
    {
        return self::ESTADOS[$this->estado] ?? $this->estado;
    }

    public function estadoChip(): string
    {
        return match ($this->estado) {
            'recibido' => 'chip-aviso',
            'en_revision' => 'chip-acento',
            'resuelto' => 'chip-exito',
            default => '',
        };
    }

    public function scopeAbiertos(Builder $q): Builder
    {
        return $q->whereIn('estado', self::ABIERTOS);
    }

    public function scopeDemorados(Builder $q): Builder
    {
        return $q->abiertos()->whereDate('reportado_el', '<', today()->subDays(self::DIAS_DEMORA)->toDateString());
    }
}
