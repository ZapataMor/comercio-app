{{--
    Zona «resumen»: los números del tablero. Con ?parcial=resumen llega solo
    esto; «Actualizar» y los cambios en vivo (pedidos, reportes, reseñas,
    cuentas y negocios) lo vuelven a pedir sin recargar.
--}}
<p class="muted">{{ now()->format('d/m/Y H:i') }} · <a href="{{ route('admin.panel') }}" data-parcial-nav>Actualizar</a></p>
@if($stats['emergencias_sin_atender'] > 0)
<div class="card admin-error" role="alert"><p><strong>{{ $stats['emergencias_sin_atender'] }} {{ $stats['emergencias_sin_atender'] === 1 ? 'emergencia' : 'emergencias' }} de Transporte sin atender.</strong> Llama a la persona cuanto antes.</p><a href="{{ route('admin.emergencias') }}">Ver emergencias →</a></div>
@endif
@if($stats['negocios_por_aprobar'] > 0)
<div class="card revision-negocio"><p><strong>{{ $stats['negocios_por_aprobar'] }} {{ $stats['negocios_por_aprobar'] === 1 ? 'negocio nuevo espera' : 'negocios nuevos esperan' }} tu revisión.</strong> El público no los ve hasta que los apruebes.</p><a href="{{ route('admin.negocios') }}">Revisar negocios →</a></div>
@endif
@if($stats['conductores_por_aprobar'] > 0)
<div class="card revision-negocio"><p><strong>{{ $stats['conductores_por_aprobar'] }} {{ $stats['conductores_por_aprobar'] === 1 ? 'conductor espera' : 'conductores esperan' }} tu revisión.</strong> No pueden llevar pasajeros hasta que los apruebes.</p><a href="{{ route('admin.conductores') }}">Revisar conductores →</a></div>
@endif
<div class="stats">
@foreach(['pedidos_en_curso'=>['Pedidos en curso','pedidos'],'demorados'=>['Sin cambios hace 30 min o más','pedidos'],'reportes_pendientes'=>['Reportes pendientes','reportes'],'resenas_reportadas'=>['Reseñas reportadas','resenas'],'entregados_hoy'=>['Entregados hoy','pedidos'],'cancelados_hoy'=>['Cancelados hoy','pedidos'],'usuarios'=>['Usuarios','usuarios'],'negocios_activos'=>['Negocios abiertos','negocios']] as $key=>[$label,$ruta])
<a class="card" href="{{ route('admin.'.$ruta, match($key) {'entregados_hoy'=>['estado'=>'entregado','fecha'=>'resultado','desde'=>now()->toDateString(),'hasta'=>now()->toDateString()], 'cancelados_hoy'=>['estado'=>'cancelado','fecha'=>'resultado','desde'=>now()->toDateString(),'hasta'=>now()->toDateString()], 'demorados'=>['demorados'=>1], 'negocios_activos'=>['abiertos'=>1], default=>[]}) }}"><strong class="stat">{{ $stats[$key] }}</strong><span>{{ $label }}</span></a>
@endforeach
</div>
<div class="card"><h2>Ventas de pedidos entregados</h2><p class="stat">$ {{ number_format($stats['ventas_hoy'], 0, ',', '.') }} <small>COP hoy</small></p><p>Este mes: $ {{ number_format($stats['ventas_mes'], 0, ',', '.') }} COP · Incluye domicilio.</p><a href="{{ route('admin.pedidos', ['estado'=>'entregado']) }}">Consultar historial y exportar →</a></div>
<p class="muted">La alerta de 30 minutos sirve para revisión; no implica por sí sola un incumplimiento.</p>
