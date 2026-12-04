@extends('layouts.negocio')
@section('titulo', 'Inventario y producción')
{{-- Clave de la página: las pestañas del módulo la cambian sin recargar. --}}
@section('raiz', 'inventario.'.$tipo)
@section('contenido')
@php
    use App\Models\InventarioArticulo;
    $esHerramienta = $tipo === 'herramienta';
    $nuevoTexto = $esHerramienta ? 'una herramienta' : 'un material';
    $plural = mb_strtolower(InventarioArticulo::TIPOS_PLURAL[$tipo]);
@endphp
<header class="panel-encabezado panel-encabezado-fila">
    <div>
        <span class="panel-ceja">Operación</span>
        <h1>Inventario y producción</h1>
        @if($esHerramienta)
            <p>Lo que se usa y no se gasta: pulidoras, taladros, soldadores, moldes… Cada una tiene su código y su hoja de vida: estado, quién la tiene y sus mantenimientos. Toca una tarjeta para ver las de ese tipo{{ $puedeEditar ? ' o añadir las que llegan' : '' }}.</p>
        @else
            <p>Con lo que se fabrica y lo que se gasta al trabajar: tubos, láminas, pintura, soldadura, harina… Toca una tarjeta para ver toda su información{{ $puedeEditar ? ', registrar entradas y salidas o editarla' : '' }}.</p>
        @endif
    </div>
    @if($puedeEditar)
        <button type="button" class="boton boton-acento" data-abrir="articulo-nuevo">+ Añadir {{ $nuevoTexto }}</button>
    @endif
</header>

@include('negocio._materiales_pestanas', ['seccion' => $tipo])

{{-- Se refresca solo cuando algo cambia (en vivo); «Ver cuáles» filtra la lista sin recargar. --}}
<div data-parcial="resumen" data-parcial-vivo="inventario">@include('negocio._inventario_resumen')</div>

<section class="bloque">
    <div class="catalogo-barra inventario-barra">
        <form method="GET" action="{{ route('negocio.inventario') }}" class="catalogo-filtros" role="search" data-parcial-filtros="resultados">
            @if($esHerramienta)<input type="hidden" name="tipo" value="herramienta">@endif
            <input type="search" name="buscar" autocomplete="off" value="{{ $buscar }}" placeholder="Buscar por nombre, característica…" aria-label="Buscar en {{ $plural }}">
            @if($categorias->isNotEmpty())
                <select name="categoria" aria-label="Filtrar por categoría">
                    <option value="">Todas las categorías</option>
                    @foreach($categorias as $c)<option value="{{ $c }}" @selected($categoria === $c)>{{ $c }}</option>@endforeach
                </select>
            @endif
            <select name="estado" aria-label="Filtrar por estado">
                <option value="">{{ $esHerramienta ? 'Todas' : 'Todas las existencias' }}</option>
                @if($esHerramienta)
                    <option value="vencidos" @selected($estado === 'vencidos')>Mantenimiento vencido o cerca</option>
                    <option value="fuera" @selected($estado === 'fuera')>Alguna en mantenimiento o dañada</option>
                @endif
                <option value="bajos" @selected($estado === 'bajos')>Por acabarse o agotados</option>
                <option value="agotados" @selected($estado === 'agotados')>Solo agotados</option>
            </select>
            @if($sedes->count() > 1)
                <select name="sede" aria-label="Filtrar por sede">
                    <option value="">Todas las sedes</option>
                    @foreach($sedes as $s)<option value="{{ $s->id }}" @selected($sedeFiltro?->id === $s->id)>{{ $s->nombre }}</option>@endforeach
                </select>
            @endif
            {{-- Con JS se filtra al escribir o al cambiar; el botón queda para quien no lo tiene. --}}
            <button class="boton boton-claro boton-chico sin-js">Buscar</button>
            <a class="enlace" href="{{ route('negocio.inventario', array_filter(['tipo' => $esHerramienta ? 'herramienta' : null])) }}" data-parcial-nav="resultados" data-quitar-filtros @unless($filtrado) hidden @endunless>Quitar filtros</a>
        </form>
        <p class="resultados-cuenta" data-parcial-cuenta="resultados" aria-live="polite">{{ $cuentaTexto }}</p>
    </div>

    {{-- Solo esta parte cambia al filtrar, al pasar de página o cuando otro cambia algo (panel-parcial.js). --}}
    <div data-parcial="resultados" data-parcial-vivo="inventario">@include('negocio._inventario_resultados')</div>
