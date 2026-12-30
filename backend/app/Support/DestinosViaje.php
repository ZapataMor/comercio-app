<?php

namespace App\Support;

use App\Models\Barrio;
use App\Models\LugarReferencia;
use App\Models\Negocio;
use App\Models\User;
use App\Models\Viaje;
use Illuminate\Support\Collection;

/**
 * Los destinos de Transporte que se eligen con un toque, sin mover el mapa:
 * mi casa, a dónde fui las últimas veces y los sitios conocidos de Maicao
 * (los pone el administrador). Y la búsqueda de todos los mapas de la app:
 * direcciones, sitios, barrios y negocios.
 *
 * Cada destino es {nombre, detalle, icono, lat, lng}; los de otro municipio
 * llevan además `municipio`: la app pregunta a qué parte va. Los que se buscan
 * dicen si son una `direccion`, si el punto es `aproximado` (hay que mover el pin),
 * en qué `ciudad` quedan y si es otra (`fuera`): esos van de últimos.
 */
class DestinosViaje
{
    /** A menos de esto dos destinos son el mismo sitio. */
    private const MISMO_SITIO_KM = 0.1;

    /** Un sitio de los mapas abiertos con el mismo nombre de uno conocido, hasta aquí, es ese mismo. */
    private const REPETIDO_KM = 0.4;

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

    /** Dibujo según una parte del tipo de sitio del mapa; los demás, el pin. */
    private const ICONOS_SITIO = [
        'school' => 'maletin', 'university' => 'maletin', 'college' => 'maletin', 'kindergarten' => 'maletin', 'government' => 'maletin',
        'hospital' => 'hospital', 'clinic' => 'hospital', 'pharmacy' => 'hospital', 'doctors' => 'hospital', 'health' => 'hospital',
        'bank' => 'banco', 'bus_station' => 'bus', 'marketplace' => 'carrito', 'supermarket' => 'carrito',
        'restaurant' => 'tienda', 'cafe' => 'tienda', 'fast_food' => 'tienda', 'hotel' => 'cama', 'motel' => 'cama', 'lodging' => 'cama', 'store' => 'tienda', 'shop' => 'tienda', 'food' => 'tienda', 'eatery' => 'tienda',
        'education' => 'maletin', 'learning' => 'maletin', 'financial' => 'banco',
    ];

    /** Palabras con que se busca cada categoría de LugarReferencia. */
    private const COMO_SE_BUSCA = [
        'supermercado' => 'supermercado', 'tienda' => 'tienda', 'salud' => 'farmacia drogueria clinica', 'gasolinera' => 'gasolinera bomba',
        'llanteria' => 'llanteria taller', 'peluqueria' => 'peluqueria barberia', 'comida' => 'restaurante comida', 'ferreteria' => 'ferreteria',
        'banco' => 'banco cajero', 'colegio' => 'colegio escuela', 'transporte' => 'transporte', 'parque' => 'parque cancha', 'iglesia' => 'iglesia', 'otro' => '',
    ];

    private const ICONOS_CATEGORIA = [
        'supermercado' => 'carrito', 'tienda' => 'tienda', 'salud' => 'hospital', 'comida' => 'tienda', 'ferreteria' => 'tienda',
        'banco' => 'banco', 'colegio' => 'maletin', 'transporte' => 'bus',
    ];

    /**
     * Lo que se escribe en el buscador de un mapa: una dirección («Calle 15 #
     * 10-20»), un sitio conocido, un barrio o un negocio.
     *
     * @param  array{lat: float, lng: float}|null  $cerca  Dónde está la persona, o el centro del mapa que mira. Sin él, Maicao.
     */
    public static function buscar(string $texto, int $cuantos = 12, ?array $cerca = null, bool $soloMaicao = false): Collection
    {
        $aqui = Direcciones::ciudadDe($cerca) ?? Direcciones::BASE;
        $d = Direcciones::ubicar($texto, $cerca, $soloMaicao);
        $direccion = $d ? [self::destino(
            $d['nombre'],
            $d['municipio'].($d['cruce'] ? ($d['aproximado'] ? ' · más o menos por aquí' : '') : ' · agrega el número o el cruce'),
            'ubicacion', $d['lat'], $d['lng'],
        ) + ['direccion' => true, 'aproximado' => $d['aproximado']] + self::ciudad($d['municipio'], $aqui)] : [];
        // Con el cruce ya se sabe cuál es: los demás solo estorban.
        if ($d && $d['cruce']) {
            return collect($direccion);
        }

        return collect($direccion)->concat(self::porNombre($texto, $cuantos, $cerca, $soloMaicao, $aqui))->take($cuantos)->values();
    }

    /** @return array{ciudad: ?string, fuera: bool} */
    private static function ciudad(?string $ciudad, string $aqui): array
    {
        return ['ciudad' => $ciudad, 'fuera' => $ciudad !== null && $ciudad !== $aqui];
    }

    /**
     * Sitios conocidos, barrios y negocios que se llaman así: primero los de la
     * ciudad donde se está (o la que se escribió) y luego los más cercanos. De
     * una tienda con varias sucursales salen todas.
     */
    private static function porNombre(string $texto, int $cuantos, ?array $cerca, bool $soloMaicao, string $aqui): Collection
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
        // «aras» y «olímpicas» también son «Ara» y «Olímpica», pero solo la palabra entera («donals» no es «Donaldo»).
        $tiene = fn (string $p, array $suyas) => in_array($p, $suyas, true) || (strlen($p) > 3 && str_ends_with($p, 's') && in_array(substr($p, 0, -1), $suyas, true));
        $coincide = fn (string $busqueda) => collect($palabras)->every(fn (array $p) => $tiene($p[0], explode(' ', $busqueda)) || Busqueda::coincide($busqueda, [$p]));
        $seLlama = fn (string $nombre) => $coincide(Busqueda::normalizar($nombre));

