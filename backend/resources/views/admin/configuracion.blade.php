@extends('layouts.app')
@section('titulo', 'Tarifa y barrios')
@section('contenido')
@include('admin._nav')
<h1>Tarifa de domicilio y barrios</h1>
<div class="card"><h2>Tarifa de domicilio</h2><p>Aplica únicamente a pedidos nuevos.</p><form method="POST" action="{{ route('admin.accion','tarifa') }}" class="action-form" data-confirm="¿Guardar esta tarifa para los nuevos pedidos?">@csrf<label>Valor en COP<input type="number" name="tarifa_domicilio" min="0" max="100000" step="1" value="{{ old('tarifa_domicilio',$tarifa) }}" required></label><label>Motivo<input name="motivo" required maxlength="255"></label><button>Guardar tarifa</button></form></div>
<h2>Barrios</h2><div data-parcial="barrios" data-parcial-vivo="barrios">
    @include('admin._barrios')
</div>
@endsection
