<?php

namespace App\Support;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

/**
 * Entiende direcciones escritas como las escribe la gente («Calle 15 # 10-20»,
 * «cra 10 con cll 15», «kr 10 no. 15-30») y dice en qué punto del mapa quedan.
 *
 * Las calles salen de OpenStreetMap y están guardadas en el proyecto
 * (resources/mapa/calles.json, lo hace `vitrina:calles-del-mapa`): no se le
 * pregunta a ningún servicio de afuera. OpenStreetMap no trae el número de las
 * casas, así que se calcula como en la placa: en «Calle 15 # 10-20» la casa
 * queda en la Calle 15, a 20 metros de la Carrera 10 hacia la 11.
 */
class Direcciones
{
    public const BASE = 'Maicao';

    /** Dos calles que terminan a menos de esto se toman como que se cruzan. */
    private const CRUCE_M = 40;

    /** Si la calle no llega hasta la otra, sirve el punto que le quede más cerca. */
    private const CASI_M = 600;

    /** Dos sitios con el mismo nombre a más de esto son dos sucursales, no el mismo repetido. */
    private const SUCURSAL_KM = 0.4;

    /** Más lejos que esto del centro de un municipio, no se está en él. */
    private const CERCA_KM = 12;

    private const TIPOS = [
        'calle' => 'calle|clle|cll|cl|c',
        'carrera' => 'carreras?|crra|cra|cr|krra|kra|kr|k',
        'diagonal' => 'diagonal|diag|dg',
        'transversal' => 'transversal|transv|trans|tv',
    ];

    private const NUMERO = '(\d{1,3})(?:\s*([a-h])(?![a-z]))?(?:\s*(bis)\b)?(?:\s*(sur|este|norte|oeste)\b)?';

    /** Cómo se le dice a cada tipo de sitio: «restaurante oriental» encuentra «El Oriental». */
    private const COMO_SE_LLAMAN = [
        'restaurant' => 'restaurante', 'fast_food' => 'restaurante comida rapida', 'pharmacy' => 'farmacia drogueria', 'hotel' => 'hotel', 'lodging' => 'hotel',
        'school' => 'colegio escuela', 'university' => 'universidad', 'worship' => 'iglesia', 'hospital' => 'hospital', 'clinic' => 'clinica',
        'supermarket' => 'supermercado', 'bank' => 'banco', 'park' => 'parque', 'gym' => 'gimnasio', 'hardware' => 'ferreteria',
        'fuel' => 'gasolinera bomba estacion gasolina', 'cafe' => 'cafeteria', 'bakery' => 'panaderia', 'bar' => 'bar',
    ];

    private static ?array $mapa = null;

    private static ?array $sitios = null;

    public static function archivo(): string
    {
        return resource_path('mapa/calles.json');
    }

    /** «Carrera 10A Bis Este» → «carrera 10 a bis este»; null si no es una calle con número. */
    public static function clave(string $nombre): ?string
    {
        if (! preg_match('/^(?:'.self::tipos().')\.?\s*'.self::NUMERO.'$/', self::limpiar($nombre), $m, PREG_UNMATCHED_AS_NULL)) {
            return null;
        }

        return self::unir(self::via($m));
    }

    /**
     * El punto de la dirección escrita, o null si no es una dirección o no se
     * conoce esa calle. `aproximado`: hay que mover el pin hasta la puerta.
     *
     * @param  array{lat: float, lng: float}|null  $cerca  Lo que se está mirando: en Riohacha, «Calle 15» es la de allá.
     * @return array{nombre: string, municipio: string, lat: float, lng: float, aproximado: bool, cruce: bool}|null
     */
    public static function ubicar(string $texto, ?array $cerca = null, bool $soloBase = false): ?array
    {
        $leida = self::leer($texto);
        if (! $leida) {
            return null;
        }
        $municipio = self::nombrado($texto) ?? self::ciudadDe($cerca) ?? self::BASE;
        if ($soloBase && $municipio !== self::BASE) {
            return null;
        }
        $vias = self::mapa()[$municipio]['vias'];
        $via = $leida['via'];
        $tramos = $vias[self::unir($via)] ?? null;
        $aproximado = false;
        if (! $tramos) {
            // «Calle 15 Z» no está en el mapa, la 15 sí.
            $tramos = $vias[self::unir(['letra' => null, 'bis' => null] + $via)] ?? null;
            $aproximado = true;
        }
        if (! $tramos) {
            return null;
        }
        $resultado = fn (string $nombre, array $p, bool $aprox, bool $cruce) => [
            'nombre' => $nombre, 'municipio' => $municipio,
            'lat' => round($p[0], 6), 'lng' => round($p[1], 6), 'aproximado' => $aprox, 'cruce' => $cruce,
        ];

        if ($leida['cruce']) {
            [$punto, $exacto] = self::cruce($vias, $tramos, $leida['cruce']);
            if ($punto) {
                if ($leida['metros'] && $exacto) {
                    $punto = self::avanzar($vias, $tramos, $leida['cruce'], $punto, $leida['metros']);
                }

                return $resultado(self::escribir($leida), $punto, $aproximado || ! $exacto, true);
            }
        }

        // Solo la calle: la mitad de su tramo más largo.
        usort($tramos, fn ($a, $b) => count($b) <=> count($a));

        return $resultado(self::nombreVia($via), $tramos[0][intdiv(count($tramos[0]), 2)], true, false);
    }

