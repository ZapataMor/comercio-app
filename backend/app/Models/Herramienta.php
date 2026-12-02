<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * Una herramienta física (PUL-03) de un artículo de tipo «herramienta»
 * (Pulidora 4 1/2"), con su hoja de vida: estado, quién la tiene,
 * mantenimientos y todo lo que le ha pasado (App\Gestion\Herramientas).
 *
 * La existencia del artículo es cuántas herramientas no están de baja.
 */
class Herramienta extends Model
{
    public const ESTADOS = [
        'disponible' => 'Disponible',
        'en_uso' => 'En uso',
        'mantenimiento' => 'En mantenimiento',
        'danada' => 'Dañada',
        'baja' => 'De baja',
    ];

    /** Ayuda corta de cada estado para el formulario. */
    public const ESTADOS_AYUDA = [
        'disponible' => 'Guardada y lista para usar.',
        'en_uso' => 'Alguien la está usando o se la llevó a una obra.',
        'mantenimiento' => 'En revisión o en el taller.',
        'danada' => 'No sirve hasta que la reparen.',
        'baja' => 'Ya no es del negocio: se perdió, se vendió o no tiene arreglo. Sale de la existencia y no se puede deshacer.',
    ];

    /** Días antes del mantenimiento en que se avisa que se acerca. */
    public const DIAS_AVISO = 7;

    protected $fillable = [
        'articulo_id', 'codigo', 'serial', 'estado', 'user_id', 'sede_id', 'comprada_el', 'costo',
        'garantia_hasta', 'cada_dias', 'proximo_mantenimiento', 'notas', 'baja_at',
    ];

    protected $attributes = ['estado' => 'disponible'];

    protected function casts(): array
    {
        return [
            'comprada_el' => 'date',
            'garantia_hasta' => 'date',
            'proximo_mantenimiento' => 'date',
            'baja_at' => 'datetime',
            'costo' => 'integer',
            'cada_dias' => 'integer',
        ];
    }

    public function negocio(): BelongsTo
    {
        return $this->belongsTo(Negocio::class);
    }

    public function articulo(): BelongsTo
    {
        return $this->belongsTo(InventarioArticulo::class, 'articulo_id');
    }

    /** Quién la tiene a cargo. */
    public function responsable(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function sede(): BelongsTo
    {
        return $this->belongsTo(Sede::class);
    }

    /** Su hoja de vida, lo más reciente primero. */
    public function eventos(): HasMany
    {
        return $this->hasMany(HerramientaEvento::class)->orderByDesc('fecha')->orderByDesc('id');
    }

    public function mantenimientos(): HasMany
    {
        return $this->hasMany(HerramientaEvento::class)->where('tipo', 'mantenimiento');
    }

    public function deBaja(): bool
    {
        return $this->estado === 'baja';
    }

    public function estadoTexto(): string
    {
        return self::ESTADOS[$this->estado] ?? $this->estado;
    }

    /** Clase del chip del estado. */
    public function estadoChip(): string
    {
        return match ($this->estado) {
            'disponible' => 'chip-exito',
            'en_uso' => 'chip-acento',
            'mantenimiento' => 'chip-aviso',
            'danada' => 'chip-peligro',
            default => '',
        };
    }

    /** vencido | pronto | al_dia | sin_fecha (las de baja no cuentan). */
    public function mantenimiento(?Carbon $hoy = null): string
    {
        $hoy ??= today();
        if ($this->deBaja() || ! $this->proximo_mantenimiento) {
            return 'sin_fecha';
        }

        return match (true) {
            $this->proximo_mantenimiento->lte($hoy) => 'vencido',
            $this->proximo_mantenimiento->lte($hoy->copy()->addDays(self::DIAS_AVISO)) => 'pronto',
            default => 'al_dia',
        };
    }

    /** «Mantenimiento vencido hace 3 días», «Mantenimiento en 5 días», «Próximo mantenimiento: 12 ene 2027». */
    public function mantenimientoTexto(): ?string
    {
        if ($this->deBaja() || ! $this->proximo_mantenimiento) {
            return null;
        }
        $dias = (int) today()->diffInDays($this->proximo_mantenimiento, false);

        return match (true) {
            $dias < 0 => 'Mantenimiento vencido hace '.(-$dias === 1 ? '1 día' : (-$dias).' días'),
            $dias === 0 => 'Mantenimiento para hoy',
            $dias <= self::DIAS_AVISO => 'Mantenimiento en '.($dias === 1 ? '1 día' : $dias.' días'),
            default => 'Próximo mantenimiento: '.$this->proximo_mantenimiento->locale('es')->translatedFormat('j M Y'),
        };
    }

    /** ¿Sigue en garantía? null si no se anotó. */
    public function enGarantia(): ?bool
    {
        return $this->garantia_hasta ? $this->garantia_hasta->gte(today()) : null;
    }

    /** «PUL-03 · Pulidora 4 1/2"» */
    public function nombreCompleto(): string
    {
        return $this->codigo.' · '.($this->articulo?->nombre ?? 'Herramienta');
    }
}
