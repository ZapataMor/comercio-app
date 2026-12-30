@extends('layouts.app')
@section('titulo', 'Revisión de domiciliarios')
@section('contenido')
<x-admin.encabezado titulo="Revisión de domiciliarios">Revisa que la placa escrita sea la de la foto, que el vehículo sea el mismo en las tres fotos, que la cara se vea sin gorra, casco, gafas oscuras ni tapabocas, y que sea la persona de la cédula. Nadie reparte sin tu aprobación.</x-admin.encabezado>
<p class="resultados-cuenta" data-parcial-cuenta="domiciliarios" aria-live="polite">{{ $cuentaTexto }}</p>
<div data-parcial="domiciliarios" data-parcial-vivo="perfil">
    @include('admin._domiciliarios-lista')
</div>
@endsection