    /**
     * Los sitios con nombre (colegios, iglesias, restaurantes…), primero los de
     * donde se está mirando. Salen de OpenStreetMap y de Overture Maps
     * (resources/mapa/lugares.json, lo hace scripts/lugares-del-mapa.py); el
     * punto de los segundos puede fallar por una cuadra: van como `aproximado`.
     *
     * @return Collection<int, array{nombre: string, tipo: string, municipio: string, lat: float, lng: float, direccion: string, aproximado: bool, busqueda: string}>
     */
    public static function sitios(?array $cerca = null, bool $soloBase = false): Collection
    {
        $aqui = $soloBase ? self::BASE : (self::ciudadDe($cerca) ?? self::BASE);
        $sitios = self::todosLosSitios();

        return collect($sitios[$aqui] ?? [])->concat($soloBase ? [] : collect($sitios)->except($aqui)->flatten(1));
    }

    /** Ya preparados para buscar: normalizar miles de nombres en cada letra escrita sería lento. */
    private static function todosLosSitios(): array
    {
        $archivos = [self::archivo(), resource_path('mapa/lugares.json')];
        $version = implode('-', array_map(fn ($a) => is_file($a) ? filemtime($a) : 0, $archivos));

        return self::$sitios ??= Cache::store('file')->remember("mapa.sitios.4.{$version}", now()->addDays(30), function () use ($archivos) {
            $lugares = is_file($archivos[1]) ? json_decode(file_get_contents($archivos[1]), true)['municipios'] : [];
            $todos = [];
            foreach (self::mapa() as $municipio => $m) {
                $vistos = [];
                foreach ([[$m['sitios'], false], [$lugares[$municipio] ?? [], true]] as [$lista, $aproximado]) {
                    foreach ($lista as $s) {
                        $busqueda = Busqueda::normalizar($s[0].' '.$municipio);
                        // «Hotel Maicao» está en las dos fuentes: queda el primero. Lejos es otra sucursal.
                        $iguales = collect(explode(' ', $busqueda))->unique()->sort()->implode(' ');
                        if (collect($vistos[$iguales] ?? [])->contains(fn (array $v) => TiempoEntrega::km($v[0], $v[1], $s[2], $s[3]) < self::SUCURSAL_KM)) {
                            continue;
                        }
                        $vistos[$iguales][] = [$s[2], $s[3]];
                        $todos[$municipio][] = [
                            'nombre' => $s[0], 'tipo' => $s[1], 'municipio' => $municipio, 'lat' => $s[2], 'lng' => $s[3],
                            'direccion' => $s[4] ?? '', 'aproximado' => $aproximado || $s[1] === 'via',
                            'busqueda' => $busqueda.' '.Busqueda::normalizar(self::comoSeLlama($s[1])),
                        ];
                    }
                }
            }

            return $todos;
        });
    }

    private static function comoSeLlama(string $tipo): string
    {
        $partes = explode('_', $tipo);

        return collect(self::COMO_SE_LLAMAN)
            ->filter(fn ($_, string $clave) => $clave === 'fast_food' ? str_starts_with($tipo, $clave) : in_array($clave, $partes, true))->implode(' ');
    }

