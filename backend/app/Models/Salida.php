<?php

namespace App\Models;

use App\Models\Concerns\CompartidoEnVivo;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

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
    use CompartidoEnVivo;

    public const ACTIVAS = ['programada', 'en_camino'];

    /** Los que publican salidas: la moto y el motocarro no van a otro municipio. */
    public const VEHICULOS = ['taxi', 'carro', 'carga'];

    protected $fillable = [
        'conductor_id', 'serie_id', 'vehiculo', 'origen', 'destino', 'punto_encuentro', 'sale_at', 'cupos', 'precio_cupo', 'notas',
        'estado', 'recordada_at', 'inicio_at', 'terminada_at', 'cancelada_at', 'motivo_cancelacion',
    ];

    protected $hidden = ['seguimiento'];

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

    /** En la carretera y compartiendo por dónde va (hasta unas horas, por si se le olvida terminarlo). */
    public function scopeEnVivo(Builder $q): Builder
    {
        return $q->where('salidas.estado', 'en_camino')->where('salidas.inicio_at', '>', self::limiteEnVivo());
    }

    private static function limiteEnVivo(): Carbon
    {
        return now()->subHours((int) config('viajes.salidas.horas_en_vivo'));
    }

    /** ¿Sirve el enlace para seguirlo? Desde que salen y hasta una hora después de llegar. */
    public function seguimientoActivo(): bool
    {
        return $this->inicio_at !== null && $this->inicio_at->gt(self::limiteEnVivo())
            && ($this->estado === 'en_camino' || ($this->estado === 'terminada' && $this->terminada_at?->gt(now()->subHour())));
    }

    /** La dirección para compartir; se crea la primera vez que se pide. Null si no se puede seguir. */
    public function enlaceSeguimiento(?User $quien = null): ?string
    {
        if (! $this->seguimientoActivo()) {
            return null;
        }
        if ($this->seguimiento === null) {
            // Dos personas a la vez: vale el primero que se guardó.
            static::whereKey($this->id)->whereNull('seguimiento')->update(['seguimiento' => Str::random(32)]);
            $this->forceFill(['seguimiento' => static::whereKey($this->id)->value('seguimiento')])->syncOriginalAttribute('seguimiento');
        }

        return route('viaje.seguimiento', $this->codigoDe($quien));
    }

    protected function quienesVan(): iterable
    {
        return [$this->conductor, ...$this->confirmadas()->with('pasajero')->get()->pluck('pasajero')];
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
