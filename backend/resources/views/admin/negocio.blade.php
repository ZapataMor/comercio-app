@extends('layouts.app')
@section('titulo', $negocio->nombre)
@section('contenido')
@include('admin._nav')
<p><a href="{{ route('admin.negocios') }}">← Todos los negocios</a></p>
<header class="negocio-ficha-header">
    @include('admin._foto', ['rutaFoto'=>$negocio->imagen, 'textoFoto'=>'Imagen de '.$negocio->nombre, 'claseFoto'=>'negocio-portada'])
    <div><span class="muted">NEGOCIO #{{ $negocio->id }}</span><h1>{{ $negocio->nombre }}</h1>
        <p>{{ \App\Support\HorarioNegocio::estadoTexto($negocio) }} · {{ $negocio->barrio ?: 'Sin barrio' }}</p>
        <p>{{ $negocio->tiposNegocio->pluck('nombre')->join(' · ') ?: $negocio->categoria }}</p>
        @if($negocio->archivado_at)<span class="badge">Archivado</span>@endif
        @if($negocio->desactivado_at)<span class="badge">Desactivado</span>@endif
        @if($negocio->vetado_at)<span class="badge">Vetado</span>@endif
    </div>
</header>
{{--
    En vivo: la sección se vuelve a pedir si cambian los datos del negocio o
    su reputación (sea cual sea la pestaña, porque la zona es la misma al
    cambiar de pestaña). Pedidos y Reseñas se refrescan en su propia zona.
--}}
<div data-parcial="seccion" data-parcial-vivo="negocio reputacion">
    @include('admin._negocio-seccion')
</div>
@endsection