    /** @return array{via: array, cruce: ?array, metros: ?int, placa: ?string}|null */
    private static function leer(string $texto): ?array
    {
        $t = self::limpiar($texto);
        $via = '(?:'.self::tipos().')\.?\s*'.self::NUMERO;
        if (! preg_match('/(?<![a-z0-9])'.$via.'/', $t, $m, PREG_UNMATCHED_AS_NULL)) {
            return null;
        }
        $primera = self::via($m);
        $resto = ltrim(substr($t, strpos($t, $m[0]) + strlen($m[0])), ' ,.');
        $cruce = $placa = null;

        if (preg_match('/^(?:(?:#|con|y|entre|esquina|esq)\s*)*'.$via.'/', $resto, $m, PREG_UNMATCHED_AS_NULL)) {
            // Con las dos calles escritas: «Carrera 10 con Calle 15», «Calle 15 Carrera 10 #20».
            $segunda = self::via($m);
            if (self::seCruzan($primera, $segunda)) {
                $cruce = $segunda;
            }
            if (preg_match('/^[\s,.]*#\s*(?:\d+\s*[a-h]?\s*-\s*)?(\d{1,3})\b/', substr($resto, strlen($m[0])), $p)) {
                $placa = $p[1];
            }
        } elseif (preg_match('/^(?:#|con|y|entre|esquina|esq|-)?\s*'.self::NUMERO.'(?:\s*-\s*|\s+)?(\d{1,3})?\b/', $resto, $m, PREG_UNMATCHED_AS_NULL)) {
            // «Calle 15 # 10-20»: el primer número es la carrera; el segundo, los metros.
            $cruce = self::via([null, null, null, null, null, ...array_slice($m, 1)], self::tipoContrario($primera['tipo']));
            $placa = $m[5] ?? null;
        }

        return ['via' => $primera, 'cruce' => $cruce, 'placa' => $placa, 'metros' => $placa === null ? null : (int) $placa];
    }

    /**
     * Donde se cruzan: [punto, exacto]. Si esa calle no llega o no está en el
     * mapa, sirve la más parecida (la 10 por la 10A, o la de al lado).
     */
    private static function cruce(array $vias, array $tramos, array $con): array
    {
        $sinLetra = ['letra' => null, 'bis' => null] + $con;
        $candidatas = [$con, $sinLetra];
        foreach ([1, -1, 2, -2] as $d) {
            $candidatas[] = ['numero' => $con['numero'] + $d] + $sinLetra;
        }
        foreach ($candidatas as $i => $otra) {
            $punto = self::encuentro($tramos, $vias[self::unir($otra)] ?? []);
            if ($punto) {
                return [$punto, $i === 0 || self::unir($otra) === self::unir($con)];
            }
        }

        foreach ([$con, $sinLetra] as $otra) {
            if ($punto = self::encuentro($tramos, $vias[self::unir($otra)] ?? [], self::CASI_M)) {
                return [$punto, false];
            }
        }

        return [null, false];
    }

    /** Desde el cruce, tantos metros hacia la calle que sigue (sin pasarse de la cuadra). */
    private static function avanzar(array $vias, array $tramos, array $con, array $desde, int $metros): array
    {
        foreach ([1, 2] as $d) {
            $siguiente = self::encuentro($tramos, $vias[self::unir(['numero' => $con['numero'] + $d, 'letra' => null, 'bis' => null] + $con)] ?? []);
            $largo = $siguiente ? self::metros($desde, $siguiente) : 0;
            if ($largo > 15 && $largo < 400) {
                $f = min($metros, $largo * 0.9) / $largo;

                return [$desde[0] + ($siguiente[0] - $desde[0]) * $f, $desde[1] + ($siguiente[1] - $desde[1]) * $f];
            }
        }

        return $desde;
    }

    /** El punto donde se tocan (o casi) dos calles, o null si quedan lejos. */
    private static function encuentro(array $unas, array $otras, int $minima = self::CRUCE_M): ?array
    {
        $mejor = null;
        foreach (self::segmentos($unas) as [$a, $b]) {
            foreach (self::segmentos($otras) as [$c, $d]) {
                // Lejos a simple vista: ni se calcula.
                if (abs($a[0] - $c[0]) > 0.02 || abs($a[1] - $c[1]) > 0.02) {
                    continue;
                }
                if ($x = self::interseccion($a, $b, $c, $d)) {
                    return $x;
                }
                foreach ([[$a, $c, $d], [$b, $c, $d], [$c, $a, $b], [$d, $a, $b]] as [$p, $q, $r]) {
                    $pie = self::pie($p, $q, $r);
                    if (($m = self::metros($p, $pie)) <= $minima) {
                        $minima = $m;
                        $mejor = $pie;
                    }
                }
            }
        }

        return $mejor;
    }

    private static function segmentos(array $tramos): array
    {
        $segmentos = [];
        foreach ($tramos as $t) {
            for ($i = 1; $i < count($t); $i++) {
                $segmentos[] = [$t[$i - 1], $t[$i]];
            }
        }

        return $segmentos;
    }

    private static function interseccion(array $a, array $b, array $c, array $d): ?array
    {
        [$ry, $rx, $sy, $sx] = [$b[0] - $a[0], $b[1] - $a[1], $d[0] - $c[0], $d[1] - $c[1]];
        $det = $rx * $sy - $ry * $sx;
        if (abs($det) < 1e-14) {
            return null;
        }
        $t = (($c[1] - $a[1]) * $sy - ($c[0] - $a[0]) * $sx) / $det;
        $u = (($c[1] - $a[1]) * $ry - ($c[0] - $a[0]) * $rx) / $det;

        return $t >= 0 && $t <= 1 && $u >= 0 && $u <= 1 ? [$a[0] + $t * $ry, $a[1] + $t * $rx] : null;
    }

