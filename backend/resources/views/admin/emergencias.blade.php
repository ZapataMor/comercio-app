@extends('layouts.app')
@section('titulo', 'Emergencias')
@section('contenido')
<x-admin.encabezado titulo="Emergencias de Transporte">Personas que tocaron «Llamar al 123» durante un viaje. Llámalas para saber si están bien y anota qué pasó.</x-admin.encabezado>
<div data-parcial="emergencias" data-parcial-vivo="emergencias">
    @include('admin._emergencias-lista')
</div>
@endsection
