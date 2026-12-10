<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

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

    protected $fillable = [
        'cliente_nombre', 'cliente_telefono', 'titulo', 'descripcion', 'medidas',
        'lineas', 'entrega_estimada', 'valida_hasta', 'notas',
    ];

    protected $attributes = ['estado' => 'borrador', 'lineas' => '[]'];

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
}
