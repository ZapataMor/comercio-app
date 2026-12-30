@extends('layouts.app')
@section('titulo', 'Ficha del usuario')
@section('contenido')
<x-admin.volver :href="route('admin.usuarios')">Usuarios</x-admin.volver>
<x-admin.encabezado titulo="Ficha del usuario" />
<div class="card">
    <div class="card-cabeza"><h2>{{ $usuario->nombre_completo }}</h2><span @class(['badge', $usuario->suspendido_at ? 'badge-peligro' : 'badge-exito'])>{{ $usuario->suspendido_at ? 'Suspendido' : 'Activo' }}</span></div>
    <dl class="ficha-datos">
        <div><dt>Usuario</dt><dd>{{ $usuario->username ?: 'Sin usuario' }}</dd></div>
        <div><dt>Correo</dt><dd>{{ $usuario->email ?? 'Sin correo' }}</dd></div>
        <div><dt>Teléfono</dt><dd>{{ $usuario->telefono ?? 'Sin teléfono' }}</dd></div>
        <div><dt>Tipo de cuenta</dt><dd>{{ \App\Models\User::TIPOS[$usuario->tipoCuenta()] }}</dd></div>
        <div><dt>Estado</dt><dd>{{ $usuario->suspendido_at ? 'Suspendido: '.$usuario->motivo_suspension : 'Activo' }}</dd></div>
    </dl>
    <p><a href="{{ route('admin.historial', ['usuario' => $usuario->id]) }}">Ver su historial de actividad</a></p>
@if($usuario->id !== auth()->id())
@include('admin._accion',['accion'=>$usuario->suspendido_at?'reactivar':'suspender','id'=>$usuario->id,'motivo'=>!$usuario->suspendido_at,'label'=>$usuario->suspendido_at?'Reactivar cuenta':'Suspender cuenta'])
@endif
</div>
<div class="card"><h2>Pedidos como cliente o domiciliario</h2><div data-parcial="pedidos" data-parcial-vivo="pedidos">@include('admin._usuario-pedidos')</div></div>
@endsection
