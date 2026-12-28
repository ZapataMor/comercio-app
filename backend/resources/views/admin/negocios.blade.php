@extends('layouts.app')
@section('titulo', 'Negocios')
@section('contenido')
<x-admin.encabezado titulo="Negocios" />
@php $nuevos = $porAprobar->whereNull('rechazado_at')->count(); @endphp
@if($nuevos > 0)
    <div class="aviso"><x-admin.icono nombre="negocios" /><p><strong>{{ $nuevos }} {{ $nuevos === 1 ? 'negocio nuevo espera' : 'negocios nuevos esperan' }} tu revisión.</strong></p><a href="#por-aprobar-titulo">Revisar ahora ↓</a></div>
@endif
<section class="negocios-map-section" aria-label="Ubicación de los negocios">
    <div id="mapa-negocios" aria-label="Mapa de negocios"></div>
    <div class="negocios-map-footer">
        <span data-actualizado="mapa-cuenta">{{ $ubicaciones->count() }} negocios en el mapa · {{ $negocios->total() }} en total</span>
        <span><i class="map-dot abierto"></i> Abierto <i class="map-dot cerrado"></i> Cerrado</span>
    </div>
    <p id="negocios-map-status" role="status" class="muted" data-actualizado="mapa-estado">@include('admin._negocios-mapa-estado')</p>
</section>

<form class="filters" method="GET" action="{{ route('admin.negocios') }}" data-parcial-filtros="resultados">
    <label>Buscar negocio<input type="search" name="buscar" value="{{ request('buscar') }}" placeholder="Nombre del negocio" maxlength="100"></label>
    <label>Estado<select name="abiertos"><option value="0">Todos</option><option value="1" @selected(request('abiertos')==='1')>Abiertos</option></select></label>
    <button class="sin-js">Buscar</button><a href="{{ route('admin.negocios') }}" data-parcial-nav="resultados" data-quitar-filtros @unless($filtrado) hidden @endunless>Quitar filtros</a>
</form>
<p class="resultados-cuenta">Los filtros se aplican al mapa y a las tarjetas.</p>
<p class="resultados-cuenta" data-parcial-cuenta="resultados" aria-live="polite">{{ $cuentaTexto }}</p>
<div data-parcial="resultados" data-parcial-vivo="negocio">
    @include('admin._negocios-resultados')
</div>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" defer></script>
<script src="{{ asset('admin-negocios.js') }}?v={{ filemtime(public_path('admin-negocios.js')) }}" defer></script>
@endsection
