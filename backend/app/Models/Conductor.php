<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\URL;

/**
 * Quien lleva pasajeros en Transporte: su vehículo, sus fotos y si está «en
 * línea» (recibe solicitudes). Cualquier persona con cuenta y celular puede
 * pedirlo; sigue siendo cliente. Solo trabaja cuando el administrador lo
 * aprueba (ver Support\AprobacionConductores). Su posición es la de
 * users.ubicacion_*.
 */
class Conductor extends Model
{
    protected $table = 'conductores';

    /** «carga» es el camión (o la camioneta) de acarreos. */
    public const VEHICULOS = ['moto', 'motocarro', 'taxi', 'carro', 'carga'];

    public const NOMBRES = ['moto' => 'Moto', 'motocarro' => 'Motocarro', 'taxi' => 'Taxi', 'carro' => 'Carro', 'carga' => 'Camión'];

    /** Las dos fotos obligatorias: persona (la cara) y vehiculo. */
    public const FOTOS = ['persona', 'vehiculo'];

    protected $fillable = ['vehiculo', 'marca', 'color', 'placa', 'en_linea'];

    protected $attributes = ['en_linea' => false];

    protected function casts(): array
    {
        return ['en_linea' => 'boolean', 'aprobado_at' => 'datetime', 'rechazado_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** Con sus fotos y esperando al administrador. */
    public function scopePorRevisar(Builder $q): Builder
    {
        return $q->whereNull('conductores.aprobado_at')->whereNull('conductores.rechazado_at')
            ->whereNotNull('foto_persona')->whereNotNull('foto_vehiculo')
            ->whereHas('user', fn ($u) => $u->whereNull('eliminado_at'));
    }

    public function aprobado(): bool
    {
        return $this->aprobado_at !== null;
    }

    public function tieneFotos(): bool
    {
        return $this->foto_persona !== null && $this->foto_vehiculo !== null;
    }

    /** incompleto (le faltan fotos) | pendiente | rechazado | aprobado */
    public function estadoRevision(): string
    {
        return match (true) {
            $this->aprobado() => 'aprobado',
            $this->rechazado_at !== null => 'rechazado',
            ! $this->tieneFotos() => 'incompleto',
            default => 'pendiente',
        };
    }

    /**
     * Enlace temporal a una de sus fotos ('persona' o 'vehiculo'), o null. Son
     * datos personales: no hay una dirección pública. Vence al final del día
     * siguiente; dura fijo todo el día para que la app no la descargue en cada
     * refresco, y cambia (`v`) cuando el conductor sube otra.
     */
    public function urlFoto(string $tipo): ?string
    {
        $ruta = $this->{'foto_'.$tipo};

        return $ruta === null ? null : URL::temporarySignedRoute('conductores.foto', today()->addDays(2), [
            'conductor' => $this->id, 'tipo' => $tipo, 'v' => substr(md5($ruta), 0, 8),
        ], absolute: false);
    }

    /** «AKT 125 negra · ABC12D». */
    public function descripcion(): string
    {
        return trim($this->marca.' '.mb_strtolower($this->color)).' · '.$this->placa;
    }
}