        $lugares = self::lugares()->concat(self::municipios())->filter(fn ($l) => $seLlama($l['nombre'].' '.$l['detalle']));

        $barrios = Barrio::aprobados()->orderBy('nombre')->pluck('nombre')
            ->filter($seLlama)->take(6)
            ->map(function (string $nombre) {
                $centro = Barrio::centro($nombre);

                return $centro ? self::destino($nombre, 'Barrio', 'ubicacion', $centro['lat'], $centro['lng']) + ['aproximado' => true] : null;
            })->filter();

        $negocios = Busqueda::contieneTodos(
            Negocio::query()->publicos()->whereNotNull('lat')->whereNotNull('lng'),
            'negocios.busqueda',
            Busqueda::terminos($texto),
        )->orderBy('nombre')->limit($cuantos)->get()
            ->map(fn (Negocio $n) => self::destino($n->nombre, implode(', ', array_filter([$n->direccion, $n->barrio])) ?: null, 'tienda', $n->lat, $n->lng));

        // Los que agrega el administrador en «Lugares cercanos»: sitios sin cuenta en Vitrina.
        $agregados = LugarReferencia::query()->where('activo', true)->orderBy('nombre')->get()
            ->filter(fn (LugarReferencia $l) => $seLlama($l->nombre.' '.self::COMO_SE_BUSCA[$l->categoria]))
            ->map(fn (LugarReferencia $l) => self::destino($l->nombre, $l->direccion, self::ICONOS_CATEGORIA[$l->categoria] ?? 'ubicacion', $l->lat, $l->lng))
            ->values();

        // Una letra suelta no dice nada («zzzz» suena «s»).
        $dice = collect($palabras)->contains(fn (array $p) => strlen($p[0]) > 1);
        $conocidos = $lugares->concat($agregados)->concat($negocios)
            ->map(fn (array $l) => $l + ['busqueda' => Busqueda::normalizar($l['nombre'])]);
        $sitios = ($dice ? Direcciones::sitios($cerca, $soloMaicao) : collect())
            ->filter(fn (array $s) => $coincide($s['busqueda']))
            // Sin repetir los que puso el administrador ni los negocios de Vitrina.
            ->reject(fn (array $s) => $conocidos->contains(fn ($l) => str_contains($s['busqueda'], $l['busqueda'])
                && TiempoEntrega::km($l['lat'], $l['lng'], $s['lat'], $s['lng']) < self::REPETIDO_KM))
            ->map(fn (array $s) => self::destino($s['nombre'], $s['direccion'] ?: null, self::icono($s['tipo']), $s['lat'], $s['lng'])
                + ($s['aproximado'] ? ['aproximado' => true] : []) + ['ciudad' => $s['municipio'], 'sitio' => true]);

        $primero = Direcciones::nombrado($texto) ?? $aqui;
        $orden = function (array $l) use ($seLlama, $palabras, $tiene, $primero, $cerca) {
            $dice = $l['nombre'].' '.$l['detalle'].' '.$l['ciudad'];
            $suyas = explode(' ', Busqueda::normalizar($dice));
            $afuera = $l['ciudad'] !== null && $l['ciudad'] !== $primero;

            return [
                $afuera ? 1 : 0,
                // Los que se llaman así, los que suenan parecido y los que son de ese tipo.
                collect($palabras)->every(fn (array $p) => $tiene($p[0], $suyas)) ? 0 : ($seLlama($dice) ? 1 : 2),
                // Los del botón de Transporte («Hospital»), antes que el que quede más cerca.
                $cerca && ! isset($l['fijo']) ? TiempoEntrega::km($cerca['lat'], $cerca['lng'], $l['lat'], $l['lng']) : 0,
            ];
        };

        return $lugares->map(fn (array $l) => $l + ['fijo' => true])->concat($barrios)->concat($negocios)->concat($agregados)
            // Al pueblo entero («Riohacha») no hay que decirle en qué ciudad queda.
            ->map(fn (array $l) => $l + ['ciudad' => isset($l['municipio']) ? null : Direcciones::ciudadDe($l)])
            ->concat($sitios)
            ->sortBy($orden)->take($cuantos)->values()
            ->map(function (array $l) use ($aqui) {
                $ciudad = self::ciudad($l['ciudad'], $aqui);
                // De otra ciudad, la ciudad va primero: al final de una dirección larga no se alcanza a leer.
                if ($ciudad['fuera']) {
                    $l['detalle'] = implode(' · ', array_filter([$l['ciudad'], $l['detalle']]));
                } elseif (isset($l['sitio'])) {
                    $l['detalle'] = implode(', ', array_filter([$l['detalle'], $l['ciudad']]));
                }
                unset($l['sitio'], $l['fijo']);

                return array_merge($l, $ciudad);
            });
    }

    private static function icono(string $tipo): string
    {
        foreach (self::ICONOS_SITIO as $parte => $icono) {
            if (str_contains($tipo, $parte)) {
                return $icono;
            }
        }

        return 'ubicacion';
    }

    private static function destino(string $nombre, ?string $detalle, string $icono, mixed $lat, mixed $lng): array
    {
        return ['nombre' => $nombre, 'detalle' => $detalle, 'icono' => $icono, 'lat' => (float) $lat, 'lng' => (float) $lng];
    }
}
