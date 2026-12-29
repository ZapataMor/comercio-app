<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

#[Fillable(['nombre', 'aprobado', 'creado_por'])]
class Barrio extends Model
{
    protected function casts(): array
    {
        return [
            'aprobado' => 'boolean',
        ];
    }

    public function scopeAprobados(Builder $query): Builder
    {
        return $query->where('aprobado', true);
    }

    public function creador(): \Illuminate\Database\Eloquent\Relations\BelongsTo
    {
        return $this->belongsTo(User::class, 'creado_por');
    }

    /** El barrio que se llama igual sin contar mayúsculas ni tildes («san jose» y «San José»). */
    public static function parecido(string $nombre): ?self
    {
        $clave = fn (string $n) => mb_strtolower(Str::ascii(trim($n)));

        return static::all()->first(fn (self $b) => $clave($b->nombre) === $clave($nombre));
    }

    /**
     * Si el barrio escrito por el cliente no existe en el catálogo (comparando
     * sin mayúsculas/minúsculas), lo registra como pendiente de aprobación.
     * El cliente puede pedir con ese nombre; solo entra a la lista pública
     * cuando el administrador lo aprueba.
     */
    public static function registrarSiEsNuevo(string $nombre, ?int $userId = null): void
    {
        $nombre = trim($nombre);
        if ($nombre === '') {
            return;
        }

        $existe = static::whereRaw('LOWER(nombre) = ?', [mb_strtolower($nombre)])->exists();
        if (! $existe) {
            static::create([
                'nombre' => $nombre,
                'aprobado' => false,
                'creado_por' => $userId,
            ]);
        }
    }

    /**
     * Más o menos dónde queda un barrio: el promedio de los negocios y las
     * propiedades publicadas en él que tienen su punto en el mapa. Solo se usan
     * puntos públicos: nunca la casa de un cliente. null si no hay ninguno.
     *
     * @return array{lat: float, lng: float}|null
     */
    public static function centro(string $nombre): ?array
    {
        $nombre = mb_strtolower(trim($nombre));
        $puntos = Negocio::query()
            ->publicos()
            ->whereNotNull('lat')->whereNotNull('lng')
            ->whereRaw('LOWER(barrio) = ?', [$nombre])
            ->get(['lat', 'lng'])
            ->concat(Propiedad::publicadas()->whereRaw('LOWER(barrio) = ?', [$nombre])->get(['lat', 'lng']))
            ->map(fn ($p) => ['lat' => (float) $p->lat, 'lng' => (float) $p->lng])
            ->filter(fn ($p) => $p['lat'] && $p['lng']);

        return $puntos->isEmpty() ? null : ['lat' => round($puntos->avg('lat'), 6), 'lng' => round($puntos->avg('lng'), 6)];
    }
}
