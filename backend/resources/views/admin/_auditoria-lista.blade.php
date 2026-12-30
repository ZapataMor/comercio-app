{{-- Zona «resultados» del registro de acciones: con ?parcial=resultados llega solo esto. --}}
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
@if($acciones->isEmpty() && filled(request('buscar')))
    {{-- Nada con lo que se busca (y cómo quitarlo), distinto de «todavía no hay acciones». --}}
    <x-admin.vacio icono="buscar" class="vacio-filtros"><p>Ninguna acción coincide con «{{ request('buscar') }}».</p><a href="{{ route('admin.auditoria') }}" data-parcial-nav>Quitar filtros</a></x-admin.vacio>
@else
<div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Administrador</th><th>Acción / recurso</th><th>Detalle</th></tr></thead><tbody>@forelse($acciones as $a)<tr><td>{{ $a->created_at }}</td><td>{{ $a->administrador ?? 'Cuenta eliminada' }} (#{{ $a->admin_id }})</td><td><strong>{{ $a->accion }}</strong><small>{{ $a->recurso }}</small></td><td>@foreach(json_decode($a->detalle ?? '{}',true) as $k=>$v)<p><span class="muted">{{ $k }}:</span> {{ is_array($v) ? implode(', ', Arr::flatten($v)) : $v }}</p>@endforeach</td></tr>@empty<tr><td colspan="4" class="celda-vacia">Todavía no hay acciones registradas.</td></tr>@endforelse</tbody></table></div>
@endif
{{ $acciones->links('negocio._paginas') }}
