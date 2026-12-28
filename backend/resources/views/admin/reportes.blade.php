@extends('layouts.app')
@section('titulo', 'Reportes')
@section('contenido')
<x-admin.encabezado titulo="Reportes de incumplimiento" />
<p class="resultados-cuenta" data-parcial-cuenta="reportes" aria-live="polite">{{ $cuentaTexto }}</p>
<div data-parcial="reportes" data-parcial-vivo="reportes">
    @include('admin._reportes-lista')
</div>
@endsection
