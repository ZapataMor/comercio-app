{{-- Las páginas de la entrada abierta del menú (ver App\Support\MenuAdmin). --}}
@php $abierto = collect(\App\Support\MenuAdmin::grupos())->firstWhere('activo', true); @endphp
@if($abierto && count($abierto['pestanas']) > 1)
<nav class="admin-pestanas admin-secciones" aria-label="Secciones de {{ $abierto['titulo'] }}">
@foreach($abierto['pestanas'] as $p)
<a href="{{ $p['url'] }}" @class(['selected' => $p['activa']]) @if($p['activa']) aria-current="page" @endif>{{ $p['texto'] }}@if($p['cuenta']) <span @class(['nav-cuenta', 'nav-urgente' => $p['urgente']])>{{ $p['cuenta'] }}</span>@endif</a>
@endforeach
</nav>
@endif
