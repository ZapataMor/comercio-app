@extends('layouts.negocio')
@section('titulo', 'Visitas para medir')
@section('contenido')
<header class="panel-encabezado panel-encabezado-fila">
    <div>
        <span class="panel-ceja">Ventas</span>
        <h1>Pedidos a la medida</h1>
        <p>Agenda quién va a tomar las medidas. Ahí mismo se anotan las medidas y las fotos, y con eso sale la cotización sin volver a escribir nada.</p>
    </div>
    @if($puedeVisitar)
        <button type="button" class="boton boton-oscuro" data-abrir="visita-nueva" aria-haspopup="dialog">+ Agendar visita</button>
    @endif
</header>

@include('negocio._medida_pestanas', ['seccion' => 'visitas'])

<div class="indicadores cot-resumen">
    <div class="indicador">
        <p>Hoy</p>
        <strong>{{ $resumen['hoy'] }}</strong>
        <span class="indicador-nota">{{ $resumen['proxima'] ? 'La próxima: '.$resumen['proxima']->inicio->locale('es')->translatedFormat($resumen['proxima']->inicio->isToday() ? 'g:i a' : 'D j M, g:i a') : 'Nada agendado' }}</span>
    </div>
    <div class="indicador">
        <p>Esta semana</p>
        <strong>{{ $resumen['semana'] }}</strong>
        <span class="indicador-nota">En los próximos 7 días</span>
    </div>
    <div @class(['indicador', 'indicador-alerta' => $resumen['sinMarcar'] > 0])>
        <p>Sin marcar</p>
        <strong>{{ $resumen['sinMarcar'] }}</strong>
        <span class="indicador-nota">{{ $resumen['sinMarcar'] ? 'Ya pasó la hora: anota las medidas o cancélalas' : 'Todo al día' }}</span>
    </div>
    <div class="indicador">
        <p>Por cotizar</p>
        <strong>{{ $resumen['porCotizar'] }}</strong>
        <span class="indicador-nota">{{ $resumen['porCotizar'] ? 'Ya medidas, sin cotización' : 'Nada pendiente' }}</span>
    </div>
</div>

<form method="GET" action="{{ route('negocio.medida.visitas') }}" class="pedidos-filtros" role="search" data-parcial-filtros="resultados">
    <input type="search" name="buscar" value="{{ $buscar }}" autocomplete="off" placeholder="Número, cliente, dirección o trabajo" aria-label="Buscar visita">
    <select name="vista" aria-label="Qué visitas ver">
        @foreach(\App\Http\Controllers\Web\VisitasController::VISTAS as $clave => $texto)
            <option value="{{ $clave }}" @selected($vista === $clave)>{{ $texto }} ({{ $cuentas[$clave] }})</option>
        @endforeach
    </select>
    <button class="boton boton-claro boton-chico sin-js">Buscar</button>
    <a class="enlace" href="{{ route('negocio.medida.visitas') }}" data-parcial-nav="resultados" data-quitar-filtros @unless($filtrado) hidden @endunless>Quitar filtros</a>
</form>
<p class="resultados-cuenta" data-parcial-cuenta="resultados" aria-live="polite">{{ $cuentaTexto }}</p>

{{-- Cambia al filtrar, al pasar de página o cuando alguien del equipo agenda o anota una visita. --}}
<div data-parcial="resultados" data-parcial-vivo="medida">@include('negocio._visitas_resultados')</div>

@if($puedeVisitar)
    <dialog class="modal modal-solo-edicion modal-mediano" id="visita-nueva" aria-labelledby="visita-nueva-titulo">
        <div class="modal-cabeza">
            <h2 id="visita-nueva-titulo">Agendar visita para medir</h2>
            <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
        </div>
        <div class="modal-edicion">@include('negocio._visita_form', ['v' => null])</div>
    </dialog>
@endif
@endsection

@push('pie')
<script src="{{ asset('panel-catalogo.js') }}?v={{ filemtime(public_path('panel-catalogo.js')) }}"></script>
<script src="{{ asset('panel-cotizaciones.js') }}?v={{ filemtime(public_path('panel-cotizaciones.js')) }}"></script>
@php
    $abrirOld = old('_visita') !== null ? 'visita-'.preg_replace('/[^0-9a-z]/', '', (string) old('_visita')) : (old('_medidas') !== null ? 'medidas-'.(int) old('_medidas') : null);
@endphp
@if($errors->any() && $abrirOld)
    <script>window.panelCatalogo && window.panelCatalogo.abrir(@json($abrirOld), true);</script>
@elseif($abrir)
    <script>window.panelCatalogo && window.panelCatalogo.abrir(@json('medidas-'.$abrir), true);</script>
@endif
@endpush
