@extends('layouts.app')
@section('titulo', 'Detalle del pedido')
@section('contenido')
<x-admin.volver :href="isset($contextoNegocio) ? route('admin.negocio',[$contextoNegocio,'seccion'=>'pedidos']) : route('admin.pedidos')">{{ isset($contextoNegocio) ? $contextoNegocio->nombre : 'Pedidos' }}</x-admin.volver>
<x-admin.encabezado titulo="Detalle del pedido" />
<div class="card">
    <div class="card-cabeza"><div><h2>{{ $pedido->codigo }}</h2><p>{{ $pedido->created_at->format('d/m/Y H:i') }}</p></div><x-admin.estado-pedido :pedido="$pedido" /></div>
    <dl class="ficha-datos">
        <div><dt>Negocio</dt><dd>{{ $pedido->nombreNegocio() }}@if($pedido->negocio?->telefono) · {{ $pedido->negocio->telefono }}@endif</dd></div>
        <div><dt>Cliente</dt><dd>{{ $pedido->cliente?->nombre_completo }}@if($pedido->telefono_contacto) · {{ $pedido->telefono_contacto }}@endif</dd></div>
        <div><dt>Dirección</dt><dd>{{ $pedido->direccion_entrega }}</dd></div>
        <div><dt>Domiciliario</dt><dd>{{ $pedido->domiciliario?->nombre_completo ?? 'Sin asignar' }}@if($pedido->domiciliario?->telefono) · {{ $pedido->domiciliario->telefono }}@endif</dd></div>
        <div><dt>Pago</dt><dd>{{ $pedido->metodo_pago }} · $ {{ number_format($pedido->total,0,',','.') }} COP</dd></div>
    </dl>
@foreach(['novedad'=>'Novedad','faltante_motivo'=>'Faltantes','motivo_cancelacion'=>'Cancelación','nota_admin'=>'Nota administrativa'] as $campo=>$label)@if($pedido->$campo)<p class="cita"><strong>{{ $label }}:</strong> {{ $pedido->$campo }}</p>@endif @endforeach
</div>
<div class="card"><h2>Productos</h2>
@if($pedido->items->isEmpty())<p class="muted">Sin productos registrados.</p>@else
<ul class="pedidos-lista">@foreach($pedido->items as $item)<li><span><strong>{{ $item->cantidad }} × {{ $item->nombre ?? $item->nombre_producto ?? 'Producto' }}</strong>@if($item->detalle()) <span class="muted">{{ $item->detalle() }}</span>@endif</span><span class="al-final">$ {{ number_format($item->subtotal(),0,',','.') }}</span></li>@endforeach</ul>
@endif
</div>
@if(in_array($pedido->estado,\App\Models\Pedido::EN_CURSO))<div class="card"><h2>Resolver pedido</h2><p class="muted">Confirma lo ocurrido con los participantes antes de cerrarlo.</p><form method="POST" action="{{ route('admin.accion',['cerrar',$pedido->id]) }}" data-confirm="¿Cerrar este pedido con el resultado y motivo indicados?">@csrf<div class="campos"><label>Resultado<select name="resultado"><option value="cancelado">Cancelar</option>@if(in_array($pedido->estado,\App\Models\Pedido::CON_CODIGO_ENTREGA))<option value="entregado">Dar por entregado</option>@endif</select></label><label class="todo">Motivo<textarea name="motivo" required maxlength="255">{{ old('motivo') }}</textarea></label></div><button>Confirmar cierre</button></form></div>@endif
@endsection
