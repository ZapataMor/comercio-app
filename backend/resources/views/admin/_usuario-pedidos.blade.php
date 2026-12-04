{{-- Zona «pedidos» de la ficha del usuario: la paginación cambia solo esto y se refresca en vivo. --}}
@forelse($pedidos as $p)<p><a href="{{ route('admin.pedido',$p) }}">{{ $p->codigo }}</a> · {{ $p->estadoLabel() }} · {{ $p->created_at->format('d/m/Y') }}</p>@empty<p>Sin pedidos.</p>@endforelse
{{ $pedidos->links('negocio._paginas') }}
