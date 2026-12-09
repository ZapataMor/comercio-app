@extends('layouts.app')
@section('titulo', 'Resumen de operación')
@section('contenido')
@include('admin._nav')
<h1>Resumen de operación</h1>
<div data-parcial="resumen" data-parcial-vivo="emergencias pedidos reportes resenas usuarios perfil negocio">
    @include('admin._resumen')
</div>
@endsection
