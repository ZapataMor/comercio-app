@extends('layouts.negocio')
@section('titulo', 'Pedidos')
@section('contenido')
<header class="panel-encabezado panel-encabezado-fila">
    <div>
        <span class="panel-ceja">Núcleo</span>
        <h1>Pedidos</h1>
        <p>Los pedidos se atienden en la app (con la alarma); aquí se consultan. Toca uno para ver todo su detalle.</p>
    </div>
    {{-- Descarga lo que se está viendo: al hacer clic toma los filtros del momento (panel-pedidos.js). --}}
    <a class="boton boton-claro" href="{{ route('negocio.pedidos.exportar', request()->only(['estado', 'dia', 'buscar'])) }}" data-exportar-pedidos download>Descargar Excel</a>
</header>

<form method="GET" action="{{ route('negocio.pedidos') }}" class="pedidos-filtros" role="search" data-parcial-filtros="resultados" id="filtros-pedidos">
    <input type="search" name="buscar" value="{{ $buscar }}" autocomplete="off" placeholder="Código, cliente o teléfono" aria-label="Buscar pedido">
    <select name="estado" aria-label="Filtrar por estado">
        <option value="">Todos los estados</option>
        <option value="en_curso" @selected($estado === 'en_curso')>En curso</option>
        <option value="entregados" @selected($estado === 'entregados')>Entregados</option>
        <option value="cancelados" @selected($estado === 'cancelados')>Cancelados</option>
    </select>
    {{-- Calendario propio (el del navegador cambia en cada uno y a veces no abre). --}}
    <div class="calendario-envoltura" data-calendario
         data-hoy="{{ now()->format('Y-m-d') }}">
        {{-- data-parcial-campo: aunque es oculto, cuenta como filtro (dirección, Atrás, «Quitar filtros»). --}}
        <input type="hidden" name="dia" value="{{ $dia?->format('Y-m-d') }}" data-parcial-campo>
        <span hidden data-actualizado="dias-con-pedidos">{{ $diasConPedidos->toJson() }}</span>
        <button type="button" @class(['boton-calendario', 'activo' => $dia]) aria-haspopup="dialog" aria-expanded="false" data-calendario-boton>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/></svg>
            <span data-calendario-texto>{{ $dia ? $dia->copy()->locale('es')->translatedFormat('j M Y') : 'Elegir día' }}</span>
        </button>
        <div class="calendario" role="dialog" aria-label="Elegir un día" hidden data-calendario-panel>
            <div class="calendario-cabeza">
                <button type="button" class="calendario-flecha" data-mes="-1" aria-label="Mes anterior">‹</button>
                <strong data-calendario-titulo></strong>
                <button type="button" class="calendario-flecha" data-mes="1" aria-label="Mes siguiente">›</button>
            </div>
            <div class="calendario-semana" aria-hidden="true"><span>L</span><span>M</span><span>M</span><span>J</span><span>V</span><span>S</span><span>D</span></div>
            <div class="calendario-dias" data-calendario-dias></div>
            <div class="calendario-pie">
                <button type="button" class="enlace-boton" data-calendario-hoy>Hoy</button>
                <button type="button" class="enlace-boton" data-calendario-quitar @unless($dia) hidden @endunless>Todos los días</button>
            </div>
            <p class="calendario-ayuda"><span class="calendario-marca" aria-hidden="true"></span> Días con pedidos</p>
        </div>
    </div>
    {{-- Con JS se filtra al escribir o al elegir; el botón queda para quien no lo tiene. --}}
    <button class="boton boton-claro boton-chico sin-js">Buscar</button>
    <a class="enlace" href="{{ route('negocio.pedidos') }}" data-parcial-nav="resultados" data-quitar-filtros @unless($filtrado) hidden @endunless>Quitar filtros</a>
</form>
<p class="resultados-cuenta" data-parcial-cuenta="resultados" aria-live="polite">{{ $cuentaTexto }}</p>

{{-- Solo esta parte cambia al filtrar, al pasar de página o cuando llega o cambia un pedido (panel-parcial.js). --}}
<div data-parcial="resultados" data-parcial-vivo="pedidos tareas">@include('negocio._pedidos_resultados')</div>
@endsection

@push('pie')
<script src="{{ asset('panel-catalogo.js') }}?v={{ filemtime(public_path('panel-catalogo.js')) }}"></script>
<script src="{{ asset('panel-pedidos.js') }}?v={{ filemtime(public_path('panel-pedidos.js')) }}"></script>
@endpush
