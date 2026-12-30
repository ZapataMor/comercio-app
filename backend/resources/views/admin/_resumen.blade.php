{{--
    Zona «resumen»: los números del tablero. Con ?parcial=resumen llega solo
    esto; «Actualizar» y los cambios en vivo (pedidos, reportes, reseñas,
    cuentas y negocios) lo vuelven a pedir sin recargar.
--}}
@php
    $hoy = now()->toDateString();
    $deHoy = fn (string $estado) => ['estado' => $estado, 'fecha' => 'resultado', 'desde' => $hoy, 'hasta' => $hoy];
    // clave => [texto, ruta, filtros, ícono, ¿pide atención?]
    $ahora = [
        'pedidos_en_curso' => ['Pedidos en curso', 'pedidos', [], 'pedidos', false],
        'demorados' => ['Sin cambios hace 30 min o más', 'pedidos', ['demorados' => 1], 'reloj', true],
        'reportes_pendientes' => ['Reportes pendientes', 'reportes', [], 'quejas', true],
        'resenas_reportadas' => ['Reseñas reportadas', 'resenas', [], 'estrella', true],
    ];
    $dia = [
        'entregados_hoy' => ['Entregados hoy', 'pedidos', $deHoy('entregado'), 'listo', false],
        'cancelados_hoy' => ['Cancelados hoy', 'pedidos', $deHoy('cancelado'), 'cancelado', false],
        'usuarios' => ['Usuarios', 'usuarios', [], 'usuarios', false],
        'negocios_activos' => ['Negocios abiertos', 'negocios', ['abiertos' => 1], 'negocios', false],
    ];
@endphp
<x-admin.encabezado titulo="Resumen de operación">
    {{ now()->format('d/m/Y H:i') }}
    <x-slot:acciones><a class="button secundario" href="{{ route('admin.panel') }}" data-parcial-nav>Actualizar</a></x-slot:acciones>
</x-admin.encabezado>
@if($stats['emergencias_sin_atender'] > 0)
<div class="aviso aviso-peligro" role="alert"><x-admin.icono nombre="alerta" /><p><strong>{{ $stats['emergencias_sin_atender'] }} {{ $stats['emergencias_sin_atender'] === 1 ? 'emergencia' : 'emergencias' }} de Transporte sin atender.</strong> Llama a la persona cuanto antes.</p><a href="{{ route('admin.emergencias') }}">Ver emergencias →</a></div>
@endif
@if($stats['negocios_por_aprobar'] > 0)
<div class="aviso"><x-admin.icono nombre="negocios" /><p><strong>{{ $stats['negocios_por_aprobar'] }} {{ $stats['negocios_por_aprobar'] === 1 ? 'negocio nuevo espera' : 'negocios nuevos esperan' }} tu revisión.</strong> El público no los ve hasta que los apruebes.</p><a href="{{ route('admin.negocios') }}">Revisar negocios →</a></div>
@endif
@if(($stats['domiciliarios_por_aprobar'] ?? 0) > 0)
<div class="aviso"><x-admin.icono nombre="pedidos" /><p><strong>{{ $stats['domiciliarios_por_aprobar'] }} {{ $stats['domiciliarios_por_aprobar'] === 1 ? 'domiciliario espera' : 'domiciliarios esperan' }} tu revisión.</strong> No pueden tomar pedidos hasta que los apruebes.</p><a href="{{ route('admin.domiciliarios') }}">Revisar domiciliarios →</a></div>
@endif
@if($stats['conductores_por_aprobar'] > 0)
<div class="aviso"><x-admin.icono nombre="transporte" /><p><strong>{{ $stats['conductores_por_aprobar'] }} {{ $stats['conductores_por_aprobar'] === 1 ? 'conductor espera' : 'conductores esperan' }} tu revisión.</strong> No pueden llevar pasajeros hasta que los apruebes.</p><a href="{{ route('admin.conductores') }}">Revisar conductores →</a></div>
@endif
<div class="stats">
@foreach($ahora as $key => [$label, $ruta, $filtros, $icono, $atender])
<a @class(['card', 'atender' => $atender && $stats[$key] > 0]) href="{{ route('admin.'.$ruta, $filtros) }}"><span class="rotulo-dato">{{ $label }}<x-admin.icono :nombre="$icono" /></span><strong class="stat">{{ $stats[$key] }}</strong></a>
@endforeach
</div>
<div class="resumen-dia">
    <section class="card resumen-ventas"><h2>Ventas de pedidos entregados</h2><p class="stat">$ {{ number_format($stats['ventas_hoy'], 0, ',', '.') }} <small>COP hoy</small></p><p>Este mes: $ {{ number_format($stats['ventas_mes'], 0, ',', '.') }} COP · Incluye domicilio.</p><a href="{{ route('admin.pedidos', ['estado'=>'entregado']) }}">Consultar historial y exportar →</a></section>
    <div class="stats">
    @foreach($dia as $key => [$label, $ruta, $filtros, $icono, $atender])
    <a class="card" href="{{ route('admin.'.$ruta, $filtros) }}"><span class="rotulo-dato">{{ $label }}<x-admin.icono :nombre="$icono" /></span><strong class="stat">{{ $stats[$key] }}</strong></a>
    @endforeach
    </div>
</div>
<p class="muted">La alerta de 30 minutos sirve para revisión; no implica por sí sola un incumplimiento.</p>
