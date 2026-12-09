<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Conductor;
use App\Support\AjustesTransporte;
use App\Support\TarifaViaje;
use App\Support\Viajes;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

/**
 * Panel del administrador → «Tarifas de transporte»: cuánto se sugiere cobrar
 * en cada vehículo, el recargo nocturno y los sitios que se piden con un
 * toque. Vale para los viajes nuevos; los ya pedidos conservan su precio.
 */
class TransporteController extends Controller
{
    public const MAX_LUGARES = 12;

    public function index(): View
    {
        return view('admin.transporte', [
            'tarifas' => AjustesTransporte::tarifas(),
            'noche' => AjustesTransporte::noche(),
            'municipios' => AjustesTransporte::municipios(),
            'lugares' => AjustesTransporte::lugares(),
        ]);
    }

    public function tarifas(Request $request): RedirectResponse
    {
        $reglas = [
            'municipios' => ['required', 'boolean'],
            'noche.activo' => ['required', 'boolean'],
            'noche.pct' => ['required', 'integer', 'between:1,100'],
            'noche.desde' => ['required', 'date_format:H:i'],
            'noche.hasta' => ['required', 'date_format:H:i', 'different:noche.desde'],
        ];
        $nombres = [
            'noche.pct' => 'porcentaje del recargo nocturno',
            'noche.desde' => 'hora en que empieza el recargo',
            'noche.hasta' => 'hora en que termina el recargo',
        ];
        foreach (Conductor::NOMBRES as $v => $nombre) {
            $reglas += [
                "tarifas.{$v}.base" => ['required', 'integer', 'between:0,500000'],
                "tarifas.{$v}.km" => ['required', 'integer', 'between:0,50000'],
                "tarifas.{$v}.minuto" => ['required', 'integer', 'between:0,10000'],
                // Los precios van de 500 en 500: con otra mínima, la app ofrecería menos y no se podría pedir.
                "tarifas.{$v}.minima" => ['required', 'integer', 'between:500,1000000', 'multiple_of:'.TarifaViaje::REDONDEO],
            ];
            $nombres += [
                "tarifas.{$v}.base" => "arranque de {$nombre}",
                "tarifas.{$v}.km" => "kilómetro de {$nombre}",
                "tarifas.{$v}.minuto" => "minuto de {$nombre}",
                "tarifas.{$v}.minima" => "mínima de {$nombre}",
            ];
        }
        $datos = $request->validate($reglas, [
            'tarifas.*.minima.multiple_of' => 'La :attribute debe ir de 500 en 500 (por ejemplo, 3000 o 3500).',
            'noche.hasta.different' => 'El recargo nocturno no puede empezar y terminar a la misma hora.',
        ], $nombres);

        $tarifas = array_map(fn (array $t) => array_map('intval', $t), $datos['tarifas']);
        $noche = [
            'activo' => (bool) $datos['noche']['activo'],
            'pct' => (int) $datos['noche']['pct'],
            'desde' => $datos['noche']['desde'],
            'hasta' => $datos['noche']['hasta'],
        ];
        AjustesTransporte::guardarTarifas($tarifas, $noche);
        AjustesTransporte::guardarMunicipios((bool) $datos['municipios']);

        // Para el registro de acciones: qué quedó, en palabras.
        $detalle = [];
        foreach ($tarifas as $v => $t) {
            $detalle[Conductor::NOMBRES[$v]] = 'arranque '.Viajes::pesos($t['base']).', km '.Viajes::pesos($t['km']).', minuto '.Viajes::pesos($t['minuto']).', mínima '.Viajes::pesos($t['minima']);
        }
        $detalle['Recargo nocturno'] = $noche['activo'] ? "{$noche['pct']} % de {$noche['desde']} a {$noche['hasta']}" : 'apagado';
        $detalle['Otros municipios'] = $datos['municipios'] ? 'sí' : 'no';
        $request->attributes->set('admin_detalle', $detalle);

        return redirect()->route('admin.transporte')->with('ok', 'Tarifas guardadas. Valen para los viajes nuevos.');
    }

    public function lugares(Request $request): RedirectResponse
    {
        $datos = $request->validate([
            'lugares' => ['required', 'array', 'min:1', 'max:'.self::MAX_LUGARES],
            'lugares.*.nombre' => ['required', 'string', 'max:24', 'distinct:ignore_case'],
            'lugares.*.detalle' => ['nullable', 'string', 'max:60'],
            'lugares.*.icono' => ['required', Rule::in(array_keys(AjustesTransporte::ICONOS))],
            // La Guajira: un punto fuera es un error al escribirlo.
            'lugares.*.lat' => ['required', 'numeric', 'between:10.3,12.6'],
            'lugares.*.lng' => ['required', 'numeric', 'between:-73.8,-71'],
        ], [
            'lugares.required' => 'Deja al menos un sitio.',
            'lugares.max' => 'Son demasiados botones: deja máximo '.self::MAX_LUGARES.' sitios.',
            'lugares.*.nombre.required' => 'A un sitio le falta el nombre.',
            'lugares.*.nombre.distinct' => 'Hay dos sitios con el mismo nombre.',
            'lugares.*.lat.*' => 'Un sitio quedó fuera de La Guajira: revisa su punto en el mapa.',
            'lugares.*.lng.*' => 'Un sitio quedó fuera de La Guajira: revisa su punto en el mapa.',
        ], [
            'lugares.*.nombre' => 'nombre del sitio',
            'lugares.*.detalle' => 'nombre completo del sitio',
            'lugares.*.icono' => 'dibujo del sitio',
        ]);

        $lugares = array_map(fn (array $l) => [
            'nombre' => trim($l['nombre']),
            'detalle' => trim((string) ($l['detalle'] ?? '')) ?: null,
            'icono' => $l['icono'],
            'lat' => round((float) $l['lat'], 6),
            'lng' => round((float) $l['lng'], 6),
        ], array_values($datos['lugares']));
        AjustesTransporte::guardarLugares($lugares);
        $request->attributes->set('admin_detalle', collect($lugares)->mapWithKeys(fn ($l) => [$l['nombre'] => $l['lat'].', '.$l['lng']])->all());

        return redirect()->route('admin.transporte')->with('ok', 'Sitios guardados. Ya salen así en la app.');
    }
}
