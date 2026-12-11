<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Una visita para medir de «Pedidos a la medida». Reglas para agendarla y
 * cambiarla en App\Gestion\Visitas; aquí solo lo que se lee de ella.
 */
class VisitaMedida extends Model
{
    protected $table = 'visitas_medida';

    public const ESTADOS = [
        'pendiente' => 'Pendiente',
        'sin_marcar' => 'Sin marcar',
        'hecha' => 'Hecha',
        'cancelada' => 'Cancelada',
    ];

    /** Cuánto puede durar (para no cruzarla con otras citas del trabajador). */
    public const DURACIONES = [30 => '30 min', 60 => '1 hora', 90 => '1 h 30 min', 120 => '2 horas', 180 => '3 horas'];

    protected $fillable = ['cliente_nombre', 'cliente_telefono', 'direccion', 'titulo', 'inicio', 'duracion_minutos', 'trabajador_id'];

    protected $attributes = ['estado' => 'pendiente', 'duracion_minutos' => 60];

    protected function casts(): array
    {
        return [
            'fotos' => 'array',
            'numero' => 'integer',
            'duracion_minutos' => 'integer',
            'inicio' => 'datetime',
            'fin' => 'datetime',
            'hecha_at' => 'datetime',
            'cancelada_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        // La hora de fin siempre sale de la de inicio y la duración.
        static::saving(fn (self $v) => $v->fin = $v->inicio?->copy()->addMinutes((int) $v->duracion_minutos));
    }

    public function negocio(): BelongsTo
    {
        return $this->belongsTo(Negocio::class);
    }

    public function trabajador(): BelongsTo
    {
        return $this->belongsTo(User::class, 'trabajador_id');
    }

    public function cotizacion(): BelongsTo
    {
        return $this->belongsTo(Cotizacion::class);
    }

    /** VIS-0003 */
    public function codigo(): string
    {
        return 'VIS-'.str_pad((string) $this->numero, 4, '0', STR_PAD_LEFT);
    }

    /** Pendiente cuya hora ya pasó: hay que marcar si se hizo o no. */
    public function sinMarcar(): bool
    {
        return $this->estado === 'pendiente' && $this->inicio->copy()->addMinutes($this->duracion_minutos)->isPast();
    }

    public function estadoActual(): string
    {
        return $this->sinMarcar() ? 'sin_marcar' : $this->estado;
    }

    public function estadoTexto(): string
    {
        return self::ESTADOS[$this->estadoActual()];
    }

    public function estadoChip(): string
    {
        return match ($this->estadoActual()) {
            'pendiente' => 'chip-acento',
            'sin_marcar' => 'chip-aviso',
            'hecha' => 'chip-exito',
            default => '',
        };
    }

    /** Hecha y todavía sin cotización. */
    public function porCotizar(): bool
    {
        return $this->estado === 'hecha' && ! $this->cotizacion_id;
    }

    /** Por hacer: pendientes (incluidas las sin marcar), la más cercana primero. */
    public function scopePendientes(Builder $q): Builder
    {
        return $q->where('estado', 'pendiente');
    }

    public function scopeSinMarcar(Builder $q): Builder
    {
        return $q->where('estado', 'pendiente')->where('fin', '<', now());
    }

    public function scopePorCotizar(Builder $q): Builder
    {
        return $q->where('estado', 'hecha')->whereNull('cotizacion_id');
    }

    /** Las que se cruzan con [inicio, fin) (solo pendientes: las hechas o canceladas ya no ocupan). */
    public function scopeCruzanCon(Builder $q, Carbon $inicio, Carbon $fin): Builder
    {
        return $q->where('estado', 'pendiente')->where('inicio', '<', $fin)->where('fin', '>', $inicio);
    }
}
