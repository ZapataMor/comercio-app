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
<div class="resultados-barra">
<p>Fechas según {{ request('fecha')==='resultado'?'entrega o cancelación (creación para pedidos en curso)':'creación del pedido' }}. {{ $total }} resultados · Total de entregados en esta selección: <strong>$ {{ number_format($ventas,0,',','.') }} COP</strong></p>
<a class="button secundario" href="{{ $enNegocio ? route('admin.negocio.exportar', ['negocio'=>$contextoNegocio->id, ...request()->only(['estado','entrega','buscar','desde','hasta','demorados','fecha'])]) : route('admin.exportar', request()->only(['estado','entrega','buscar','desde','hasta','negocio','demorados','fecha'])) }}"><x-admin.icono nombre="descargar" :tamano="18" />Descargar CSV para Excel</a>
</div>
@if($pedidos->isEmpty())
    {{-- Dos vacíos distintos: nada con estos filtros (y cómo quitarlos) o nada todavía. --}}
    @if($filtrado)
        <x-admin.vacio icono="buscar" class="vacio-filtros"><p>No hay pedidos con estos filtros.</p><a href="{{ $limpio }}" data-parcial-nav>Quitar filtros</a></x-admin.vacio>
    @else
        <x-admin.vacio icono="pedidos"><p>{{ $enNegocio ? 'Este negocio todavía no tiene pedidos.' : 'No hay pedidos en curso en este momento.' }}</p></x-admin.vacio>
    @endif
@else
<div class="table-wrap"><table><thead><tr><th>Pedido / fecha</th><th>Negocio / cliente</th><th>Estado</th><th>Entrega</th><th>Domiciliario</th><th class="numero">Total COP</th></tr></thead><tbody>
@foreach($pedidos as $p)<tr><td><a href="{{ $enNegocio ? route('admin.negocio.pedido', [$contextoNegocio,$p]) : route('admin.pedido',$p) }}">{{ $p->codigo }}</a><small>{{ $p->created_at->format('d/m/Y H:i') }}</small></td><td>{{ $p->nombreNegocio() }}<small>{{ $p->cliente?->nombre_completo }}</small></td><td><x-admin.estado-pedido :pedido="$p" />@if(in_array($p->estado,\App\Models\Pedido::EN_CURSO))<small>{{ (int)$p->updated_at->diffInMinutes(now()) }} min sin cambios</small>@endif</td><td>{{ \App\Models\Pedido::TIPO_ENTREGA_LABEL[$p->tipo_entrega] }}</td><td>@if($p->domiciliario){{ $p->domiciliario->nombre_completo }}@elseif($p->paraRecoger())<span class="muted">No necesita</span>@else<span class="muted">Sin asignar</span>@endif</td><td class="numero">$ {{ number_format($p->total,0,',','.') }}</td></tr>
@endforeach</tbody></table></div>
@endif
{{ $pedidos->links('negocio._paginas') }}
