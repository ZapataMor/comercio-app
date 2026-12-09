<nav class="admin-nav" aria-label="Administración">
<div class="nav-label">PROBADORES</div>
@php $activa = request()->routeIs('admin.pre-registros*'); @endphp
<a href="{{ route('admin.pre-registros') }}" @class(['selected'=>$activa]) @if($activa) aria-current="page" @endif>Pre-registros <span class="nav-cuenta">{{ \App\Models\PreRegistro::count() }}</span></a>
<div class="nav-label">OPERACIÓN</div>
@foreach(['panel'=>'Resumen','usuarios'=>'Usuarios','negocios'=>'Negocios','mapa'=>'Domiciliarios','conductores'=>'Conductores','transporte'=>'Tarifas de transporte','lugares'=>'Lugares cercanos','emergencias'=>'Emergencias','reportes'=>'Reportes','categorias'=>'Categorías','configuracion'=>'Configuración','gestion'=>'Vitrina Gestión','auditoria'=>'Registro de acciones'] as $ruta=>$label)
@php $activa = request()->routeIs('admin.'.$ruta) || ($ruta==='negocios' && request()->routeIs('admin.negocio*')) || ($ruta==='gestion' && request()->routeIs('admin.gestion*')); @endphp
<a href="{{ route('admin.'.$ruta) }}" @class(['selected'=>$activa]) @if($activa) aria-current="page" @endif>{{ $label }}</a>
@endforeach
</nav>
