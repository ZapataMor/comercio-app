{{-- Menú del panel: siete entradas; las páginas de la abierta van en pestañas arriba (ver App\Support\MenuAdmin). --}}
@php $menu = \App\Support\MenuAdmin::grupos(); $abierto = collect($menu)->firstWhere('activo', true); @endphp
<nav class="admin-nav" aria-label="Administración">
@foreach($menu as $g)
<a href="{{ $g['url'] }}" @class(['selected' => $g['activo']]) @if($g['activo']) aria-current="page" @endif>{{ $g['titulo'] }}@if($g['pendientes'] > 0) <span @class(['nav-cuenta', 'nav-urgente' => $g['urgente']]) title="Por atender">{{ $g['pendientes'] }}</span>@endif</a>
@endforeach
</nav>
@if($abierto && count($abierto['pestanas']) > 1)
<nav class="admin-pestanas" aria-label="Secciones de {{ $abierto['titulo'] }}">
@foreach($abierto['pestanas'] as $p)
<a href="{{ $p['url'] }}" @class(['selected' => $p['activa']]) @if($p['activa']) aria-current="page" @endif>{{ $p['texto'] }}@if($p['cuenta']) <span @class(['nav-cuenta', 'nav-urgente' => $p['urgente']])>{{ $p['cuenta'] }}</span>@endif</a>
@endforeach
</nav>
@endif
