{{-- Zona «emergencias»: con ?parcial=emergencias llega solo esto. --}}
<div class="table-wrap"><table><thead><tr><th>Cuándo</th><th>Pidió ayuda</th><th>Conductor</th><th>Viaje</th><th>Seguimiento</th></tr></thead><tbody>
@forelse($emergencias as $e)
@php $v = $e->viaje; $c = $e->conductor; @endphp
<tr>
<td>{{ $e->created_at->format('d/m/Y H:i') }}@if(! $e->atendida_at)<br><span class="badge badge-peligro">Sin atender</span>@endif</td>
<td>{{ $e->user?->nombre_completo ?? 'Cuenta eliminada' }} ({{ $e->user_id === $e->conductor_id ? 'conductor' : 'pasajero' }})<small>@if($e->user?->telefono)<a href="tel:{{ $e->user->telefono }}">{{ $e->user->telefono }}</a>@endif</small>
@if($v->para_nombre)<small>Viaja {{ $v->para_nombre }}: <a href="tel:{{ $v->para_telefono }}">{{ $v->para_telefono }}</a></small>@endif
@if($e->user_id === $e->conductor_id)<small>Pasajero: {{ $v->pasajero?->nombre_completo }} {{ $v->pasajero?->telefono }}</small>@endif</td>
<td>{{ $c?->nombre_completo ?? 'Cuenta eliminada' }}<small>{{ $c?->conductor?->descripcion() }}</small><small>@if($c?->telefono)<a href="tel:{{ $c->telefono }}">{{ $c->telefono }}</a>@endif</small></td>
<td>Hacia {{ $v->destino_texto }}<small>@if($e->lat)<a href="https://www.openstreetmap.org/?mlat={{ $e->lat }}&mlon={{ $e->lng }}#map=17/{{ $e->lat }}/{{ $e->lng }}" target="_blank" rel="noopener">Dónde iba en ese momento</a>@endif</small></td>
<td>@if($e->atendida_at)<span class="badge badge-exito">Atendida</span> {{ $e->nota }}<small>{{ $e->atendida_at->format('d/m/Y H:i') }}</small>@else
<form method="POST" action="{{ route('admin.accion', ['atender-emergencia', $e->id]) }}" class="action-form">@csrf<label>¿Qué pasó?<input name="motivo" required maxlength="255"></label><button>Ya la atendí</button></form>@endif</td>
</tr>
@empty
<tr><td colspan="5" class="celda-vacia">No hay emergencias.</td></tr>
@endforelse
</tbody></table></div>
{{ $emergencias->links('negocio._paginas') }}
