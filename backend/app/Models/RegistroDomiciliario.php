<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;

/**
 * Lo que manda un cliente para ser domiciliario: la placa y las fotos de su
 * vehículo, la de su cara y la de su cédula. El rol 'domiciliario' (lo que
 * de verdad deja repartir) se le da solo cuando el administrador lo aprueba:
 * ver Support\AprobacionDomiciliarios.
 */
class RegistroDomiciliario extends Model
{
    protected $table = 'registros_domiciliario';

    /** Las fotos obligatorias (columna foto_{clave}) y su nombre. */
    public const FOTOS = [
        'persona' => 'Cara',
        'placa' => 'Placa',
        'frente' => 'Vehículo por el frente',
        'lado' => 'Vehículo por un lado',
        'atras' => 'Vehículo por detrás',
        'cedula_frente' => 'Cédula por delante',
        'cedula_atras' => 'Cédula por detrás',
    ];

    protected $fillable = ['placa'];

    protected function casts(): array
    {
        return ['aprobado_at' => 'datetime', 'rechazado_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** Esperan que el administrador los mire. */
    public function scopePorRevisar(Builder $q): Builder
    {
        return $q->whereNull('aprobado_at')->whereNull('rechazado_at')
            ->whereHas('user', fn ($u) => $u->whereNull('eliminado_at'));
    }

    /** pendiente | rechazado | aprobado */
    public function estado(): string
    {
        return match (true) {
            $this->aprobado_at !== null => 'aprobado',
            $this->rechazado_at !== null => 'rechazado',
            default => 'pendiente',
        };
    }

    /**
     * Enlace firmado y temporal a una foto. Son datos personales: no tienen
     * dirección pública. Dura fijo todo el día para no descargarla en cada
     * refresco, y cambia (`v`) cuando se sube otra.
     */
    public function urlFoto(string $tipo): string
    {
        return URL::temporarySignedRoute('domiciliarios.foto', today()->addDays(2), [
            'registro' => $this->id, 'tipo' => $tipo, 'v' => substr(md5($this->{'foto_'.$tipo}), 0, 8),
        ], absolute: false);
    }

    /** @return list<string> Rutas de sus fotos en el disco privado. */
    public function rutasFotos(): array
    {
        return array_values(array_filter(array_map(fn (string $f) => $this->{'foto_'.$f}, array_keys(self::FOTOS))));
    }

    /** Borra el registro y, cuando el cambio queda firme, sus fotos. */
    public function borrarConFotos(): void
    {
        $rutas = $this->rutasFotos();
        $this->delete();
        $this->getConnection()->afterCommit(fn () => Storage::disk('local')->delete($rutas));
    }
}
