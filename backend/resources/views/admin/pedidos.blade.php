@extends('layouts.app')
@section('titulo', 'Pedidos e historial')
@section('contenido')
<x-admin.encabezado titulo="Pedidos e historial" />
@include('admin._pedidos-contenido')
@endsection