    /** El punto del segmento q-r más cercano a p. */
    private static function pie(array $p, array $q, array $r): array
    {
        [$y, $x] = [$r[0] - $q[0], $r[1] - $q[1]];
        $largo = $y * $y + $x * $x;
        $t = $largo > 0 ? max(0, min(1, (($p[0] - $q[0]) * $y + ($p[1] - $q[1]) * $x) / $largo)) : 0;

        return [$q[0] + $t * $y, $q[1] + $t * $x];
    }

    private static function metros(array $a, array $b): float
    {
        return TiempoEntrega::km($a[0], $a[1], $b[0], $b[1]) * 1000;
    }

    /** El municipio que dice el texto («calle 15 # 10-20, Riohacha»). */
    public static function nombrado(string $texto): ?string
    {
        $t = ' '.self::limpiar($texto).' ';

        return collect(array_keys(self::mapa()))->first(fn (string $m) => str_contains($t, ' '.self::limpiar($m).' '));
    }

    /** El municipio donde está un punto, o null si queda lejos de todos. */
    public static function ciudadDe(?array $punto): ?string
    {
        if (! $punto) {
            return null;
        }
        $km = collect(self::mapa())->map(fn (array $m) => TiempoEntrega::km($m['lat'], $m['lng'], $punto['lat'], $punto['lng']))->sort();

        return $km->first() <= self::CERCA_KM ? $km->keys()->first() : null;
    }

    private static function mapa(): array
    {
        return self::$mapa ??= is_file(self::archivo())
            ? json_decode(file_get_contents(self::archivo()), true)['municipios']
            : [self::BASE => ['lat' => 11.379, 'lng' => -72.242, 'vias' => [], 'sitios' => []]];
    }

    /** Minúsculas, sin tildes, y «No.», «Nº», «núm.» o «número» como «#». */
    private static function limpiar(string $texto): string
    {
        $t = str_replace(['º', '°', '–', '—'], ['o', 'o', '-', '-'], $texto);
        $t = preg_replace('/\s+/', ' ', strtolower(Str::ascii($t)));
        $t = preg_replace('/(?<![a-z])(?:numero|num|nro|no|n)\.?\s*(?=\d)/', '# ', $t);

        // En Riohacha las principales están como «Avenida Calle 15».
        $t = preg_replace('/\b(?:avenida|av)\.? (?=calle|carrera|cl|cr|cra|cll)/', '', $t);

        return trim(str_replace([',', ';'], ' ', $t));
    }

    /** Un grupo por cada tipo de vía, para saber cuál se escribió. */
    private static function tipos(): string
    {
        return implode('|', array_map(fn (string $t) => "({$t})", self::TIPOS));
    }

    /** @param  array  $m  Grupos: los cuatro tipos y luego número, letra, bis y punto cardinal. */
    private static function via(array $m, ?string $tipo = null): array
    {
        foreach (array_keys(self::TIPOS) as $i => $t) {
            $tipo ??= ($m[$i + 1] ?? null) !== null ? $t : null;
        }

        return ['tipo' => $tipo, 'numero' => (int) $m[5], 'letra' => $m[6] ?? null, 'bis' => $m[7] ?? null, 'lado' => $m[8] ?? null];
    }

    private static function unir(array $v): string
    {
        return implode(' ', array_filter([$v['tipo'], (string) $v['numero'], $v['letra'], $v['bis'], $v['lado']], fn ($p) => $p !== null));
    }

    private static function tipoContrario(string $tipo): string
    {
        return in_array($tipo, ['calle', 'diagonal'], true) ? 'carrera' : 'calle';
    }

    private static function seCruzan(array $a, array $b): bool
    {
        return $a['tipo'] !== $b['tipo'];
    }

    private static function numeroVia(array $v): string
    {
        return $v['numero'].strtoupper((string) $v['letra']).($v['bis'] ? ' Bis' : '').($v['lado'] ? ' '.ucfirst($v['lado']) : '');
    }

    private static function nombreVia(array $v): string
    {
        return ucfirst($v['tipo']).' '.self::numeroVia($v);
    }

    private static function escribir(array $leida): string
    {
        return $leida['placa'] !== null
            ? self::nombreVia($leida['via']).' # '.self::numeroVia($leida['cruce']).'-'.$leida['placa']
            : self::nombreVia($leida['via']).' con '.self::nombreVia($leida['cruce']);
    }
}
