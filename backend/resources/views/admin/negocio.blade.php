@extends('layouts.app')
@section('titulo', $negocio->nombre)
@section('contenido')
<x-admin.volver :href="route('admin.negocios')">Todos los negocios</x-admin.volver>
<header class="negocio-ficha-header">
    @include('admin._foto', ['rutaFoto'=>$negocio->imagen, 'textoFoto'=>'Imagen de '.$negocio->nombre, 'claseFoto'=>'negocio-portada'])
    <div><span class="negocio-numero">NEGOCIO #{{ $negocio->id }}</span><h1>{{ $negocio->nombre }}</h1>
        <div class="badges">
            <span @class(['badge', $negocio->activo ? 'badge-exito' : 'badge-neutro'])>{{ \App\Support\HorarioNegocio::estadoTexto($negocio) }}</span>
            @if($negocio->archivado_at)<span class="badge badge-neutro">Archivado</span>@endif
            @if($negocio->desactivado_at)<span class="badge badge-peligro">Desactivado</span>@endif
            @if($negocio->vetado_at)<span class="badge badge-peligro">Vetado</span>@endif
        </div>
        <p class="muted">{{ $negocio->barrio ?: 'Sin barrio' }} · {{ $negocio->tiposNegocio->pluck('nombre')->join(' · ') ?: $negocio->categoria }}</p>
        @if($negocio->aprobado_at === null)
            {{-- Revisión: no lo ve el público hasta aprobarlo. --}}
            <div class="aviso revision-negocio">
                @if($negocio->rechazado_at)
                    <p><strong>Esperando corrección.</strong> Le pediste: {{ $negocio->rechazo_motivo }}</p>
                @else
                    <p><strong>En revisión.</strong> El público todavía no lo ve. Revisa sus datos y su catálogo.</p>
                @endif
                @include('admin._accion', ['accion'=>'aprobar-negocio', 'id'=>$negocio->id, 'label'=>'Aprobar y publicar', 'confirmar'=>'¿Publicar «'.$negocio->nombre.'»? Lo verán todos los clientes.'])
                @unless($negocio->rechazado_at)
                    <details><summary>Pedir corrección</summary>
                        @include('admin._accion', ['accion'=>'rechazar-negocio', 'id'=>$negocio->id, 'motivo'=>true, 'label'=>'Enviar al dueño', 'confirmar'=>'¿Pedir al dueño que corrija su negocio?'])
                    </details>
                @endunless
            </div>
        @endif
    </div>
</header>
{{--
    En vivo: la sección se vuelve a pedir si cambian los datos del negocio o
    su reputación (sea cual sea la pestaña, porque la zona es la misma al
    cambiar de pestaña). Pedidos y Reseñas se refrescan en su propia zona.
--}}
<div data-parcial="seccion" data-parcial-vivo="negocio reputacion">
    @include('admin._negocio-seccion')
</div>
{{-- Fuera de la zona en vivo: un refresco no borra lo que se está escribiendo. --}}
<section class="card">
    <h2>Eliminar negocio</h2>
    <p class="muted">Borra para siempre «{{ $negocio->nombre }}» con su catálogo, sus fotos, reseñas, citas, equipo y lo que tenga en Vitrina Gestión. No se puede deshacer. Los pedidos terminados se conservan en el historial de cada cliente, y la cuenta del dueño sigue activa.</p>
    @if($enCurso > 0)
        <p><strong>Ahora no se puede eliminar:</strong> tiene {{ $enCurso === 1 ? '1 pedido en curso' : $enCurso.' pedidos en curso' }}. <a href="{{ route('admin.negocio', [$negocio, 'seccion' => 'pedidos']) }}">Ver sus pedidos</a></p>
    @else
        <details @if($errors->hasAny(['nombre', 'motivo'])) open @endif><summary>Eliminar definitivamente</summary>
            <form method="POST" action="{{ route('admin.accion', ['eliminar-negocio', $negocio->id]) }}" class="action-form" data-confirm="¿Eliminar para siempre «{{ $negocio->nombre }}»? No se puede deshacer.">
                @csrf
                <label>Motivo<input name="motivo" required maxlength="200" value="{{ old('motivo') }}"></label>
                <label>Escribe el nombre del negocio para confirmar<input name="nombre" required maxlength="255" autocomplete="off" placeholder="{{ $negocio->nombre }}"></label>
                <button class="peligro">Eliminar negocio</button>
            </form>
        </details>
    @endif
</section>
@endsection
