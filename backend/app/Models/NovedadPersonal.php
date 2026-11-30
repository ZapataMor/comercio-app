<?php

namespace App\Models;

use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Permiso, incapacidad o vacaciones de un trabajador: esos días no son falta. */
class NovedadPersonal extends Model
{
    protected $table = 'novedades_personal';

    public const TIPOS = [
        'permiso' => 'Permiso',
        'incapacidad' => 'Incapacidad',
        'vacaciones' => 'Vacaciones',
    ];

    protected $fillable = ['user_id', 'tipo', 'desde', 'hasta', 'nota', 'creada_por'];

    protected function casts(): array
    {
        return [
            'desde' => 'date',
            'hasta' => 'date',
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

    public function creador(): BelongsTo
    {
        return $this->belongsTo(User::class, 'creada_por');
    }

    public function tipoTexto(): string
    {
        return self::TIPOS[$this->tipo] ?? $this->tipo;
    }

    public function cubre(CarbonInterface $dia): bool
    {
        return $dia->betweenIncluded($this->desde, $this->hasta);
    }

    /** «Permiso · 30 nov» o «Vacaciones · 1 al 15 dic». */
    public function resumen(): string
    {
        $f = fn (CarbonInterface $d, string $formato) => $d->copy()->locale('es')->translatedFormat($formato);
        $rango = $this->desde->isSameDay($this->hasta)
            ? $f($this->desde, 'j M')
            : ($this->desde->isSameMonth($this->hasta) ? $this->desde->day.' al '.$f($this->hasta, 'j M') : $f($this->desde, 'j M').' al '.$f($this->hasta, 'j M'));

        return $this->tipoTexto().' · '.$rango;
    }
}
