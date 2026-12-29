{{-- Menú lateral del panel: ocho entradas (ver App\Support\MenuAdmin). Lo pone el layout; las páginas de la abierta van en admin._secciones. --}}
@php
    $menu = \App\Support\MenuAdmin::grupos();
    $iconos = ['Resumen' => 'resumen', 'Usuarios' => 'usuarios', 'Negocios' => 'negocios', 'Pedidos y domicilios' => 'pedidos', 'Transporte' => 'transporte', 'Quejas y calidad' => 'quejas', 'Historial' => 'reloj', 'Ajustes' => 'ajustes'];
    $urgente = collect($menu)->contains('urgente', true);
@endphp
<aside class="admin-lateral" id="admin-lateral">
    <div class="admin-cabeza">
        <a href="{{ route('admin.panel') }}" class="admin-marca"><x-vitrina-logo :height="32" /><span>Administración</span></a>
        <button type="button" @class(['admin-menu-boton', 'con-urgente' => $urgente]) aria-controls="admin-nav" aria-expanded="false"
                onclick="this.setAttribute('aria-expanded', document.getElementById('admin-lateral').classList.toggle('abierto'))"><x-admin.icono nombre="menu" :tamano="18" />Menú</button>
    </div>
    <nav class="admin-nav" id="admin-nav" aria-label="Administración">
        @foreach($menu as $g)
            <a href="{{ $g['url'] }}" @class(['selected' => $g['activo']]) @if($g['activo']) aria-current="page" @endif><x-admin.icono :nombre="$iconos[$g['titulo']] ?? 'resumen'" :tamano="20" />{{ $g['titulo'] }}@if($g['pendientes'] > 0) <span @class(['nav-cuenta', 'nav-urgente' => $g['urgente']]) title="Por atender">{{ $g['pendientes'] }}</span>@endif</a>
        @endforeach
    </nav>
    <div class="admin-cuenta">
        <p>{{ auth()->user()->name }}<small>Administrador</small></p>
        <form method="POST" action="{{ route('logout') }}">@csrf<button class="admin-salir" title="Salir" aria-label="Salir"><x-admin.icono nombre="salir" :tamano="20" /></button></form>
    </div>
</aside>
