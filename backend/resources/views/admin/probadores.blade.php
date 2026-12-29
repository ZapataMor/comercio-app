@extends('layouts.app')
@section('titulo', 'Probadores')
@section('contenido')
@php($hoy = now()->toDateString())
<x-admin.encabezado titulo="Probadores">Qué días entró cada persona a la app. Se marca solo con lo que hace cada una; toca un día para cambiarlo a mano. Salen las cuentas reales, sin las de prueba.</x-admin.encabezado>

<form class="filters" method="GET" action="{{ route('admin.probadores') }}">
    <label>Desde el día<input type="date" name="desde" value="{{ $desde->toDateString() }}" max="{{ $hoy }}"></label>
    <label>Hasta el día<input type="date" name="hasta" value="{{ $hasta->toDateString() }}" max="{{ $hoy }}"></label>
    <button>Ver</button>
    @if(request()->hasAny(['desde', 'hasta']))<a href="{{ route('admin.probadores') }}">Toda la prueba</a>@endif
</form>

<ul class="prob-leyenda" aria-label="Qué significa cada marca">
    <li><span class="prob-dia prob-si" aria-hidden="true">✓</span>Entró</li>
    <li><span class="prob-dia prob-no" aria-hidden="true">✕</span>No entró</li>
    <li><span class="prob-dia prob-vacio" aria-hidden="true"></span>Sin datos, o el día no ha terminado</li>
    <li><span class="prob-dia prob-si prob-manual" aria-hidden="true">✓</span>Con punto: lo marcaste tú</li>
</ul>

@if($filas->isEmpty())
    <x-admin.vacio icono="usuarios"><p>No hay probadores en la tabla.</p></x-admin.vacio>
@else
<p class="resultados-cuenta">{{ $filas->count() }} {{ $filas->count() === 1 ? 'probador' : 'probadores' }}</p>
<p class="aviso aviso-peligro" id="prob-error" role="alert" hidden></p>
<div class="prob-caja" tabindex="0" role="region" aria-label="Tabla de días por probador">
<table class="prob-tabla" id="prob-tabla" data-url="{{ route('admin.probadores.marcar') }}" data-desde="{{ $desde->toDateString() }}" data-hasta="{{ $hasta->toDateString() }}">
    <thead><tr>
        <th scope="col">Probador</th>
        @foreach($dias as $dia)
            <th scope="col" @class(['prob-hoy' => $dia->toDateString() === $hoy])><small>{{ $dia->toDateString() === $hoy ? 'hoy' : rtrim($dia->locale('es')->isoFormat('ddd'), '.') }}</small>{{ $dia->format('d/m') }}</th>
        @endforeach
        <th scope="col">Días</th>
        <th scope="col"><span class="solo-lector">Quitar</span></th>
    </tr></thead>
    <tbody>
    @foreach($filas as $f)
        <tr>
            <th scope="row"><a href="{{ route('admin.usuario', $f['persona']) }}">{{ $f['persona']->nombre_completo }}</a></th>
            @foreach($dias as $dia)<td>@include('admin._probadores-celda', ['persona' => $f['persona'], 'celda' => $f['celdas'][$dia->toDateString()]])</td>@endforeach
            <td class="prob-total" data-total="{{ $f['persona']->id }}">{{ $f['total'] }}</td>
            <td><form method="POST" action="{{ route('admin.probadores.quitar', $f['persona']) }}" data-confirm="¿Quitar a {{ $f['persona']->nombre_completo }} de la tabla? Su cuenta sigue igual y puedes volver a ponerla.">@csrf<button class="prob-quitar" aria-label="Quitar a {{ $f['persona']->nombre_completo }} de la tabla">Quitar</button></form></td>
        </tr>
    @endforeach
    </tbody>
    <tfoot><tr>
        <th scope="row">Entraron</th>
        @foreach($porDia as $fecha => $n)<td class="prob-total" data-dia="{{ $fecha }}">{{ $n }}</td>@endforeach
        <td></td><td></td>
    </tr></tfoot>
</table>
</div>
@endif

@if($excluidos->isNotEmpty())
<details class="card prob-fuera">
    <summary>Fuera de la tabla ({{ $excluidos->count() }})</summary>
    <ul>
    @foreach($excluidos as $persona)
        <li><a href="{{ route('admin.usuario', $persona) }}">{{ $persona->nombre_completo }}</a>
            <form method="POST" action="{{ route('admin.probadores.volver', $persona) }}">@csrf<button class="secundario">Volver a poner</button></form></li>
    @endforeach
    </ul>
</details>
@endif
@endsection
@push('pie')<script src="{{ asset('admin-probadores.js') }}?v={{ filemtime(public_path('admin-probadores.js')) }}"></script>@endpush
