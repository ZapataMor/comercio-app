@extends('layouts.negocio')
@section('titulo', 'Catálogo')
@section('contenido')
<header class="panel-encabezado panel-encabezado-fila">
    <div>
        <span class="panel-ceja">Núcleo</span>
        <h1>Catálogo</h1>
        <p>Lo que se muestra en Vitrina. Toca un producto para ver toda su información{{ $puedeEditar ? ', editarlo o eliminarlo' : '' }}. Los cambios se ven al instante en la app.</p>
    </div>
    @if($puedeEditar)
        {{-- Cambia con la pestaña: en Servicios se añade un servicio. --}}
        <button type="button" class="boton boton-claro" data-abrir="sabores" data-solo-pestana="productos" @if($pestana !== 'productos') hidden @endif>Sabores</button>
        <button type="button" class="boton boton-acento" data-abrir="producto-nuevo" data-solo-pestana="productos" @if($pestana !== 'productos') hidden @endif>+ Añadir producto</button>
        <button type="button" class="boton boton-acento" data-abrir="servicio-nuevo" data-solo-pestana="servicios" @if($pestana !== 'servicios') hidden @endif>+ Añadir servicio</button>
    @endif
</header>

<section class="bloque">
    <div class="catalogo-barra">
        <div class="pestanas" role="tablist" aria-label="Catálogo">
            <button type="button" role="tab" class="pestana" id="pestana-productos" aria-controls="panel-productos" data-pestana="productos" aria-selected="{{ $pestana === 'productos' ? 'true' : 'false' }}" @if($pestana !== 'productos') tabindex="-1" @endif>
                Productos <span class="bloque-cuenta" data-actualizado="total-productos">{{ $totalProductos }}</span>
            </button>
            <button type="button" role="tab" class="pestana" id="pestana-servicios" aria-controls="panel-servicios" data-pestana="servicios" aria-selected="{{ $pestana === 'servicios' ? 'true' : 'false' }}" @if($pestana !== 'servicios') tabindex="-1" @endif>
                Servicios <span class="bloque-cuenta" data-actualizado="total-servicios">{{ $servicios->count() }}</span>
            </button>
        </div>
        <form method="GET" action="{{ route('negocio.catalogo') }}" class="catalogo-filtros" role="search" data-parcial-filtros="resultados" data-solo-pestana="productos" @if($pestana !== 'productos') hidden @endif>
            <input type="search" name="buscar" autocomplete="off" value="{{ $buscar }}" placeholder="Buscar producto" aria-label="Buscar producto">
            <select name="estado" aria-label="Filtrar por disponibilidad">
                <option value="">Todos</option>
                <option value="disponibles" @selected($estado === 'disponibles')>Disponibles</option>
                <option value="agotados" @selected($estado === 'agotados')>Agotados</option>
            </select>
            {{-- Con JS se filtra al escribir o al cambiar; el botón queda para quien no lo tiene. --}}
            <button class="boton boton-claro boton-chico sin-js">Buscar</button>
            <a class="enlace" href="{{ route('negocio.catalogo') }}" data-parcial-nav="resultados" data-quitar-filtros @unless($filtrado) hidden @endunless>Quitar filtros</a>
        </form>
        <p class="resultados-cuenta" data-parcial-cuenta="resultados" aria-live="polite" data-solo-pestana="productos" @if($pestana !== 'productos') hidden @endif>{{ $cuentaTexto }}</p>
    </div>

    <div role="tabpanel" id="panel-productos" aria-labelledby="pestana-productos" @if($pestana !== 'productos') hidden @endif>
        {{-- Solo esta parte cambia al filtrar, al pasar de página o cuando el catálogo cambia (panel-parcial.js). --}}
        <div data-parcial="resultados" data-parcial-vivo="catalogo">@include('negocio._catalogo_productos')</div>
    </div>

    <div role="tabpanel" id="panel-servicios" aria-labelledby="pestana-servicios" @if($pestana !== 'servicios') hidden @endif>
        <div data-parcial="servicios" data-parcial-vivo="catalogo">@include('negocio._catalogo_servicios')</div>
    </div>
