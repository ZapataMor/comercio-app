@extends('layouts.app')
@section('titulo', 'Emergencias')
@section('contenido')
@include('admin._nav')
<h1>Emergencias de Transporte</h1>
<p class="muted">Personas que tocaron «Llamar al 123» durante un viaje. Llámalas para saber si están bien y anota qué pasó.</p>
<div data-parcial="emergencias" data-parcial-vivo="emergencias">
    @include('admin._emergencias-lista')
</div>
@endsection
