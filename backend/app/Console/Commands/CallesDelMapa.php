<?php

namespace App\Console\Commands;

use App\Support\Direcciones;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Http;

/**
 * Baja de OpenStreetMap las calles y los sitios con nombre de Maicao y los
 * municipios cercanos, y los guarda en resources/mapa/calles.json. Con ese
 * archivo la app entiende direcciones sin preguntarle a nadie más. Solo hace
 * falta repetirlo cuando el mapa mejore.
 */
class CallesDelMapa extends Command
{
    protected $signature = 'vitrina:calles-del-mapa';

    protected $description = 'Actualiza las calles y los sitios con que la app entiende direcciones (OpenStreetMap)';

    private const SERVIDOR = 'https://overpass-api.de/api/interpreter';

    /** Medio lado del cuadro alrededor del centro de cada municipio (unos 5,5 km). */
    private const LADO = 0.05;

    /** Tipos de OpenStreetMap que no son un sitio a donde alguien va. */
    private const SIN_INTERES = ['parking', 'information', 'bench', 'waste_basket', 'toilets', 'fountain', 'shelter', 'grave_yard'];

    public function handle(): int
    {
        $zonas = collect([['nombre' => 'Maicao', 'lat' => 11.3790, 'lng' => -72.2420]])
            ->concat(collect(config('viajes.municipios'))->whereNotIn('nombre', ['Paraguachón', 'Carraipía']));

        $partes = $zonas->map(function (array $z) {
            $caja = implode(',', [$z['lat'] - self::LADO, $z['lng'] - self::LADO, $z['lat'] + self::LADO, $z['lng'] + self::LADO]);

            return "way[\"highway\"][\"name\"]({$caja});".collect(['amenity', 'shop', 'tourism', 'leisure', 'office'])
                ->map(fn (string $k) => "nwr[\"name\"][\"{$k}\"]({$caja});")->implode('');
        })->implode('');

        $respuesta = Http::asForm()->withUserAgent('VitrinaApp/1.0')->timeout(90)
            ->post(self::SERVIDOR, ['data' => "[out:json][timeout:80];({$partes});out tags geom;"]);
        $elementos = $respuesta->ok() ? $respuesta->json('elements', []) : [];
        if ($elementos === []) {
            $this->error('OpenStreetMap no respondió. Se conserva el archivo que había; intenta de nuevo en un rato.');

            return self::FAILURE;
        }

        $municipios = [];
        foreach ($zonas as $z) {
            $vias = $sitios = $avenidas = [];
            foreach ($elementos as $e) {
                $puntos = $this->puntos($e);
                if ($puntos === [] || abs($puntos[0][0] - $z['lat']) > self::LADO * 1.1 || abs($puntos[0][1] - $z['lng']) > self::LADO * 1.1) {
                    continue;
                }
                $nombre = trim($e['tags']['name']);
                if (isset($e['tags']['highway'])) {
                    $clave = Direcciones::clave($nombre);
                    $clave ? $vias[$clave][] = $puntos : $avenidas[$nombre][] = $puntos;

                    continue;
                }
                $tipo = $e['tags']['amenity'] ?? $e['tags']['shop'] ?? $e['tags']['tourism'] ?? $e['tags']['leisure'] ?? $e['tags']['office'];
                if (in_array($tipo, self::SIN_INTERES, true) || mb_strlen($nombre) < 2) {
                    continue;
                }
                $lats = array_column($puntos, 0);
                $lngs = array_column($puntos, 1);
                // Uno por elemento: con el mismo nombre puede haber varias sucursales (Direcciones quita las repetidas).
                $sitios[$nombre.' '.$e['type'].$e['id']] = [$nombre, $tipo, round((min($lats) + max($lats)) / 2, 5), round((min($lngs) + max($lngs)) / 2, 5)];
            }
            // Las vías con nombre propio («Avenida La Marina») se buscan como un sitio.
            foreach ($avenidas as $nombre => $tramos) {
                if (preg_match('/^(calle|carrera|avenida|diagonal|transversal|v[ií]a)\s+\p{L}{3}/iu', $nombre)) {
                    usort($tramos, fn ($a, $b) => count($b) <=> count($a));
                    $sitios[$nombre] ??= [$nombre, 'via', ...$tramos[0][intdiv(count($tramos[0]), 2)]];
                }
            }
            ksort($vias, SORT_NATURAL);
            ksort($sitios, SORT_NATURAL);
            $municipios[$z['nombre']] = ['lat' => $z['lat'], 'lng' => $z['lng'], 'vias' => $vias, 'sitios' => array_values($sitios)];
            $this->line(sprintf('%s: %d calles, %d sitios', $z['nombre'], count($vias), count($sitios)));
        }

        file_put_contents(Direcciones::archivo(), json_encode([
            'fuente' => '© colaboradores de OpenStreetMap, licencia ODbL (openstreetmap.org/copyright)',
            'municipios' => $municipios,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)."\n");

        return self::SUCCESS;
    }

    /** Los puntos de un elemento, con un metro de precisión. */
    private function puntos(array $e): array
    {
        $crudos = $e['geometry'] ?? (isset($e['lat']) ? [['lat' => $e['lat'], 'lon' => $e['lon']]]
            : (isset($e['bounds']) ? [['lat' => $e['bounds']['minlat'], 'lon' => $e['bounds']['minlon']], ['lat' => $e['bounds']['maxlat'], 'lon' => $e['bounds']['maxlon']]] : []));

        return array_map(fn (array $p) => [round($p['lat'], 5), round($p['lon'], 5)], array_values(array_filter($crudos)));
    }
}
