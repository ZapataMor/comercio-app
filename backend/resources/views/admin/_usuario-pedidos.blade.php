{{-- Zona «pedidos» de la ficha del usuario: la paginación cambia solo esto y se refresca en vivo. --}}
@if($pedidos->isEmpty())<p class="muted">Sin pedidos.</p>@else
<ul class="pedidos-lista">
@foreach($pedidos as $p)<li><a href="{{ route('admin.pedido',$p) }}">{{ $p->codigo }}</a><x-admin.estado-pedido :pedido="$p" /><span class="al-final">{{ $p->created_at->format('d/m/Y') }}</span></li>@endforeach
</ul>
@endif
{{ $pedidos->links('negocio._paginas') }}