</section>


@if($puedeEditar)
    <dialog class="modal modal-solo-edicion" id="producto-nuevo" aria-labelledby="producto-nuevo-titulo">
        <div class="modal-cabeza">
            <h2 id="producto-nuevo-titulo">Nuevo producto</h2>
            <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
        </div>
        <div class="modal-edicion">@include('negocio._producto_form', ['p' => null])</div>
    </dialog>

    <dialog class="modal modal-solo-edicion modal-mediano" id="sabores" aria-labelledby="sabores-titulo">
        <div class="modal-cabeza">
            <h2 id="sabores-titulo">Sabores</h2>
            <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
        </div>
        <div class="modal-edicion">@include('negocio._sabores')</div>
    </dialog>

    <dialog class="modal modal-solo-edicion modal-mediano" id="servicio-nuevo" aria-labelledby="servicio-nuevo-titulo">
        <div class="modal-cabeza">
            <h2 id="servicio-nuevo-titulo">Nuevo servicio</h2>
            <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
        </div>
        <div class="modal-edicion">@include('negocio._servicio_form', ['s' => null])</div>
    </dialog>
@endif

<section class="bloque catalogo-extra">
    <h2>Ficha técnica {{ $negocioWeb->plantillaGestion ? 'de la plantilla «'.$negocioWeb->plantillaGestion->nombre.'»' : '' }}</h2>
    @if($campos)
        <ul class="filas">
            @foreach($campos as $c)
                <li><strong>{{ $c['etiqueta'] }}</strong>
                    <span class="apagado">{{ \App\Models\PlantillaGestion::TIPOS_CAMPO[$c['tipo']] ?? $c['tipo'] }}{{ isset($c['unidad']) ? ' ('.$c['unidad'].')' : '' }}{{ isset($c['opciones']) ? ': '.implode(', ', $c['opciones']) : '' }}</span>
                    @if(! empty($c['requerido']))<span class="chip chip-acento">obligatorio</span>@endif</li>
            @endforeach
        </ul>
    @else
        <p class="apagado">Este negocio no tiene ficha técnica (no tiene una plantilla con campos).</p>
    @endif
</section>

{{-- Para nuevas filas de las listas «uno por uno». --}}
<template id="plantilla-lista-item">
    <li class="lista-item">
        <span class="lista-item-texto"></span>
        <input type="hidden">
        <label class="lista-item-obligatorio"><input type="checkbox" name="fijos_lista[]"> Obligatorio</label>
        <label class="lista-item-hay"><input type="checkbox" name="hay_lista[]" checked> <span class="hay-si">Hay</span><span class="hay-no">Se acabó</span></label>
        <button type="button" class="lista-item-quitar" data-lista-quitar>✕</button>
    </li>
</template>
{{-- Características que elige el cliente: una nueva y una opción más. --}}
<template id="plantilla-caracteristica">@include('negocio._personalizacion_item', ['i' => '__C__', 'c' => ['obligatoria' => true]])</template>
<template id="plantilla-opcion">@include('negocio._personalizacion_opcion', ['i' => '__C__', 'j' => '__O__', 'o' => []])</template>
@endsection

@push('pie')
<script src="{{ asset('panel-catalogo.js') }}?v={{ filemtime(public_path('panel-catalogo.js')) }}"></script>
@if($errors->any() && old('_producto'))
    {{-- Volvió con errores: reabrir el formulario de ese producto. --}}
    <script>window.panelCatalogo && window.panelCatalogo.abrir('producto-{{ preg_replace('/[^0-9a-z]/', '', old('_producto')) }}', true);</script>
@endif
@if($errors->any() && old('_sabores'))
    <script>window.panelCatalogo && window.panelCatalogo.abrir('sabores', true);</script>
@endif
@if(($errors->any() || session('error')) && old('_servicio'))
    {{-- Volvió con errores: reabrir el formulario de ese servicio (o el nuevo). --}}
    <script>window.panelCatalogo && window.panelCatalogo.abrir('servicio-{{ preg_replace('/[^0-9a-z]/', '', old('_servicio')) }}', true);</script>
@endif
@endpush
