{{-- Zona «barrios»: la paginación cambia solo la tabla y se refresca en vivo cuando se sugiere, aprueba o rechaza uno. --}}
<div class="table-wrap"><table><thead><tr><th>Barrio</th><th>Sugerido por</th><th>Estado / acciones</th></tr></thead><tbody>
@forelse($barrios as $b)
<tr><td><strong>{{ $b->nombre }}</strong></td><td>{{ $b->creador?->nombre_completo ?? '—' }}</td><td>@if($b->aprobado)<span class="badge badge-exito">Aprobado</span>@else<div class="inline-actions"><span class="badge">Pendiente</span>@include('admin._accion',['accion'=>'aprobar-barrio','id'=>$b->id,'label'=>'Aprobar']) @include('admin._accion',['accion'=>'rechazar-barrio','id'=>$b->id,'label'=>'Rechazar'])</div>@endif</td></tr>
@empty
<tr><td colspan="3" class="celda-vacia">Sin barrios.</td></tr>
@endforelse
</tbody></table></div>{{ $barrios->links('negocio._paginas') }}
