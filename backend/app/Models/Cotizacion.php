<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Una cotización de «Pedidos a la medida». Reglas para crearla y cambiarla en
 * App\Gestion\Cotizaciones; aquí solo lo que se lee de ella.
 */
class Cotizacion extends Model
{
    protected $table = 'cotizaciones';

    public const ESTADOS = [
        'borrador' => 'Borrador',
        'enviada' => 'Enviada',
        'aprobada' => 'Aprobada',
        'rechazada' => 'Rechazada',
        'vencida' => 'Vencida',
    ];

    /** Lo que pasa con el trabajo después de aprobada (App\Gestion\Trabajos). */
    public const TRABAJO = [
        'por_empezar' => 'Por empezar',
        'en_produccion' => 'En producción',
        'listo' => 'Listo para entregar',
        'entregado' => 'Entregado',
    ];

    public const PRIORIDADES = ['urgente' => 'Urgente', 'alta' => 'Alta', 'normal' => 'Normal'];

    protected $fillable = [
        'cliente_nombre', 'cliente_telefono', 'titulo', 'descripcion', 'medidas',
        'lineas', 'entrega_estimada', 'valida_hasta', 'notas', 'garantia_meses',
    ];

    /** Cuántos meses de garantía se pueden ofrecer. */
    public const MAX_GARANTIA_MESES = 60;

    protected $attributes = ['estado' => 'borrador', 'lineas' => '[]', 'garantia_meses' => 12];

    protected function casts(): array
    {
        return [
            'fotos' => 'array',
            'lineas' => 'array',
            'total' => 'integer',
            'numero' => 'integer',
            'entrega_estimada' => 'date',
            'valida_hasta' => 'date',
            'enviada_at' => 'datetime',
            'aprobada_at' => 'datetime',
            'rechazada_at' => 'datetime',
            'empezado_at' => 'datetime',
            'listo_at' => 'datetime',
            'entregado_at' => 'datetime',
            'garantia_meses' => 'integer',
            'garantia_hasta' => 'date',
        ];
    }

    public function negocio(): BelongsTo
    {
        return $this->belongsTo(Negocio::class);
    }

    public function autor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'creada_por');
    }

    /** Reclamos de garantía de este trabajo. */
    public function reclamos(): HasMany
    {
        return $this->hasMany(ReclamoGarantia::class);
    }

    /** Lo que se mandó a hacer en Inventario y producción para este trabajo. */
    public function producciones(): HasMany
    {
        return $this->hasMany(Produccion::class);
    }

    /** COT-0007 */
    public function codigo(): string
    {
        return 'COT-'.str_pad((string) $this->numero, 4, '0', STR_PAD_LEFT);
    }

    /** El estado que se muestra: una enviada cuya validez ya pasó sale «vencida». */
    public function estadoActual(): string
    {
        return $this->estado === 'enviada' && $this->valida_hasta && $this->valida_hasta->lt(today()) ? 'vencida' : $this->estado;
    }

    public function estadoTexto(): string
    {
        return self::ESTADOS[$this->estadoActual()] ?? $this->estadoActual();
    }

    public function estadoChip(): string
    {
        return match ($this->estadoActual()) {
            'aprobada' => 'chip-exito',
            'rechazada', 'vencida' => 'chip-peligro',
            'enviada' => 'chip-acento',
            default => '',
        };
    }

    /** Se puede cambiar mientras el cliente no haya respondido. */
    public function editable(): bool
    {
        return in_array($this->estado, ['borrador', 'enviada'], true);
    }

    /** Filtra por el estado que se muestra (vencida incluida). */
    public function scopeEnEstado(Builder $query, string $estado): Builder
    {
        $hoy = today()->toDateString();

        return match ($estado) {
            'vencida' => $query->where('estado', 'enviada')->whereNotNull('valida_hasta')->whereDate('valida_hasta', '<', $hoy),
            'enviada' => $query->where('estado', 'enviada')->where(fn ($q) => $q->whereNull('valida_hasta')->orWhereDate('valida_hasta', '>=', $hoy)),
            default => $query->where('estado', $estado),
        };
    }

    /** @return list<array{descripcion: string, cantidad: float, precio: int, subtotal: int}> */
    public function lineasConSubtotal(): array
    {
        return array_map(fn ($l) => [
            'descripcion' => (string) ($l['descripcion'] ?? ''),
            'cantidad' => (float) ($l['cantidad'] ?? 1),
            'precio' => (int) ($l['precio'] ?? 0),
            'subtotal' => (int) round((float) ($l['cantidad'] ?? 1) * (int) ($l['precio'] ?? 0)),
        ], array_values(array_filter((array) $this->lineas, 'is_array')));
    }

    // ------------------------------------------------------------ Trabajo

    public function trabajoTexto(): string
    {
        return self::TRABAJO[$this->trabajo_estado] ?? '';
    }

    public function trabajoChip(): string
    {
        return match ($this->trabajo_estado) {
            'en_produccion' => 'chip-acento',
            'listo', 'entregado' => 'chip-exito',
            default => '',
        };
    }

    public function prioridadChip(): string
    {
        return match ($this->prioridad) {
            'urgente' => 'chip-peligro',
            'alta' => 'chip-acento',
            default => '',
        };
    }

    /** Días de atraso (0 si va a tiempo, ya se entregó o no tiene fecha). */
    public function diasAtraso(): int
    {
        if ($this->trabajo_estado === null || $this->trabajo_estado === 'entregado' || ! $this->entrega_estimada || $this->entrega_estimada->gte(today())) {
            return 0;
        }

        return (int) $this->entrega_estimada->diffInDays(today());
    }

    /** ¿Sigue cubierto por la garantía en esa fecha (hoy si no se dice)? */
    public function enGarantia($fecha = null): bool
    {
        return $this->garantia_hasta !== null && $this->garantia_hasta->gte(($fecha ?? today())->copy()->startOfDay());
    }

    /** «12 meses», «1 mes» o «Sin garantía». */
    public function garantiaTexto(): string
    {
        $m = (int) $this->garantia_meses;

        return $m === 0 ? 'Sin garantía' : $m.' '.($m === 1 ? 'mes' : 'meses');
    }

    /** Las que esperan respuesta del cliente (borrador o enviada). */
    public function scopeEditables(Builder $query): Builder
    {
        return $query->whereIn('estado', ['borrador', 'enviada']);
    }

    /** Trabajos sin entregar (aprobados). */
    public function scopeTrabajosAbiertos(Builder $query): Builder
    {
        return $query->whereIn('trabajo_estado', ['por_empezar', 'en_produccion', 'listo']);
    }

    /** Trabajos sin entregar cuya fecha de entrega ya pasó. */
    public function scopeAtrasados(Builder $query): Builder
    {
        return $query->trabajosAbiertos()->whereNotNull('entrega_estimada')->whereDate('entrega_estimada', '<', today()->toDateString());
    }

    /** Primero lo urgente y, dentro de cada prioridad, lo que se entrega antes (sin fecha al final). */
    public function scopeOrdenTrabajos(Builder $query): Builder
    {
        return $query->orderByRaw("CASE prioridad WHEN 'urgente' THEN 0 WHEN 'alta' THEN 1 ELSE 2 END")
            ->orderByRaw('entrega_estimada IS NULL')->orderBy('entrega_estimada')->orderBy('numero');
    }
}
