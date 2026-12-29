{{-- Zona «resultados» de Tiendas eliminadas: con ?parcial=resultados llega solo esto. --}}
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
@if($negocios->isEmpty())
    @if(filled(request('buscar')))
        <x-admin.vacio icono="buscar" class="vacio-filtros"><p>Ninguna tienda eliminada se llama así.</p><a href="{{ route('admin.negocios.eliminados') }}" data-parcial-nav>Quitar filtros</a></x-admin.vacio>
    @else
        <x-admin.vacio icono="negocios"><p>No hay tiendas eliminadas.</p></x-admin.vacio>
    @endif
@else
<div class="table-wrap"><table>
    <thead><tr><th>Tienda</th><th>Propietario</th><th>Eliminada</th><th>Motivo</th><th>Acciones</th></tr></thead>
    <tbody>
    @foreach($negocios as $n)
        <tr>
            <td><a href="{{ route('admin.negocio', $n) }}">{{ $n->nombre }}</a><small>{{ $n->rechazo_definitivo ? 'Rechazada al revisarla' : $n->productos_count.' '.($n->productos_count === 1 ? 'producto' : 'productos') }}</small></td>
            <td>@if($n->user)<a href="{{ route('admin.usuario', $n->user) }}">{{ $n->user->nombre_completo }}</a>@else<span class="muted">Sin propietario</span>@endif</td>
            <td>{{ $n->eliminado_at->format('d/m/Y, g:i a') }}@if($n->eliminadoPor)<small>Por {{ $n->eliminadoPor->nombre_completo }}</small>@endif</td>
            <td>{{ $n->eliminado_motivo }}</td>
            <td>@include('admin._accion', ['accion' => 'restaurar-negocio', 'id' => $n->id, 'label' => 'Restaurar', 'confirmar' => $n->preguntaRestaurar()])</td>
        </tr>
    @endforeach
    </tbody>
</table></div>
@endif
{{ $negocios->links('negocio._paginas') }}
