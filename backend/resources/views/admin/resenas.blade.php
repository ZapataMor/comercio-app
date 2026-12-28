@extends('layouts.app')
@section('titulo', 'Moderación de reseñas')
@section('contenido')
<x-admin.encabezado titulo="Moderación de reseñas" />
@include('admin._resenas-contenido')
@endsection
