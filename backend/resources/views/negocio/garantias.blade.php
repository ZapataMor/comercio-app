@extends('layouts.negocio')
@section('titulo', 'Garantías')
@section('contenido')
<header class="panel-encabezado panel-encabezado-fila">
    <div>
        <span class="panel-ceja">Ventas</span>
        <h1>Pedidos a la medida</h1>
        <p>Los reclamos de los trabajos entregados: qué falló, quién lo revisa y cómo se resolvió. La garantía corre desde la entrega, con los meses que decía la cotización.</p>
    </div>
    @if($puedeAtender && $trabajosEntregados->isNotEmpty())
        <button type="button" class="boton boton-oscuro" data-abrir="reclamo-nuevo" aria-haspopup="dialog">+ Registrar reclamo</button>
    @endif
</header>

@include('negocio._medida_pestanas', ['seccion' => 'garantias'])

<div class="indicadores cot-resumen">
    <div class="indicador">
        <p>Reclamos abiertos</p>
        <strong>{{ $resumen['abiertos'] }}</strong>
        <span class="indicador-nota">{{ $resumen['recibidos'] ? $resumen['recibidos'].' sin empezar a revisar' : 'Todos en revisión' }}</span>
    </div>
    <div @class(['indicador', 'indicador-alerta' => $resumen['demorados'] > 0])>
        <p>Demorados</p>
        <strong>{{ $resumen['demorados'] }}</strong>
        <span class="indicador-nota">Abiertos hace más de {{ \App\Models\ReclamoGarantia::DIAS_DEMORA }} días</span>
    </div>
    <div class="indicador">
        <p>Resueltos este mes</p>
        <strong>{{ $resumen['resueltosMes'] }}</strong>
        <span class="indicador-nota">Con lo que se hizo anotado</span>
    </div>
    <div class="indicador">
        <p>Trabajos en garantía</p>
        <strong>{{ $resumen['enGarantia'] }}</strong>
        <span class="indicador-nota">{{ $resumen['vencenPronto'] ? $resumen['vencenPronto'].($resumen['vencenPronto'] === 1 ? ' vence' : ' vencen').' en los próximos 30 días' : 'Ninguna vence pronto' }}</span>
    </div>
</div>

<form method="GET" action="{{ route('negocio.medida.garantias') }}" class="pedidos-filtros" role="search" data-parcial-filtros="resultados">
    <input type="search" name="buscar" value="{{ $buscar }}" autocomplete="off" placeholder="Número, cliente, trabajo o problema" aria-label="Buscar reclamo">
    <select name="vista" aria-label="Qué reclamos ver">
        @foreach(\App\Http\Controllers\Web\GarantiasController::VISTAS as $clave => $texto)
            <option value="{{ $clave }}" @selected($vista === $clave)>{{ $texto }} ({{ $cuentas[$clave] }})</option>
        @endforeach
    </select>
    <button class="boton boton-claro boton-chico sin-js">Buscar</button>
    <a class="enlace" href="{{ route('negocio.medida.garantias') }}" data-parcial-nav="resultados" data-quitar-filtros @unless($filtrado) hidden @endunless>Quitar filtros</a>
</form>
<p class="resultados-cuenta" data-parcial-cuenta="resultados" aria-live="polite">{{ $cuentaTexto }}</p>

{{-- Cambia al filtrar, al pasar de página o cuando alguien del equipo registra o mueve un reclamo. --}}
<div data-parcial="resultados" data-parcial-vivo="medida">@include('negocio._garantias_resultados')</div>

@if($puedeAtender && $trabajosEntregados->isNotEmpty())
    <dialog class="modal modal-solo-edicion modal-mediano" id="reclamo-nuevo" aria-labelledby="reclamo-nuevo-titulo">
        <div class="modal-cabeza">
            <h2 id="reclamo-nuevo-titulo">Registrar reclamo de garantía</h2>
            <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
        </div>
        <div class="modal-edicion">@include('negocio._reclamo_form', ['r' => null, 'preseleccion' => $reclamar])</div>
    </dialog>
@endif
@endsection

@push('pie')
<script src="{{ asset('panel-catalogo.js') }}?v={{ filemtime(public_path('panel-catalogo.js')) }}"></script>
<script src="{{ asset('panel-cotizaciones.js') }}?v={{ filemtime(public_path('panel-cotizaciones.js')) }}"></script>
@php
    $abrirOld = old('_reclamo') !== null ? 'reclamo-'.preg_replace('/[^0-9a-z]/', '', (string) old('_reclamo')) : (old('_resolver') !== null ? 'reclamo-'.(int) old('_resolver').'-resolver' : null);
@endphp
@if($errors->any() && $abrirOld)
    <script>window.panelCatalogo && window.panelCatalogo.abrir(@json($abrirOld), true);</script>
@elseif($reclamar && $puedeAtender)
    <script>window.panelCatalogo && window.panelCatalogo.abrir('reclamo-nuevo', true);</script>
@endif
@endpush
