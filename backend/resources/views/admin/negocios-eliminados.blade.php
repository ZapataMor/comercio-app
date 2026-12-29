@extends('layouts.app')
@section('titulo', 'Tiendas eliminadas')
@section('contenido')
<x-admin.encabezado titulo="Tiendas eliminadas">Las que eliminaste o rechazaste del todo. Nadie las ve en la app, pero guardan todos sus datos y las puedes restaurar.</x-admin.encabezado>
{{-- Se busca al escribir; solo cambia la zona «resultados» (panel-parcial.js). --}}
<form class="filters" method="GET" action="{{ route('admin.negocios.eliminados') }}" data-parcial-filtros="resultados"><label>Buscar tienda<input type="search" name="buscar" value="{{ request('buscar') }}" placeholder="Nombre de la tienda" maxlength="100"></label><button class="sin-js">Buscar</button></form>
<p class="resultados-cuenta" data-parcial-cuenta="resultados" aria-live="polite">{{ $cuentaTexto }}</p>
<div data-parcial="resultados" data-parcial-vivo="negocio">
    @include('admin._negocios-eliminados-lista')
</div>
@endsection
