@props(['pedido'])
<span @class(['badge', match ($pedido->estado) {
    'entregado' => 'badge-exito', 'cancelado' => 'badge-peligro', 'pendiente', 'devolviendo' => 'badge-aviso', default => 'badge-info',
}])>{{ $pedido->estadoLabelAdmin() }}</span>