</section>

@if($esHerramienta)
    {{-- La hoja de vida de cada herramienta (PUL-01…): se abre encima del modal de su tipo y
         «‹ Pulidora» vuelve a él (panel-inventario.js). Con ?herramienta= llega ya abierta. --}}
    <dialog class="modal modal-hoja" id="herramienta-hoja" aria-labelledby="hoja-titulo" @if($hoja) data-hoja-abierta @endif>
        <div data-parcial="hoja" data-parcial-vivo="inventario">@if($hoja)@include('negocio._herramienta_hoja', $hoja)@endif</div>
    </dialog>
@endif

@if($puedeEditar)
    <dialog class="modal modal-solo-edicion" id="articulo-nuevo" aria-labelledby="articulo-nuevo-titulo">
        <div class="modal-cabeza">
            <h2 id="articulo-nuevo-titulo">Añadir {{ $nuevoTexto }}</h2>
            <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
        </div>
        <div class="modal-edicion">@include('negocio._articulo_form', ['a' => null])</div>
    </dialog>

    {{-- Sugerencias para las características: nombres y, por cada nombre, los valores que ya usó el negocio. --}}
    <datalist id="inv-nombres">@foreach($sugerencias['nombres'] as $n)<option value="{{ $n }}">@endforeach</datalist>
    <datalist id="inv-categorias">@foreach($categorias as $c)<option value="{{ $c }}">@endforeach</datalist>
    <datalist id="inv-proveedores">@foreach($proveedores as $p)<option value="{{ $p }}">@endforeach</datalist>
    @php $listas = []; @endphp
    @foreach($sugerencias['valores'] as $nombre => $valores)
        @php $listas[mb_strtolower($nombre)] = 'inv-valores-'.$loop->index; @endphp
        <datalist id="inv-valores-{{ $loop->index }}">@foreach($valores as $v)<option value="{{ $v }}">@endforeach</datalist>
    @endforeach
    <script type="application/json" id="inv-listas-valores">{!! json_encode((object) $listas, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG) !!}</script>

    <template id="plantilla-caracteristica">
        <li class="caracteristica-fila">
            <input data-car-nombre list="inv-nombres" maxlength="40" placeholder="Ej.: Calibre" aria-label="Característica">
            <input data-car-valor maxlength="80" placeholder="Ej.: 18" aria-label="Valor">
            <button type="button" class="lista-item-quitar" data-car-quitar aria-label="Quitar característica">✕</button>
        </li>
    </template>
@endif
@endsection

@push('pie')
@include('negocio._inventario_scripts')
@if($errors->any() && old('_articulo'))
    {{-- Volvió con errores: reabrir el formulario de ese artículo. --}}
    <script>window.panelCatalogo && window.panelCatalogo.abrir('articulo-{{ preg_replace('/[^0-9a-z]/', '', old('_articulo')) }}', true);</script>
@elseif($errors->any() && old('_herramientas'))
    <script>window.panelCatalogo && window.panelCatalogo.abrir('articulo-{{ (int) old('_herramientas') }}');</script>
@elseif($errors->any() && old('_movimiento'))
    <script>window.panelCatalogo && window.panelCatalogo.abrir('articulo-{{ (int) old('_movimiento') }}');</script>
@endif
@endpush
