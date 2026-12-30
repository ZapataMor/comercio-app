{{-- Zona «negocios» de Vitrina Gestión: con ?parcial=negocios llega solo la tabla y su paginación. --}}
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
    <div class="table-wrap"><table>
        <thead><tr><th>Negocio</th><th>Panel web</th><th>Plantilla</th><th>Módulos opcionales</th><th>Sedes</th></tr></thead>
        <tbody>
        @forelse($negocios as $n)
            <tr>
                <td><a href="{{ route('admin.gestion.negocio', $n) }}">{{ $n->nombre }}</a><small>{{ $n->user?->nombre_completo }}</small></td>
                <td>@if($n->gestion_activa)<span class="badge badge-exito">Encendido</span>@else <span class="badge badge-neutro">Apagado</span>@endif</td>
                <td>{{ $n->plantillaGestion?->nombre ?? '—' }}</td>
                <td>{{ $n->modulos_activos }}</td>
                <td>{{ $n->sedes_activas }}</td>
            </tr>
        @empty
            <tr><td colspan="5" class="celda-vacia">@if($filtrado)No hay negocios con ese filtro. <a href="{{ route('admin.gestion') }}" data-parcial-nav>Quitar filtros</a>@else Todavía no hay negocios.@endif</td></tr>
        @endforelse
        </tbody>
    </table></div>
{{ $negocios->links('negocio._paginas') }}
