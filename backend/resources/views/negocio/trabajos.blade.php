@extends('layouts.negocio')
@section('titulo', 'Trabajos en curso')
@section('contenido')
<header class="panel-encabezado">
    <span class="panel-ceja">Ventas</span>
    <h1>Pedidos a la medida</h1>
    <p>Las cotizaciones aprobadas, en el orden en que hay que hacerlas: primero lo urgente y, dentro de cada prioridad, lo que se entrega antes.</p>
</header>

@include('negocio._medida_pestanas', ['seccion' => 'trabajos'])

<form method="GET" action="{{ route('negocio.medida.trabajos') }}" class="pedidos-filtros" role="search" data-parcial-filtros="resultados">
    <input type="search" name="buscar" value="{{ $buscar }}" autocomplete="off" placeholder="Número, cliente o trabajo" aria-label="Buscar trabajo">
    <select name="vista" aria-label="Qué trabajos ver">
        @foreach(\App\Http\Controllers\Web\TrabajosController::VISTAS as $clave => $texto)
            <option value="{{ $clave }}" @selected($vista === $clave)>{{ $texto }} ({{ $cuentas[$clave] }})</option>
        @endforeach
    </select>
    <button class="boton boton-claro boton-chico sin-js">Buscar</button>
    <a class="enlace" href="{{ route('negocio.medida.trabajos') }}" data-parcial-nav="resultados" data-quitar-filtros @unless($filtrado) hidden @endunless>Quitar filtros</a>
</form>
<p class="resultados-cuenta" data-parcial-cuenta="resultados" aria-live="polite">{{ $cuentaTexto }}</p>

{{-- Cambia al filtrar, al pasar de página o cuando alguien mueve un trabajo o termina su producción. --}}
<div data-parcial="resultados" data-parcial-vivo="medida">@include('negocio._trabajos_resultados')</div>
@endsection
