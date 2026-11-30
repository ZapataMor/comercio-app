<?php

namespace App\Models;

use App\Gestion\Llegadas;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * La llegada (y la salida) de un trabajador un día. Las reglas están en
 * App\Gestion\Llegadas.
 */
class Llegada extends Model
{
    protected $fillable = ['user_id', 'sede_id', 'fecha', 'entrada_at', 'salida_at', 'salida_origen', 'entrada_esperada', 'salida_esperada', 'origen'];

    protected function casts(): array
    {
        return [
            'fecha' => 'date',
            'entrada_at' => 'datetime',
            'salida_at' => 'datetime',
        ];
    }

    public function negocio(): BelongsTo
    {
        return $this->belongsTo(Negocio::class);
    }

    public function trabajador(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function sede(): BelongsTo
    {
        return $this->belongsTo(Sede::class);
    }

    /** Historial de correcciones, el más reciente primero. */
    public function cambios(): HasMany
    {
        return $this->hasMany(LlegadaCambio::class)->latest('id');
    }

    /** {"entrada": "07:24", "salida": "17:30"|null}: lo que se guarda en el historial. @return array<string, ?string> */
    public function horas(): array
    {
        return ['entrada' => $this->entrada_at->format('H:i'), 'salida' => $this->salida_at?->format('H:i')];
    }

    /**
     * Desde cuándo cuentan sus horas: la hora a la que lo esperaban si llegó
     * antes (el tiempo antes de su hora es cosa suya), o la hora a la que llegó.
     */
    public function cuentaDesde(): Carbon
    {
        $entrada = Carbon::instance($this->entrada_at);
        if (! $this->entrada_esperada) {
            return $entrada;
        }
        $esperada = $this->fecha->copy()->setTimeFromTimeString($this->entrada_esperada);

        return $esperada->gt($entrada) ? $esperada : $entrada;
    }

    /** Horas trabajadas (con un decimal) de su hora de entrada a la salida. Null sin salida. */
    public function horasTrabajadas(): ?float
    {
        if (! $this->salida_at) {
            return null;
        }
        $desde = $this->cuentaDesde();

        return $this->salida_at->lte($desde) ? 0.0 : round($desde->diffInMinutes($this->salida_at) / 60, 1);
    }

    /**
     * Minutos que llegó tarde según su horario, contando la tolerancia
     * (0 = a tiempo). Null si ese día no tenía hora de entrada.
     */
    public function minutosTarde(): ?int
    {
        if (! $this->entrada_esperada) {
            return null;
        }
        $esperada = $this->fecha->copy()->setTimeFromTimeString($this->entrada_esperada);
        $tarde = (int) floor($esperada->diffInMinutes($this->entrada_at, false));

        return $tarde > Llegadas::TOLERANCIA_MINUTOS ? $tarde : 0;
    }
}
