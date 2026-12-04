@extends('layouts.negocio')
@section('titulo', 'Reseñas')
@section('contenido')
<header class="panel-encabezado">
    <span class="panel-ceja">Núcleo</span>
    <h1>Reseñas</h1>
</header>
<section class="bloque">
    <p class="resultados-cuenta" data-parcial-cuenta="resultados" aria-live="polite">{{ $cuentaTexto }}</p>
    {{-- Solo esta parte cambia al pasar de página o cuando llega, se responde u oculta una reseña (panel-parcial.js). --}}
    <div data-parcial="resultados" data-parcial-vivo="resenas">@include('negocio._resenas_resultados')</div>
</section>
@endsection
