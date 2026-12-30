@extends('layouts.app')
@section('titulo', 'Tarifas de transporte')
@section('contenido')
@php
    // Tras un error de validación, lo que se había escrito (los sitios pueden ser más o menos que los guardados).
    $filas = array_values(old('lugares', $lugares));
    $iconos = \App\Support\AjustesTransporte::ICONOS;
@endphp
<x-admin.encabezado titulo="Tarifas de transporte">Con esto la app calcula el precio que ve el pasajero. Los cambios valen para los viajes nuevos; los ya pedidos conservan su precio.</x-admin.encabezado>

<form method="POST" action="{{ route('admin.transporte.tarifas') }}" id="form-tarifas" class="card" data-redondeo="{{ \App\Support\TarifaViaje::REDONDEO }}" data-kmh="{{ \App\Support\TarifaViaje::KMH }}" data-confirm="¿Guardar estas tarifas para los viajes nuevos?">
@csrf @method('PUT')
<h2>Precio por vehículo</h2>
<p class="muted">Precio = arranque + kilómetros + minutos, de $500 en $500 y nunca menos que la mínima. A la derecha ves cuánto costaría un viaje de ejemplo.</p>
<div class="transporte-tabla"><table>
<thead><tr><th>Vehículo</th><th>Arranque</th><th>Por km</th><th>Por minuto</th><th>Mínima</th><th class="ejemplo">1 km</th><th class="ejemplo">3 km</th><th class="ejemplo">5 km</th></tr></thead>
<tbody>
@foreach(\App\Models\Conductor::NOMBRES as $v => $nombre)
<tr data-vehiculo>
<th scope="row">{{ $nombre }}</th>
@foreach(['base' => ['Arranque', 500000, 1], 'km' => ['Por km', 50000, 1], 'minuto' => ['Por minuto', 10000, 1], 'minima' => ['Mínima', 1000000, 500]] as $campo => [$texto, $max, $paso])
<td><input type="number" name="tarifas[{{ $v }}][{{ $campo }}]" data-campo="{{ $campo }}" min="{{ $campo === 'minima' ? 500 : 0 }}" max="{{ $max }}" step="{{ $paso }}" value="{{ old("tarifas.$v.$campo", $tarifas[$v][$campo]) }}" required aria-label="{{ $texto }} de {{ $nombre }}, en pesos"></td>
@endforeach
@foreach([1, 3, 5] as $km)<td class="ejemplo" data-km="{{ $km }}">—</td>@endforeach
</tr>
@endforeach
</tbody>
</table></div>

<div class="card-seccion"><h2>Recargo nocturno</h2>
<div class="campos cortos">
<label>¿Cobrar más de noche?<select name="noche[activo]"><option value="0">No</option><option value="1" @selected(old('noche.activo', $noche['activo']))>Sí</option></select></label>
<label>Porcentaje<input type="number" name="noche[pct]" min="1" max="100" value="{{ old('noche.pct', $noche['pct']) }}" required></label>
<label>Desde<input type="time" name="noche[desde]" value="{{ old('noche.desde', $noche['desde']) }}" required></label>
<label>Hasta<input type="time" name="noche[hasta]" value="{{ old('noche.hasta', $noche['hasta']) }}" required></label>
</div></div>

<div class="card-seccion"><h2>Viajes a otros municipios</h2>
<p class="muted">Riohacha, Uribia, Albania y demás, a más de {{ config('viajes.ciudad_km') }} km. Solo en taxi, carro o camión.</p>
<div class="campos cortos"><label>¿Se pueden pedir?<select name="municipios"><option value="1">Sí</option><option value="0" @selected(! old('municipios', $municipios))>No</option></select></label></div></div>
<button>Guardar tarifas</button>
</form>

<form method="POST" action="{{ route('admin.transporte.lugares') }}" id="form-lugares" class="card" data-max="{{ \App\Http\Controllers\Web\TransporteController::MAX_LUGARES }}">
@csrf @method('PUT')
<h2>Sitios de un toque</h2>
<p class="muted">Son los botones grandes de «¿A dónde vas?», en este orden. Arrastra cada pin hasta la entrada del sitio: ahí llega el conductor.</p>
<div id="mapa-lugares" aria-label="Mapa de los sitios"></div><p id="lugares-estado" role="status" class="muted"></p>
<div id="lugares">
@foreach($filas as $i => $l)
@include('admin._transporte-lugar', ['i' => $i, 'l' => $l])
@endforeach
</div>
<template id="lugar-nuevo">@include('admin._transporte-lugar', ['i' => '__i__', 'l' => ['icono' => 'bandera']])</template>
<div class="inline-actions"><button type="button" id="agregar-lugar" class="secundario">Agregar sitio</button><button>Guardar sitios</button></div>
</form>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" defer></script><script src="{{ asset('admin-transporte.js') }}?v={{ filemtime(public_path('admin-transporte.js')) }}" defer></script>
@endsection
