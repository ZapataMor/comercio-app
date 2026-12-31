<?php

namespace App\Models;

use App\Models\Concerns\CompartidoEnVivo;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

/**
 * Un viaje de Transporte, desde que el pasajero lo pide hasta que llega.
 *
 *   agendado  → es para más tarde, con o sin conductor todavía (ViajesAgendados).
 *   buscando  → los conductores cercanos lo ven y ofrecen (ViajeOferta).
 *   aceptado  → el pasajero eligió una oferta: el conductor va por él.
 *   en_sitio  → el conductor llegó al punto de recogida.
 *   en_curso  → el pasajero se subió.
 *   terminado → llegaron; el pasajero le paga al conductor lo acordado.
 *   cancelado → lo canceló alguno de los dos, o nadie respondió a tiempo.
 */
class Viaje extends Model
{
    use CompartidoEnVivo;

    public const BUSCANDO = 'buscando';

    /** Para más tarde: no ocupa al pasajero ni al conductor hasta que salga por él. */
    public const AGENDADO = 'agendado';

    /** Con conductor asignado y sin terminar. */
    public const CON_CONDUCTOR = ['aceptado', 'en_sitio', 'en_curso'];

    /** El viaje sigue vivo (el pasajero no puede pedir otro). */
    public const ACTIVOS = ['buscando', 'aceptado', 'en_sitio', 'en_curso'];

    protected $fillable = [
        'pasajero_id', 'conductor_id', 'vehiculo', 'estado', 'origen_texto', 'origen_lat', 'origen_lng', 'parada_texto', 'parada_lat', 'parada_lng',
        'destino_texto', 'destino_lat', 'destino_lng', 'distancia_m', 'duracion_s', 'precio_sugerido',
        'precio_ofrecido', 'precio_final', 'automatico', 'para_nombre', 'para_telefono', 'notas', 'expira_at', 'programado_para', 'recordado_at', 'aceptado_at', 'en_sitio_at', 'inicio_at',
        'terminado_at', 'cancelado_at', 'cancelado_por', 'motivo_cancelacion', 'estrellas_conductor',
        'estrellas_pasajero',
    ];

    protected $hidden = ['seguimiento'];

    protected $attributes = ['estado' => self::BUSCANDO];

    protected function casts(): array
    {
        return [
            'origen_lat' => 'float',
            'parada_lat' => 'float',
            'parada_lng' => 'float',
            'origen_lng' => 'float',
            'destino_lat' => 'float',
            'destino_lng' => 'float',
            'distancia_m' => 'integer',
            'duracion_s' => 'integer',
            'precio_sugerido' => 'integer',
            'precio_ofrecido' => 'integer',
            'precio_final' => 'integer',
            'automatico' => 'boolean',
            'estrellas_conductor' => 'integer',
            'estrellas_pasajero' => 'integer',
            'expira_at' => 'datetime',
            'programado_para' => 'datetime',
            'recordado_at' => 'datetime',
            'aceptado_at' => 'datetime',
            'en_sitio_at' => 'datetime',
            'inicio_at' => 'datetime',
            'terminado_at' => 'datetime',
            'cancelado_at' => 'datetime',
        ];
    }

    public function pasajero(): BelongsTo
    {
        return $this->belongsTo(User::class, 'pasajero_id');
    }

    public function conductor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'conductor_id');
    }

    /** El primer nombre de quien viaja, si lo pidieron para otra persona. */
    public function para(): ?string
    {
        return $this->para_nombre ? explode(' ', trim($this->para_nombre))[0] : null;
    }

    public function ofertas(): HasMany
    {
        return $this->hasMany(ViajeOferta::class);
    }

    /** También un rato después de terminar: el conductor no la quita tocando «Terminar». */
    public function permiteEmergencia(): bool
    {
        return in_array($this->estado, self::CON_CONDUCTOR, true)
            || ($this->estado === 'terminado' && $this->terminado_at?->gt(now()->subHour()));
    }

    /**
     * El enlace para seguir el viaje en vivo (/viaje/{seguimiento}): sirve con
     * el conductor en camino y hasta una hora después de terminar.
     */
    public function seguimientoActivo(): bool
    {
        return $this->seguimiento !== null && $this->permiteEmergencia();
    }

    /** La dirección para compartir; se crea la primera vez que se pide. Null si ya no sirve. */
    public function enlaceSeguimiento(?User $quien = null): ?string
    {
        if (! $this->permiteEmergencia()) {
            return null;
        }
        if ($this->seguimiento === null) {
            $this->forceFill(['seguimiento' => Str::random(32)])->saveQuietly();
        }

        return route('viaje.seguimiento', $this->codigoDe($quien));
    }

    protected function quienesVan(): iterable
    {
        return [$this->conductor, $this->pasajero];
    }

    public function emergencias(): HasMany
    {
        return $this->hasMany(ViajeEmergencia::class);
    }

    /** Solicitudes que todavía esperan conductor (y no han vencido). */
    public function scopeBuscando(Builder $q): Builder
    {
        return $q->where('viajes.estado', self::BUSCANDO)->where('viajes.expira_at', '>', now());
    }

    /** @return array{texto: ?string, lat: float, lng: float}|null */
    public function parada(): ?array
    {
        return $this->parada_lat === null ? null : ['texto' => $this->parada_texto, 'lat' => $this->parada_lat, 'lng' => $this->parada_lng];
    }

    /** Para los avisos: «Hacia el Hospital, con una parada». */
    public function hacia(): string
    {
        return 'Hacia '.$this->destino_texto.($this->parada_lat === null ? '' : ', con una parada');
    }

    public function agendado(): bool
    {
        return $this->estado === self::AGENDADO;
    }

    public function buscando(): bool
    {
        return $this->estado === self::BUSCANDO;
    }

    /** Pasaron los minutos de búsqueda sin que el pasajero eligiera a nadie. */
    public function vencido(): bool
    {
        return $this->buscando() && $this->expira_at !== null && $this->expira_at->isPast();
    }

    /** El precio que vale ahora: el acordado o, mientras busca, lo que ofrece el pasajero. */
    public function precio(): int
    {
        return $this->precio_final ?? $this->precio_ofrecido;
    }
}
