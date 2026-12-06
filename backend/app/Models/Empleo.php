<?php

namespace App\Models;

use App\Models\Concerns\Buscable;
use App\Support\Busqueda;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Vacante de trabajo que publica una persona, a su nombre o al de un negocio
 * que administra. Quien busca trabajo la ve en Explorar → «Empleos» y toca
 * «Me postulo»; quien publica ve a los postulados y les escribe.
 *
 * Se ve DIAS_VIGENCIA días desde `publicada_at`; después hay que renovarla.
 */
class Empleo extends Model
{
    use Buscable;

    public const AREAS = ['ventas', 'cocina', 'domicilios', 'oficios', 'aseo', 'oficina', 'belleza', 'otro'];

    public const JORNADAS = ['completo', 'medio', 'dias', 'turnos'];

    public const PERIODOS = ['mes', 'quincena', 'semana', 'dia', 'turno', 'hora'];

    public const DIAS_VIGENCIA = 30;

    protected $fillable = [
        'area', 'titulo', 'descripcion', 'requisitos', 'jornada', 'salario', 'periodo_pago', 'empresa',
        'lugar', 'barrio', 'vacantes', 'contacto_nombre', 'contacto_telefono', 'activa',
    ];

    protected $attributes = ['activa' => true, 'vacantes' => 1];

    protected function casts(): array
    {
        return [
            'salario' => 'integer',
            'vacantes' => 'integer',
            'activa' => 'boolean',
            'publicada_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        // Sus 30 días empiezan al publicarla.
        static::creating(fn (Empleo $e) => $e->publicada_at ??= now());
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function negocio(): BelongsTo
    {
        return $this->belongsTo(Negocio::class);
    }

    /** Quienes tocaron «Me postulo». */
    public function postulaciones(): HasMany
    {
        return $this->hasMany(EmpleoPostulacion::class);
    }

    /**
     * Las que ve quien busca trabajo: activas, sin vencer, de una cuenta
     * activa y, si son de un negocio, que no esté archivado.
     */
    public function scopePublicadas(Builder $q): Builder
    {
        return $q->where('empleos.activa', true)
            ->where('empleos.publicada_at', '>=', now()->subDays(self::DIAS_VIGENCIA))
            ->whereHas('user', fn ($u) => $u->whereNull('suspendido_at')->whereNull('eliminado_at'))
            ->where(fn ($w) => $w->whereNull('empleos.negocio_id')
                ->orWhereHas('negocio', fn ($n) => $n->whereNull('archivado_at')));
    }

    /** Hasta cuándo se ve (sin renovarla). */
    public function venceEl(): ?CarbonInterface
    {
        return $this->publicada_at?->copy()->addDays(self::DIAS_VIGENCIA);
    }

    public function vencida(): bool
    {
        return (bool) $this->venceEl()?->isPast();
    }

    /** Vuelve a contar sus 30 días desde hoy. */
    public function renovar(): void
    {
        $this->publicada_at = now();
    }

    public function textoBusqueda(): string
    {
        $area = match ($this->area) {
            'ventas' => 'ventas vendedor vendedora mostrador cajero cajera almacen tienda asesor comercial',
            'cocina' => 'cocina cocinero cocinera auxiliar mesero mesera restaurante comidas parrilla',
            'domicilios' => 'domicilios domiciliario mensajero repartidor moto entregas',
            'oficios' => 'oficios taller mecanico latoneria pintura construccion obra ayudante soldador electricista',
            'aseo' => 'aseo limpieza servicios generales empleada domestica oficios varios',
            'oficina' => 'oficina administrativo secretaria recepcionista contador sistemas',
            'belleza' => 'belleza peluqueria barberia manicurista estilista unas',
            default => '',
        };

        return Busqueda::indexar($this->titulo, [$area, $this->empresa, $this->barrio, $this->lugar, $this->descripcion]);
    }
}
