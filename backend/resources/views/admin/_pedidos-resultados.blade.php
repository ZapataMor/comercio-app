{{--
    Zona «resultados» de los pedidos del administrador: con ?parcial=resultados
    llega solo esto (Parcial::o). Lleva lo que depende de los filtros: el
    total, el enlace del CSV, la tabla y la paginación.
--}}
@php
    $enNegocio = isset($contextoNegocio);
    $limpio = $enNegocio ? route('admin.negocio', [$contextoNegocio, 'seccion' => 'pedidos']) : route('admin.pedidos');
@endphp
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
<p>Fechas según {{ request('fecha')==='resultado'?'entrega o cancelación (creación para pedidos en curso)':'creación del pedido' }}. {{ $total }} resultados · Total de entregados en esta selección: $ {{ number_format($ventas,0,',','.') }} COP</p>
<p><a class="button" href="{{ $enNegocio ? route('admin.negocio.exportar', ['negocio'=>$contextoNegocio->id, ...request()->only(['estado','buscar','desde','hasta','demorados','fecha'])]) : route('admin.exportar', request()->only(['estado','buscar','desde','hasta','negocio','demorados','fecha'])) }}">Descargar CSV para Excel</a></p>
@if($pedidos->isEmpty())
    {{-- Dos vacíos distintos: nada con estos filtros (y cómo quitarlos) o nada todavía. --}}
    @if($filtrado)
        <div class="card vacio-filtros"><p>No hay pedidos con estos filtros.</p><a href="{{ $limpio }}" data-parcial-nav>Quitar filtros</a></div>
    @else
        <p class="card">{{ $enNegocio ? 'Este negocio todavía no tiene pedidos.' : 'No hay pedidos en curso en este momento.' }}</p>
    @endif
@else
<div class="table-wrap"><table><thead><tr><th>Pedido / fecha</th><th>Negocio / cliente</th><th>Estado</th><th>Domiciliario</th><th>Total COP</th></tr></thead><tbody>
@foreach($pedidos as $p)<tr><td><a href="{{ $enNegocio ? route('admin.negocio.pedido', [$contextoNegocio,$p]) : route('admin.pedido',$p) }}">{{ $p->codigo }}</a><small>{{ $p->created_at->format('d/m/Y H:i') }}</small></td><td>{{ $p->nombreNegocio() }}<small>{{ $p->cliente?->nombre_completo }}</small></td><td>{{ $p->estadoLabel() }}@if(in_array($p->estado,\App\Models\Pedido::EN_CURSO))<small>{{ (int)$p->updated_at->diffInMinutes(now()) }} min sin cambios</small>@endif</td><td>{{ $p->domiciliario?->nombre_completo ?? 'Sin asignar' }}</td><td>$ {{ number_format($p->total,0,',','.') }}</td></tr>
@endforeach</tbody></table></div>
@endif
{{ $pedidos->links('negocio._paginas') }}
