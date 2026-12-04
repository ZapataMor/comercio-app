@extends('layouts.app')
@section('titulo', 'Reportes')
@section('contenido')
@include('admin._nav')
<h2 class="text-xl font-bold mb-4">Reportes de incumplimiento</h2>
<p class="resultados-cuenta" data-parcial-cuenta="reportes" aria-live="polite">{{ $cuentaTexto }}</p>
<div data-parcial="reportes" data-parcial-vivo="reportes">
    @include('admin._reportes-lista')
</div>
@endsection
