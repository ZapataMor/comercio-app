@extends('layouts.negocio')
@section('titulo', 'Trabajos en curso')
@section('contenido')
<header class="panel-encabezado">
    <span class="panel-ceja">Ventas</span>
    <h1>Pedidos a la medida</h1>
    <p>Las cotizaciones aprobadas, en el orden en que hay que hacerlas: primero lo urgente y, dentro de cada prioridad, lo que se entrega antes.</p>
</header>

@include('negocio._medida_pestanas', ['seccion' => 'trabajos'])

<div class="indicadores cot-resumen">
    <div class="indicador">
        <p>En curso</p>
        <strong>{{ $resumen['enCurso'] }}</strong>
        <span class="indicador-nota">$ {{ number_format($resumen['enCursoValor'], 0, ',', '.') }} en trabajos</span>
    </div>
    <div @class(['indicador', 'indicador-alerta' => $resumen['atrasados'] > 0])>
        <p>Atrasados</p>
        <strong>{{ $resumen['atrasados'] }}</strong>
        <span class="indicador-nota">{{ $resumen['atrasados'] ? 'Ya pasó su fecha de entrega' : 'Todo a tiempo' }}</span>
    </div>
    <div class="indicador">
        <p>Se entregan esta semana</p>
        <strong>{{ $resumen['semana'] }}</strong>
        <span class="indicador-nota">En los próximos 7 días</span>
    </div>
    <div class="indicador">
        <p>Listos para entregar</p>
        <strong>{{ $resumen['listos'] }}</strong>
        <span class="indicador-nota">{{ $resumen['entregadosMes'] }} {{ $resumen['entregadosMes'] === 1 ? 'entregado' : 'entregados' }} este mes</span>
    </div>
</div>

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

@push('pie')
<script src="{{ asset('panel-cotizaciones.js') }}?v={{ filemtime(public_path('panel-cotizaciones.js')) }}"></script>
@endpush
