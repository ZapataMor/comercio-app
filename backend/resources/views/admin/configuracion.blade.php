@extends('layouts.app')
@section('titulo', 'Tarifa y barrios')
@section('contenido')
<x-admin.encabezado titulo="Tarifa de domicilio y barrios" />
<div class="card"><h2>Tarifa de domicilio</h2><p class="muted">Aplica únicamente a pedidos nuevos.</p><form method="POST" action="{{ route('admin.accion','tarifa') }}" class="action-form" data-confirm="¿Guardar esta tarifa para los nuevos pedidos?">@csrf<label>Valor en COP<input type="number" name="tarifa_domicilio" min="0" max="100000" step="1" value="{{ old('tarifa_domicilio',$tarifa) }}" required></label><label>Motivo<input name="motivo" required maxlength="255"></label><button>Guardar tarifa</button></form></div>
<h2 class="admin-subtitulo">Barrios</h2>
<div class="card"><h2>Agregar un barrio</h2><p class="muted">Sale de una vez en la lista de barrios de la app y de la web.</p><form method="POST" action="{{ route('admin.accion','crear-barrio') }}" class="action-form">@csrf<label>Nombre del barrio<input name="nombre" required maxlength="100" value="{{ old('nombre') }}" placeholder="Ej: Villa Esperanza"></label><button>Agregar barrio</button></form></div>
<div data-parcial="barrios" data-parcial-vivo="barrios">
    @include('admin._barrios')
</div>
@endsection
