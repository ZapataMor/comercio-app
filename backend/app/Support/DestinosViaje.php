<?php

namespace App\Support;

use App\Models\Barrio;
use App\Models\Negocio;
use App\Models\User;
use App\Models\Viaje;
use Illuminate\Support\Collection;

/**
 * Los destinos de Transporte que se eligen con un toque, sin mover el mapa:
 * mi casa, a dónde fui las últimas veces y los sitios conocidos de Maicao
 * (los pone el administrador). Y la búsqueda por nombre: sitios, barrios y negocios.
 *
 * Cada destino es {nombre, detalle, icono, lat, lng}; los de otro municipio
 * llevan además `municipio`: la app pregunta a qué parte va.
 */
class DestinosViaje
{
    /** A menos de esto dos destinos son el mismo sitio. */
    private const MISMO_SITIO_KM = 0.1;

    /** Lo que va escrito cuando el destino se marcó en el mapa sin ponerle nombre. */
    public const SIN_NOMBRE = 'Punto en el mapa';

    public static function lugares(): Collection
    {
        return collect(AjustesTransporte::lugares())->map(fn (array $l) => self::destino($l['nombre'], $l['detalle'] ?? null, $l['icono'], $l['lat'], $l['lng']));
    }

    /** Los pueblos cercanos (ninguno si el administrador apagó esos viajes). */
    public static function municipios(): Collection
    {
        return collect(AjustesTransporte::municipios() ? config('viajes.municipios') : [])
            ->map(fn (array $m) => self::destino($m['nombre'], null, 'bus', $m['lat'], $m['lng']) + ['municipio' => true]);
    }

    /**
     * La dirección principal del cliente, si tiene su punto en el mapa. Al
     * conductor se le dice el barrio, no la dirección: ya tiene el punto.
     */
    public static function casa(User $yo): ?array
    {
        $d = $yo->clienteDirecciones()->whereNotNull('lat')->whereNotNull('lng')->orderByDesc('es_principal')->latest('id')->first();

        return $d ? self::destino('Mi casa', $d->barrio ?: null, 'casa', $d->lat, $d->lng) : null;
    }

    /** Los últimos sitios a los que fue, sin repetir los que ya tienen botón. */
    public static function recientes(User $yo, int $cuantos = 3): Collection
    {
        $vistos = self::lugares()->push(self::casa($yo))->filter()->values();
        $recientes = collect();

        $viajes = Viaje::where('pasajero_id', $yo->id)->where('estado', 'terminado')
            ->where('destino_texto', '!=', self::SIN_NOMBRE)
            ->latest('id')->limit(20)->get(['id', 'destino_texto', 'destino_lat', 'destino_lng']);
        foreach ($viajes as $v) {
            if ($recientes->count() === $cuantos) {
                break;
            }
            if ($vistos->contains(fn ($x) => TiempoEntrega::km($x['lat'], $x['lng'], $v->destino_lat, $v->destino_lng) < self::MISMO_SITIO_KM)) {
                continue;
            }
            $destino = self::destino($v->destino_texto, null, 'reloj', $v->destino_lat, $v->destino_lng);
            $recientes->push($destino);
            $vistos->push($destino);
        }

        return $recientes;
    }

    /** Sitios conocidos, barrios y negocios que se llaman así. */
    public static function buscar(string $texto, int $cuantos = 12): Collection
    {
        // Un sitio o un barrio puede no estar en el vocabulario del catálogo:
        // se compara cada palabra escrita, sin corregirla.
        $escritas = array_filter(explode(' ', Busqueda::normalizar($texto)));
        // «al barrio El Carmen» busca «Carmen»; «el» solo, se busca tal cual.
        $relleno = explode(' ', Busqueda::normalizar('voy para el la los las al a de del en barrio'));
        $palabras = array_map(fn ($p) => [$p], array_values(array_diff($escritas, $relleno) ?: $escritas));
        if ($palabras === []) {
            return collect();
        }
        $seLlama = fn (string $nombre) => Busqueda::coincide(Busqueda::normalizar($nombre), $palabras);

        $lugares = self::lugares()->concat(self::municipios())->filter(fn ($l) => $seLlama($l['nombre'].' '.$l['detalle']));

        $barrios = Barrio::aprobados()->orderBy('nombre')->pluck('nombre')
            ->filter($seLlama)->take(6)
            ->map(function (string $nombre) {
                $centro = Barrio::centro($nombre);

                return $centro ? self::destino($nombre, 'Barrio', 'ubicacion', $centro['lat'], $centro['lng']) : null;
            })->filter();

        $negocios = Busqueda::contieneTodos(
            Negocio::query()->publicos()->whereNotNull('lat')->whereNotNull('lng'),
            'negocios.busqueda',
            Busqueda::terminos($texto),
        )->orderBy('nombre')->limit($cuantos)->get()
            ->map(fn (Negocio $n) => self::destino($n->nombre, implode(', ', array_filter([$n->direccion, $n->barrio])) ?: null, 'tienda', $n->lat, $n->lng));

        return $lugares->concat($barrios)->concat($negocios)->take($cuantos)->values();
    }

    private static function destino(string $nombre, ?string $detalle, string $icono, mixed $lat, mixed $lng): array
    {
        return ['nombre' => $nombre, 'detalle' => $detalle, 'icono' => $icono, 'lat' => (float) $lat, 'lng' => (float) $lng];
    }
}
