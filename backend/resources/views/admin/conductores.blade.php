@extends('layouts.app')
@section('titulo', 'Conductores')
@section('contenido')
<x-admin.encabezado titulo="Conductores de Transporte">Revisa que la cara se vea bien, que la placa de la foto sea la misma que escribió y que la fecha de cada documento sea la de su foto. Nadie lleva pasajeros sin tu aprobación.</x-admin.encabezado>
<p class="resultados-cuenta" data-parcial-cuenta="conductores" aria-live="polite">{{ $cuentaTexto }}</p>
<div data-parcial="conductores" data-parcial-vivo="perfil">
    @include('admin._conductores-lista')
</div>
@endsection
