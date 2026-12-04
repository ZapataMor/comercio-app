@extends('layouts.negocio')
@section('titulo', 'Agenda')
@section('contenido')
<header class="panel-encabezado">
    <span class="panel-ceja">Núcleo</span>
    <h1>Agenda</h1>
</header>
<section class="bloque">
    <p class="resultados-cuenta" data-parcial-cuenta="resultados" aria-live="polite">{{ $cuentaTexto }}</p>
    {{-- Solo esta parte cambia al pasar de página o cuando se reserva, confirma o cancela una cita (panel-parcial.js). --}}
    <div data-parcial="resultados" data-parcial-vivo="citas">@include('negocio._agenda_resultados')</div>
</section>
@endsection
