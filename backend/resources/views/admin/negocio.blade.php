@extends('layouts.app')
@section('titulo', $negocio->nombre)
@section('contenido')
@if($negocio->eliminado_at)<x-admin.volver :href="route('admin.negocios.eliminados')">Tiendas eliminadas</x-admin.volver>@else<x-admin.volver :href="route('admin.negocios')">Todos los negocios</x-admin.volver>@endif
<header class="negocio-ficha-header">
    @include('admin._foto', ['rutaFoto'=>$negocio->imagen, 'textoFoto'=>'Imagen de '.$negocio->nombre, 'claseFoto'=>'negocio-portada'])
    <div><span class="negocio-numero">NEGOCIO #{{ $negocio->id }}</span><h1>{{ $negocio->nombre }}</h1>
        <div class="badges">
            @if($negocio->eliminado_at)<span class="badge badge-peligro">{{ $negocio->rechazo_definitivo ? 'Rechazada' : 'Eliminada' }}</span>
            @else<span @class(['badge', $negocio->activo ? 'badge-exito' : 'badge-neutro'])>{{ \App\Support\HorarioNegocio::estadoTexto($negocio) }}</span>@endif
            @if($negocio->archivado_at && ! $negocio->eliminado_at)<span class="badge badge-neutro">Archivado</span>@endif
            @if($negocio->desactivado_at)<span class="badge badge-peligro">Desactivado</span>@endif
            @if($negocio->vetado_at)<span class="badge badge-peligro">Vetado</span>@endif
        </div>
        <p class="muted">{{ $negocio->barrio ?: 'Sin barrio' }} · {{ $negocio->tiposNegocio->pluck('nombre')->join(' · ') ?: $negocio->categoria }}</p>
        @if($negocio->eliminado_at)
            <div class="aviso revision-negocio">
                <p><strong>{{ $negocio->rechazo_definitivo ? 'Rechazada' : 'Eliminada' }} el {{ $negocio->eliminado_at->format('d/m/Y, g:i a') }}@if($negocio->eliminadoPor) por {{ $negocio->eliminadoPor->nombre_completo }}@endif.</strong> Motivo: {{ $negocio->eliminado_motivo }}</p>
                @include('admin._accion', ['accion'=>'restaurar-negocio', 'id'=>$negocio->id, 'label'=>'Restaurar', 'confirmar'=>$negocio->preguntaRestaurar()])
            </div>
        @elseif($negocio->aprobado_at === null)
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
                <details><summary>Rechazar</summary>
                    <p class="muted">No se publicará y el dueño no podrá pedir otra revisión. Le avisamos con el motivo.</p>
                    @include('admin._accion', ['accion'=>'descartar-negocio', 'id'=>$negocio->id, 'motivo'=>true, 'label'=>'Rechazar negocio', 'confirmar'=>'¿Rechazar «'.$negocio->nombre.'»? Pasará a «Tiendas eliminadas».'])
                </details>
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
@if($negocio->eliminado_at)
    <h2>Borrar para siempre</h2>
    <p class="muted">Borra «{{ $negocio->nombre }}» con su catálogo, sus fotos, reseñas, citas, equipo y lo que tenga en Vitrina Gestión. No se puede deshacer. Los pedidos terminados se conservan en el historial de cada cliente, y la cuenta del dueño sigue activa.</p>
    <details @if($errors->has('nombre')) open @endif><summary>Borrar definitivamente</summary>
        <form method="POST" action="{{ route('admin.accion', ['borrar-negocio', $negocio->id]) }}" class="action-form" data-confirm="¿Borrar para siempre «{{ $negocio->nombre }}»? No se puede deshacer.">
            @csrf
            <label>Escribe el nombre de la tienda para confirmar<input name="nombre" required maxlength="255" autocomplete="off" placeholder="{{ $negocio->nombre }}"></label>
            <button class="peligro">Borrar para siempre</button>
        </form>
    </details>
@else
    <h2>Eliminar tienda</h2>
    <p class="muted">Sale de la app y su equipo deja de entrar, pero queda con todos sus datos en «Tiendas eliminadas», donde la puedes restaurar. Sus citas pendientes se cancelan.</p>
    @if($enCurso > 0)
        <p><strong>Ahora no se puede eliminar:</strong> tiene {{ $enCurso === 1 ? '1 pedido en curso' : $enCurso.' pedidos en curso' }}. <a href="{{ route('admin.negocio', [$negocio, 'seccion' => 'pedidos']) }}">Ver sus pedidos</a></p>
    @else
        <details><summary>Eliminar esta tienda</summary>
            @include('admin._accion', ['accion' => 'eliminar-negocio', 'id' => $negocio->id, 'motivo' => true, 'label' => 'Eliminar tienda', 'confirmar' => '¿Eliminar «'.$negocio->nombre.'»? Pasará a «Tiendas eliminadas».'])
        </details>
    @endif
@endif
</section>
@endsection
