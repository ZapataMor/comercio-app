@extends('layouts.app')
@section('titulo', 'Historial de reputación')
@section('contenido')
<x-admin.volver :href="route('admin.reputacion', ['tipo' => $tipo])">Reputación</x-admin.volver>
<x-admin.encabezado titulo="Historial de reputación" />
@include('admin._reputacion-detalle-contenido')
@endsection
