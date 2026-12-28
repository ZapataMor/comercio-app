@extends('layouts.app')
@section('titulo', 'Módulos de la app')
@section('contenido')
@php
    // Tras un error, lo que se había marcado; si no, lo guardado.
    $marcados = old('activos', array_keys(array_filter($estado)));
@endphp
<x-admin.encabezado titulo="Módulos de la app">Enciende o apaga los catálogos que ven las personas en la app. Uno apagado desaparece de la barra de Explorar y de «Mi espacio»; lo que ya estaba publicado no se borra y vuelve a verse al encenderlo.</x-admin.encabezado>

<form method="POST" action="{{ route('admin.modulos.guardar') }}" class="card" data-confirm="¿Guardar los módulos de la app?">
@csrf @method('PUT')
<h2>Catálogos</h2>
<div class="opciones dos">
@foreach($modulos as $clave => $m)
<label class="casilla arriba opcion">
    <input type="checkbox" name="activos[]" value="{{ $clave }}" @checked(in_array($clave, $marcados, true))>
    <span>{{ $m['nombre'] }}<span class="muted">{{ $m['detalle'] }}</span></span>
</label>
@endforeach
</div>
@error('activos')<p class="error-text">{{ $message }}</p>@enderror
<button>Guardar módulos</button>
</form>
@endsection
