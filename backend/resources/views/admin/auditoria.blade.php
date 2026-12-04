@extends('layouts.app')
@section('titulo', 'Registro de acciones')
@section('contenido')
@include('admin._nav')
<h1>Registro de acciones</h1>
<p>Acciones realizadas desde el panel web a partir de la instalación de este módulo.</p>
{{-- Se busca al escribir; solo cambia la zona «resultados» (panel-parcial.js). --}}
<form class="filters" method="GET" action="{{ route('admin.auditoria') }}" data-parcial-filtros="resultados"><label>Buscar administrador, acción o recurso<input type="search" name="buscar" value="{{ request('buscar') }}" maxlength="100"></label><button class="sin-js">Buscar</button><a href="{{ route('admin.auditoria') }}" data-parcial-nav="resultados" data-quitar-filtros @unless(filled(request('buscar'))) hidden @endunless>Quitar filtros</a></form>
<p class="resultados-cuenta" data-parcial-cuenta="resultados" aria-live="polite">{{ $cuentaTexto }}</p>
<div data-parcial="resultados">
    @include('admin._auditoria-lista')
</div>
@endsection
