@extends('layouts.negocio')
@section('titulo', $h->codigo.' · Hoja de vida')
@section('raiz', 'inventario.herramienta.'.$h->id)
@section('contenido')
@php
    use App\Http\Controllers\Web\HerramientasController;
    $a = $h->articulo;
    $cuentas_etapas = ['mantenimientos' => $listaMantenimientos->count(), 'uso' => $listaUso->count(), 'historial' => $h->eventos->count()];
@endphp
<header class="panel-encabezado panel-encabezado-fila">
    <div>
        <span class="panel-ceja"><a class="enlace" href="{{ route('negocio.inventario', ['tipo' => 'herramienta']) }}" data-parcial-nav="pagina">Herramientas</a> › {{ $a->nombre }}</span>
        <h1>{{ $h->codigo }} <span class="herr-titulo-nombre">{{ $a->nombre }}</span></h1>
    </div>
    <div class="botonera herr-botones">
        <button type="button" class="boton boton-claro boton-chico" onclick="window.print()">Imprimir</button>
    </div>
</header>

@include('negocio._materiales_pestanas', ['seccion' => 'herramienta'])

@if($hermanas->count() > 1)
    <nav class="herr-hermanas" aria-label="Otras herramientas de {{ $a->nombre }}">
        @foreach($hermanas as $o)
            <a href="{{ route('negocio.inventario.herramienta', $o->id) }}" data-parcial-nav="pagina" @class(['chip', 'chip-enlace', 'chip-acento' => $o->id === $h->id, 'herr-hermana-baja' => $o->estado === 'baja']) @if($o->id === $h->id) aria-current="page" @endif>{{ $o->codigo }}</a>
        @endforeach
    </nav>
@endif

{{-- Lo que se ve sin abrir nada: estado, quién la tiene y el mantenimiento. Se refresca solo (panel-parcial.js). --}}
<div data-parcial="resumen" data-parcial-vivo="inventario">@include('negocio._herramienta_resumen')</div>

{{-- Una etapa a la vez para no mostrar todo de golpe (las pestañas las maneja panel-catalogo.js y quedan en ?pestana=). --}}
<div class="pestanas herr-pestanas" role="tablist" aria-label="Hoja de vida de {{ $h->codigo }}">
    @foreach(HerramientasController::ETAPAS as $clave => $texto)
        <button type="button" role="tab" class="pestana" id="pestana-{{ $clave }}" aria-controls="etapa-{{ $clave }}" data-pestana="{{ $clave }}"
                aria-selected="{{ $etapa === $clave ? 'true' : 'false' }}" @if($etapa !== $clave) tabindex="-1" @endif>
            {{ $texto }}@isset($cuentas_etapas[$clave]) <span class="bloque-cuenta" data-actualizado="herr-{{ $clave }}">{{ $cuentas_etapas[$clave] }}</span>@endisset
        </button>
    @endforeach
</div>

{{-- Las etapas: se refrescan solas si alguien anota algo desde otra pestaña o equipo. --}}
<div data-parcial="etapas" data-parcial-vivo="inventario" class="herr-etapas">@include('negocio._herramienta_etapas')</div>
@endsection

@push('pie')
@include('negocio._inventario_scripts')
@endpush
