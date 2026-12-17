@extends('layouts.app')
@section('titulo', 'Módulos de la app')
@section('contenido')
@include('admin._nav')
@php
    // Tras un error, lo que se había marcado; si no, lo guardado.
    $marcados = old('activos', array_keys(array_filter($estado)));
@endphp
<h1>Módulos de la app</h1>
<p class="muted">Enciende o apaga los catálogos que ven las personas en la app. Uno apagado desaparece de la barra de Explorar y de «Mi espacio»; lo que ya estaba publicado no se borra y vuelve a verse al encenderlo.</p>

<form method="POST" action="{{ route('admin.modulos.guardar') }}" class="card modulos-app" data-confirm="¿Guardar los módulos de la app?">
@csrf @method('PUT')
<h2>Catálogos</h2>
@foreach($modulos as $clave => $m)
<label class="check modulo-app">
    <input type="checkbox" name="activos[]" value="{{ $clave }}" @checked(in_array($clave, $marcados, true))>
    <span><strong>{{ $m['nombre'] }}</strong><br><span class="muted">{{ $m['detalle'] }}</span></span>
</label>
@endforeach
@error('activos')<p class="error-text">{{ $message }}</p>@enderror
<button>Guardar módulos</button>
</form>
<style>.modulos-app{padding:22px}.admin-shell .modulo-app{display:flex;flex-direction:row;align-items:flex-start;font-weight:400;gap:12px;text-align:left;padding:12px 0;border-bottom:1px solid var(--line);margin:0;cursor:pointer}.modulo-app input{width:auto;margin-top:3px;flex-shrink:0}.modulos-app button{margin-top:18px}</style>
@endsection
