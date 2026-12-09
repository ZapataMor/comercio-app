@extends('layouts.app')
@section('titulo', 'Conductores')
@section('contenido')
@include('admin._nav')
<h1>Conductores de Transporte</h1>
<p class="muted">Revisa que la cara se vea bien y que la placa de la foto sea la misma que escribió. Nadie lleva pasajeros sin tu aprobación.</p>
<p class="resultados-cuenta" data-parcial-cuenta="conductores" aria-live="polite">{{ $cuentaTexto }}</p>
<div data-parcial="conductores" data-parcial-vivo="perfil">
    @include('admin._conductores-lista')
</div>
@endsection
