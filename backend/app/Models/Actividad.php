<?php

namespace App\Models;

use App\Models\Concerns\Buscable;
use App\Support\Busqueda;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

/**
 * Plan para reunirse que publica una persona: salir a trotar, rodar en
 * bicicleta, una carrera, bailoterapia… El cliente la ve en Explorar → Más →
 * «Actividades» y se une con «Me uno».
 *
 * Es de una sola vez (`fecha`) o se repite cada semana (`dias`, 1 = lunes …
 * 7 = domingo), siempre a la `hora`. Las de una sola vez dejan de salir cuando
 * pasa su día.
 */
class Actividad extends Model
{
    use Buscable;

    protected $table = 'actividades';

    public const TIPOS = ['trote', 'bicicleta', 'baile', 'carreras', 'otra'];

    protected $fillable = [
        'tipo', 'titulo', 'descripcion', 'fecha', 'dias', 'hora', 'lugar', 'barrio', 'lat', 'lng',
        'precio', 'cupo', 'contacto_nombre', 'contacto_telefono', 'activa',
    ];

    protected $attributes = ['activa' => true];

    protected function casts(): array
    {
        return [
            'fecha' => 'date:Y-m-d',
            'dias' => 'array',
            'lat' => 'float',
            'lng' => 'float',
            'precio' => 'integer',
            'cupo' => 'integer',
            'activa' => 'boolean',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** Quienes tocaron «Me uno». */
    public function participantes(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'actividad_participantes')->withTimestamps();
    }

    /**
     * Las que ve el cliente: activas, de una cuenta activa y que no hayan
     * pasado (las semanales siempre siguen).
     */
    public function scopePublicadas(Builder $q): Builder
    {
        return $q->where('actividades.activa', true)
            ->where(fn ($w) => $w->whereNotNull('actividades.dias')
                ->orWhereDate('actividades.fecha', '>=', now()->toDateString()))
            ->whereHas('user', fn ($u) => $u->whereNull('suspendido_at')->whereNull('eliminado_at'));
    }

    /** ¿Ya pasó? Solo las de una sola vez, cuando se acaba su día. */
    public function yaPaso(): bool
    {
        return $this->dias === null && $this->fecha !== null && $this->fecha->endOfDay()->isPast();
    }

    /**
     * Próxima vez que se hace (fecha y hora). Para las semanales, el próximo
     * de sus días a esa hora; si hoy toca y ya pasó la hora, la otra semana.
     * Sirve para ordenar el listado: primero lo que viene más pronto.
     */
    public function proxima(): ?CarbonImmutable
    {
        [$h, $m] = array_map('intval', explode(':', (string) $this->hora) + [1 => 0]);
        if ($this->dias === null) {
            return $this->fecha ? CarbonImmutable::parse($this->fecha->toDateString())->setTime($h, $m) : null;
        }
        $ahora = CarbonImmutable::now();
        for ($k = 0; $k <= 7; $k++) {
            $dia = $ahora->startOfDay()->addDays($k)->setTime($h, $m);
            if (in_array($dia->isoWeekday(), $this->dias, true) && $dia->greaterThanOrEqualTo($ahora)) {
                return $dia;
            }
        }

        return null;
    }

    public function textoBusqueda(): string
    {
        $tipo = match ($this->tipo) {
            'trote' => 'trote trotar correr running caminar',
            'bicicleta' => 'bicicleta bici ciclismo rodada pedalear',
            'baile' => 'baile bailar bailoterapia rumba aerobicos zumba',
            'carreras' => 'carrera maraton competencia 5k 10k 21k',
            default => '',
        };

        return Busqueda::indexar($this->titulo, [$tipo, $this->lugar, $this->barrio, $this->descripcion]);
    }
}
