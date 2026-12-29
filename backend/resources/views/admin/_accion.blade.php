{{-- Una acción del administrador (admin.accion). El color del botón sale de lo que hace: lo que quita o frena va en rojo, lo menor en contorno. --}}
@php
    $tono = match (true) {
        in_array($accion, ['suspender', 'vetar', 'ocultar', 'eliminar-categoria', 'rechazar-barrio', 'rechazar-negocio', 'eliminar-negocio', 'descartar-negocio', 'rechazar-conductor', 'rechazar-domiciliario'], true) => 'peligro',
        in_array($accion, ['descartar-reportes', 'anular-evento'], true) => 'secundario',
        default => null,
    };
@endphp
<form method="POST" action="{{ route('admin.accion', [$accion, $id ?? 0]) }}" class="action-form" data-confirm="{{ $confirmar ?? '¿Confirmas esta acción?' }}">
@csrf
@if(isset($tipo))<input type="hidden" name="tipo" value="{{ $tipo }}">@endif
@if($motivo ?? false)<label>Motivo<input name="motivo" required maxlength="200" value="{{ old('motivo') }}"></label>@endif
<button @if($tono) class="{{ $tono }}" @endif>{{ $label }}</button></form>
