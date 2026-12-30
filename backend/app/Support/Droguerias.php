<?php

namespace App\Support;

use App\Models\TipoNegocio;
use App\Models\TipoProducto;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Str;

/**
 * Todo lo de droguerías (la consulta «¿Te sientes mal?», las fórmulas, las
 * droguerías y los medicamentos), apagado desde el 2026-12-28.
 *
 * Google Play solo publica apps con funciones médicas desde una cuenta de
 * organización, y la de Vitrina es personal. Encenderlo (VITRINA_DROGUERIAS)
 * con la app publicada así incumple sus políticas: primero la cuenta de
 * organización, la declaración de salud y una versión nueva de la app.
 *
 * Nada se borra: lo guardado vuelve a verse al encenderlo. El dueño sigue
 * viendo su negocio y sus productos en su panel.
 */
class Droguerias
{
    public const SLUG_MEDICAMENTO = 'medicamento';

    public const MENSAJE = 'Por ahora Vitrina no publica droguerías ni medicamentos.';

    /** Palabras del slug de un tipo de negocio o de una categoría de este ramo. */
    private const PALABRAS = ['drogueria', 'farmacia', 'botica', 'medicamento', 'medicina'];

    public static function activas(): bool
    {
        return (bool) config('vitrina.droguerias');
    }

    /** ¿Este nombre de tipo o categoría es de droguería y está apagado? */
    public static function oculto(?string $nombre): bool
    {
        return ! self::activas() && Str::contains(Str::slug((string) $nombre), self::PALABRAS);
    }

    /** Deja por fuera los negocios que sean droguería (por alguno de sus tipos). */
    public static function sinNegocios(Builder $query, string $tabla = 'negocios'): Builder
    {
        return self::activas() ? $query : $query->whereNotIn($tabla.'.id', fn ($q) => $q
            ->select('negocio_tipo_negocio.negocio_id')->from('negocio_tipo_negocio')
            ->whereIn('negocio_tipo_negocio.tipo_negocio_id', self::idsTipos()));
    }

    /** @return list<int> */
    private static function idsTipos(): array
    {
        return TipoNegocio::query()
            ->where(function ($q) {
                foreach (self::PALABRAS as $palabra) {
                    $q->orWhere('slug', 'like', '%'.$palabra.'%');
                }
            })->pluck('id')->all();
    }

    /** Id del tipo de producto Medicamento si está apagado (null = no hay nada que ocultar). */
    public static function tipoOculto(): ?int
    {
        return self::activas() ? null : TipoProducto::where('slug', self::SLUG_MEDICAMENTO)->value('id');
    }
}
