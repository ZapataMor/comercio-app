@props(['reputacion'])
<span @class(['badge', match (true) { $reputacion['vetado'] => 'badge-peligro', $reputacion['nivel'] === 'riesgo' => 'badge-aviso', $reputacion['nivel'] === 'nuevo' => 'badge-neutro', $reputacion['nivel'] === 'regular' => 'badge-info', default => 'badge-exito' }])>{{ $reputacion['nivel_label'] }}</span>
