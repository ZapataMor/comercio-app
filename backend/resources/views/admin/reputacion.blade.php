@extends('layouts.app')
@section('titulo', 'Reputación')
@section('contenido')
@include('admin._nav')
<h1>Reputación</h1>
{{-- Elegir el tipo cambia solo la zona «resultados» (panel-parcial.js). --}}
<form class="filters" method="GET" action="{{ route('admin.reputacion') }}" data-parcial-filtros="resultados"><label>Tipo<select name="tipo"><option value="domiciliario" @selected($tipo==='domiciliario')>Domiciliarios</option><option value="negocio" @selected($tipo==='negocio')>Negocios</option></select></label><button class="sin-js">Consultar</button></form>
<p class="resultados-cuenta" data-parcial-cuenta="resultados" aria-live="polite">{{ $cuentaTexto }}</p>
<div data-parcial="resultados" data-parcial-vivo="reputacion">
    @include('admin._reputacion-lista')
</div>
@endsection
