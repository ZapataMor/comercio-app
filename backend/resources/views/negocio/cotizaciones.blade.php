@extends('layouts.negocio')
@section('titulo', 'Pedidos a la medida')
@section('contenido')
<header class="panel-encabezado panel-encabezado-fila">
    <div>
        <span class="panel-ceja">Ventas</span>
        <h1>Pedidos a la medida</h1>
        <p>Cotizaciones de trabajos por encargo. Imprímelas o guárdalas en PDF para mandárselas al cliente, y marca aquí lo que te responda.</p>
    </div>
    @if($puedeCotizar)
        <button type="button" class="boton boton-oscuro" data-abrir="cotizacion-nueva" aria-haspopup="dialog">+ Nueva cotización</button>
    @endif
</header>

@include('negocio._medida_pestanas', ['seccion' => 'cotizaciones'])

@php $plataResumen = fn ($n) => '$ '.number_format((int) $n, 0, ',', '.'); @endphp
<div class="indicadores cot-resumen">
    <div class="indicador">
        <p>Esperando respuesta</p>
        <strong>{{ $resumen['esperando'] }}</strong>
        <span class="indicador-nota">{{ $resumen['esperando'] ? $plataResumen($resumen['esperandoValor']).' por cerrar' : 'Nada enviado sin respuesta' }}</span>
    </div>
    <div class="indicador">
        <p>Aprobado este mes</p>
        <strong class="indicador-dinero">{{ $plataResumen($resumen['aprobadoMesValor']) }}</strong>
        <span class="indicador-nota">{{ $resumen['aprobadasMes'] }} {{ $resumen['aprobadasMes'] === 1 ? 'cotización aprobada' : 'cotizaciones aprobadas' }}</span>
    </div>
    <div class="indicador">
        <p>Borradores</p>
        <strong>{{ $resumen['borradores'] }}</strong>
        <span class="indicador-nota">Sin mandar al cliente</span>
    </div>
    <div @class(['indicador', 'indicador-alerta' => $resumen['vencidas'] > 0])>
        <p>Vencidas</p>
        <strong>{{ $resumen['vencidas'] }}</strong>
        <span class="indicador-nota">{{ $resumen['vencidas'] ? 'Llama al cliente o recotiza' : 'Ninguna vencida' }}</span>
    </div>
</div>

<form method="GET" action="{{ route('negocio.medida') }}" class="pedidos-filtros" role="search" data-parcial-filtros="resultados">
    <input type="search" name="buscar" value="{{ $buscar }}" autocomplete="off" placeholder="Número, cliente, celular o trabajo" aria-label="Buscar cotización">
    <select name="estado" aria-label="Filtrar por estado">
        <option value="">Todos los estados</option>
        @foreach(\App\Models\Cotizacion::ESTADOS as $clave => $texto)
            <option value="{{ $clave }}" @selected($estado === $clave)>{{ $texto }} ({{ $cuentas[$clave] }})</option>
        @endforeach
    </select>
    <button class="boton boton-claro boton-chico sin-js">Buscar</button>
    <a class="enlace" href="{{ route('negocio.medida') }}" data-parcial-nav="resultados" data-quitar-filtros @unless($filtrado) hidden @endunless>Quitar filtros</a>
</form>
<p class="resultados-cuenta" data-parcial-cuenta="resultados" aria-live="polite">{{ $cuentaTexto }}</p>

{{-- Solo esta parte cambia al filtrar, al pasar de página o cuando alguien del equipo cambia una cotización. --}}
<div data-parcial="resultados" data-parcial-vivo="medida">@include('negocio._cotizaciones_resultados')</div>

@if($puedeCotizar)
    <dialog class="modal modal-solo-edicion modal-grande" id="cotizacion-nueva" aria-labelledby="cotizacion-nueva-titulo">
        <div class="modal-cabeza">
            <h2 id="cotizacion-nueva-titulo">Nueva cotización</h2>
            <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
        </div>
        <div class="modal-edicion">@include('negocio._cotizacion_form', ['c' => null])</div>
    </dialog>
    <template id="plantilla-linea">@include('negocio._cotizacion_linea', ['i' => '__i__', 'linea' => null])</template>
@endif
@endsection

@push('pie')
<script src="{{ asset('panel-catalogo.js') }}?v={{ filemtime(public_path('panel-catalogo.js')) }}"></script>
<script src="{{ asset('panel-cotizaciones.js') }}?v={{ filemtime(public_path('panel-cotizaciones.js')) }}"></script>
@php $cotOld = (string) old('_cotizacion'); @endphp
@if($errors->any() && $cotOld !== '')
    <script>window.panelCatalogo && window.panelCatalogo.abrir(@json('cotizacion-'.preg_replace('/[^0-9a-z]/', '', $cotOld)), true);</script>
@elseif($abrir)
    <script>window.panelCatalogo && window.panelCatalogo.abrir(@json('cotizacion-'.$abrir), true);</script>
@endif
@endpush
