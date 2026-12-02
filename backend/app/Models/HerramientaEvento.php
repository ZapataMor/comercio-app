<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Una línea de la hoja de vida de una herramienta: su alta, un
 * mantenimiento, un cambio de estado, a quién se le asignó, una nota o su
 * baja.
 */
class HerramientaEvento extends Model
{
    protected $table = 'herramienta_eventos';

    public const TIPOS = [
        'alta' => 'Llegó al negocio',
        'mantenimiento' => 'Mantenimiento',
        'estado' => 'Cambio de estado',
        'asignacion' => 'Cambio de responsable',
        'nota' => 'Nota',
        'baja' => 'De baja',
    ];

    public const CLASES = [
        'preventivo' => 'Preventivo',
        'correctivo' => 'Correctivo',
        'reparacion' => 'Reparación',
    ];

    public const CLASES_AYUDA = [
        'preventivo' => 'Para que no se dañe: limpieza, lubricación, cambio de carbones o de discos…',
        'correctivo' => 'Ya estaba fallando y se arregló aquí mismo.',
        'reparacion' => 'Se llevó a un taller o técnico de afuera.',
    ];

    protected $fillable = ['user_id', 'tipo', 'fecha', 'clase', 'descripcion', 'costo', 'hecho_por', 'estado_antes', 'estado_despues'];

    protected function casts(): array
    {
        return ['fecha' => 'date', 'costo' => 'integer'];
    }

    public function herramienta(): BelongsTo
    {
        return $this->belongsTo(Herramienta::class);
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /** «Mantenimiento preventivo», «Reparación», «Pasó a «Dañada»», «Llegó al negocio». */
    public function titulo(): string
    {
        return match ($this->tipo) {
            'mantenimiento' => $this->clase === 'reparacion' ? 'Reparación' : 'Mantenimiento '.mb_strtolower(self::CLASES[$this->clase] ?? ''),
            'estado' => 'Pasó a «'.(Herramienta::ESTADOS[$this->estado_despues] ?? $this->estado_despues).'»',
            default => self::TIPOS[$this->tipo] ?? $this->tipo,
        };
    }

    /** Ícono corto de la línea de tiempo. */
    public function signo(): string
    {
        return ['alta' => '+', 'mantenimiento' => '⚙', 'estado' => '↻', 'asignacion' => '→', 'nota' => '✎', 'baja' => '✕'][$this->tipo] ?? '·';
    }
}
