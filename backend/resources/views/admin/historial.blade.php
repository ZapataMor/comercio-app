@extends('layouts.app')
@section('titulo', 'Historial')
@section('contenido')
<x-admin.encabezado titulo="Historial">Cuándo entra cada persona y qué hace en la app y en la web. Se guarda durante {{ \App\Support\Historial::MESES }} meses.</x-admin.encabezado>
{{-- Se busca al escribir; solo cambia la zona «resultados» (panel-parcial.js). --}}
<form class="filters" method="GET" action="{{ route('admin.historial') }}" data-parcial-filtros="resultados">
    @isset($filtros['usuario'])<input type="hidden" name="usuario" value="{{ $filtros['usuario'] }}">@endisset
    <label>Buscar persona, negocio o acción<input type="search" name="buscar" value="{{ request('buscar') }}" maxlength="100"></label>
    <label>Tipo<select name="grupo"><option value="">Todo</option>@foreach(\App\Support\Historial::GRUPOS as $clave => $texto)<option value="{{ $clave }}" @selected(request('grupo') === $clave)>{{ $texto }}</option>@endforeach</select></label>
    <label>Desde dónde<select name="origen"><option value="">App y web</option>@foreach(\App\Support\Historial::ORIGENES as $clave => $texto)<option value="{{ $clave }}" @selected(request('origen') === $clave)>{{ $texto }}</option>@endforeach</select></label>
    <label>Desde el día<input type="date" name="desde" value="{{ request('desde') }}"></label>
    <label>Hasta el día<input type="date" name="hasta" value="{{ request('hasta') }}"></label>
    <button class="sin-js">Buscar</button>
</form>
@if($persona)<p class="resultados-cuenta">Solo se muestra a <a href="{{ route('admin.usuario', $persona) }}">{{ $persona->nombre_completo }}</a>. <a href="{{ route('admin.historial') }}">Ver a todos</a></p>@endif
<p class="resultados-cuenta" data-parcial-cuenta="resultados" aria-live="polite">{{ $cuentaTexto }}</p>
<div data-parcial="resultados" data-parcial-vivo="pedidos negocio usuarios">
    @include('admin._historial-lista')
</div>
@endsection
