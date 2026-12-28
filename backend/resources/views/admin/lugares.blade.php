@extends('layouts.app')
@section('titulo', 'Lugares cercanos')
@section('contenido')
@include('admin._nav')
@php
    $e = $editando;
    $valor = fn (string $campo, $porDefecto = '') => old($campo, $e?->{$campo} ?? $porDefecto);
    $puntos = $lugares->map(fn ($l) => ['id' => $l->id, 'nombre' => $l->nombre, 'lat' => $l->lat, 'lng' => $l->lng, 'activo' => $l->activo])->values();
@endphp
<h1>Lugares cercanos</h1>
<p class="muted">Restaurantes, supermercados (D1, ARA, Olímpica), gasolineras, bancos, colegios… que no tienen cuenta en Vitrina. Se encuentran al buscar en los mapas de la app, y en el de propiedades salen en «¿Qué hay cerca?». Los negocios de Vitrina salen solos: no hace falta agregarlos aquí.</p>

<form method="POST" action="{{ $e ? route('admin.lugares.guardar', $e) : route('admin.lugares.crear') }}" id="form-lugar" class="card">
@csrf @if($e) @method('PUT') @endif
<h2>{{ $e ? 'Editar «'.$e->nombre.'»' : 'Agregar un lugar' }}</h2>
<p>Escribe la dirección y toca «Ubicar en el mapa», o toca el mapa donde queda la entrada. El pin verde se arrastra para corregirlo. Los puntos grises son los que ya están guardados.</p>
<div id="mapa-lugares" aria-label="Mapa de los lugares cercanos" data-lugares="{{ $puntos->toJson() }}"></div>
<p id="lugares-estado" role="status" class="muted"></p>
<div class="filters">
<label class="transporte-detalle">Nombre<input name="nombre" maxlength="60" required value="{{ $valor('nombre') }}" placeholder="Ej: D1 Calle 15"></label>
<label>Categoría<select name="categoria" required>@foreach($categorias as $clave => $texto)<option value="{{ $clave }}" @selected($valor('categoria', 'supermercado') === $clave)>{{ $texto }}</option>@endforeach</select></label>
<label class="transporte-detalle">Dirección (opcional)<input name="direccion" id="lugar-direccion" maxlength="120" value="{{ $valor('direccion') }}" placeholder="Ej: Calle 15 # 12-30"></label>
<label>Latitud<input type="number" step="any" name="lat" id="lugar-lat" required value="{{ $valor('lat') }}"></label>
<label>Longitud<input type="number" step="any" name="lng" id="lugar-lng" required value="{{ $valor('lng') }}"></label>
@if($e)
<label>¿Se ve en la app?<select name="activo"><option value="1">Sí</option><option value="0" @selected(! $valor('activo', true))>No, ocultarlo</option></select></label>
@endif
</div>
<div class="inline-actions"><button type="button" id="lugar-ubicar" class="transporte-secundario" data-url="{{ url('/api/mapa/buscar') }}">Ubicar en el mapa</button><button>{{ $e ? 'Guardar cambios' : 'Agregar lugar' }}</button>@if($e)<a href="{{ route('admin.lugares') }}" class="button transporte-secundario">Cancelar</a>@endif</div>
</form>

<div class="table-wrap"><table>
<caption>{{ $lugares->count() }} {{ $lugares->count() === 1 ? 'lugar guardado' : 'lugares guardados' }}</caption>
<thead><tr><th>Lugar</th><th>Categoría</th><th>¿Se ve?</th><th>Acciones</th></tr></thead>
<tbody>
@forelse($lugares as $l)
<tr>
<td>{{ $l->nombre }}@if($l->direccion)<small>{{ $l->direccion }}</small>@endif</td>
<td>{{ $categorias[$l->categoria] ?? $l->categoria }}</td>
<td>@if($l->activo) Sí @else <span class="badge">Oculto</span> @endif</td>
<td><div class="transporte-acciones">
<a href="{{ route('admin.lugares', ['editar' => $l->id]) }}" class="button transporte-secundario">Editar</a>
<form method="POST" action="{{ route('admin.lugares.eliminar', $l) }}" data-confirm="¿Quitar «{{ $l->nombre }}» de los mapas de la app?">@csrf @method('DELETE')<button class="transporte-secundario">Quitar</button></form>
</div></td>
</tr>
@empty
<tr><td colspan="4">Todavía no hay lugares. Agrega el primero arriba: por ejemplo, el D1 más cercano a una casa publicada.</td></tr>
@endforelse
</tbody>
</table></div>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" defer></script><script src="{{ asset('admin-lugares.js') }}?v={{ filemtime(public_path('admin-lugares.js')) }}" defer></script>
@endsection
