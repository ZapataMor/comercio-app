@extends('layouts.app')
@section('titulo', 'Pre-registros')
@section('contenido')
@php
    use App\Models\PreRegistro;
    $filtroUrl = fn (string $f) => route('admin.pre-registros', array_filter(['filtro' => $f === 'todos' ? null : $f, 'buscar' => request('buscar')]));
    $buscando = filled(request('buscar'));
@endphp

<x-admin.encabezado titulo="Pre-registros">
    Personas, negocios y propiedades que llegaron del formulario público <a href="{{ route('pre-registro') }}" target="_blank" rel="noopener">{{ url('/pre-registro') }}</a>. No son cuentas: cada persona crea la suya en la app con su celular.
    <x-slot:acciones><a class="button secundario" href="{{ route('admin.pre-registros.exportar', request()->only(['filtro', 'buscar'])) }}"><x-admin.icono nombre="descargar" :tamano="18" />Descargar en Excel</a></x-slot:acciones>
</x-admin.encabezado>

<div class="stats prereg-stats">
    @foreach(\App\Http\Controllers\Web\PreRegistroController::FILTROS as $clave => $texto)
        <a href="{{ $filtroUrl($clave) }}" @class(['card', 'prereg-filtro', 'activo' => $filtro === $clave]) @if($filtro === $clave) aria-current="true" @endif>
            <span class="rotulo-dato">{{ $texto }}</span>
            <strong class="stat">{{ $cuentas[$clave] }}</strong>
        </a>
    @endforeach
</div>
<p class="muted prereg-resumen">En total dejaron {{ $productos }} {{ $productos === 1 ? 'producto' : 'productos' }} y {{ $servicios }} {{ $servicios === 1 ? 'servicio' : 'servicios' }}.</p>

<form class="filters" method="GET" action="{{ route('admin.pre-registros') }}">
    @if($filtro !== 'todos')<input type="hidden" name="filtro" value="{{ $filtro }}">@endif
    <label>Buscar<input type="search" name="buscar" value="{{ request('buscar') }}" maxlength="100" placeholder="Nombre, celular, barrio o negocio"></label>
    <button>Buscar</button>
    @if($buscando)<a href="{{ route('admin.pre-registros', $filtro === 'todos' ? [] : ['filtro' => $filtro]) }}">Quitar búsqueda</a>@endif
</form>

<section class="card prereg-mapa-caja" aria-label="Mapa de los pre-registros">
    <div id="prereg-mapa" data-puntos="{{ $puntos->toJson() }}"></div>
    <div class="prereg-leyenda">
        <span><i class="prereg-punto casa"></i> Casas</span>
        <span><i class="prereg-punto negocio"></i> Negocios</span>
        <span><i class="prereg-punto propiedad"></i> Propiedades</span>
        <span class="muted">{{ $puntos->count() }} {{ $puntos->count() === 1 ? 'punto' : 'puntos' }}</span>
    </div>
    <p id="prereg-mapa-estado" role="status" class="muted"></p>
</section>

<div class="table-wrap"><table class="prereg-tabla">
<caption>{{ $registros->total() }} {{ $registros->total() === 1 ? 'persona' : 'personas' }}@if($filtro !== 'todos') · {{ \App\Http\Controllers\Web\PreRegistroController::FILTROS[$filtro] }}@endif @if($buscando) · «{{ request('buscar') }}»@endif</caption>
<thead><tr><th>Persona</th><th>Dónde vive</th><th>Negocio</th><th>Productos y servicios</th><th>Propiedades</th><th>Llegó</th></tr></thead>
<tbody>
@forelse($registros as $r)
@php $n = $r->negocio; @endphp
<tr>
<td>
    <a href="{{ route('admin.pre-registros.ver', $r) }}"><strong>{{ $r->nombreCompleto() }}</strong></a>
    <small><a href="https://wa.me/57{{ $r->telefono }}" target="_blank" rel="noopener">{{ $r->telefono }}</a> · WhatsApp</small>
    @if($r->email)<small>{{ $r->email }}</small>@endif
    @if(isset($conCuenta[$r->telefono]))<small><span class="badge badge-exito">Ya tiene cuenta</span></small>@endif
</td>
<td>
    {{ $r->direccion }}
    <small>{{ $r->barrio }}@if($r->indicaciones) · {{ $r->indicaciones }}@endif</small>
    <small><a href="{{ PreRegistro::enlaceMapa($r->lat, $r->lng) }}" target="_blank" rel="noopener">Ver en el mapa</a></small>
</td>
<td>
    @if($n)
        <strong>{{ $n['nombre'] }}</strong>
        <small>{{ $n['tipo'] }} · {{ PreRegistro::OFERTAS[$r->oferta] ?? '' }}</small>
        <small>{{ $n['direccion'] }} ({{ $n['barrio'] }}) · <a href="{{ PreRegistro::enlaceMapa($n['lat'], $n['lng']) }}" target="_blank" rel="noopener">mapa</a></small>
        <small>{{ $r->textoHorario() }} · {{ $r->textoEntrega() }}@if(! empty($n['foto'])) · con foto @endif</small>
    @else
        <span class="muted">No tiene</span>
    @endif
</td>
<td>
    @if($r->productos)<small><b>Productos:</b> {{ $r->textoProductos() }}</small>@endif
    @if($r->servicios)<small><b>Servicios:</b> {{ $r->textoServicios() }}</small>@endif
    @if(! $r->productos && ! $r->servicios)<span class="muted">—</span>@endif
</td>
<td>
    @forelse($r->propiedades ?? [] as $p)
        <small><b>{{ PreRegistro::TIPOS_PROPIEDAD[$p['tipo']] }}:</b> {{ $p['titulo'] }} · {{ PreRegistro::precioPropiedad($p) }} · {{ $p['barrio'] }}</small>
    @empty
        <span class="muted">No tiene</span>
    @endforelse
</td>
<td>{{ $r->created_at->timezone(config('app.timezone'))->format('d/m/Y') }}<small>{{ $r->created_at->timezone(config('app.timezone'))->format('g:i a') }}</small><small><a href="{{ route('admin.pre-registros.ver', $r) }}">Ver todo</a></small></td>
</tr>
@empty
<tr><td colspan="6" class="celda-vacia">@if($buscando || $filtro !== 'todos')No hay pre-registros con ese filtro.@else Todavía no ha llegado ningún pre-registro.@endif</td></tr>
@endforelse
</tbody></table></div>
{{ $registros->links('negocio._paginas') }}

<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" defer></script>
<script src="{{ asset('admin-pre-registros.js') }}?v={{ filemtime(public_path('admin-pre-registros.js')) }}" defer></script>
@endsection
