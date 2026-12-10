{{--
    Pestañas de Pedidos a la medida: Visitas para medir, Cotizaciones y Trabajos en curso.
    $pestanas viene de CotizacionesController::pestanas(); $seccion dice cuál se mira.
--}}
<nav class="pestanas modulo-pestanas" aria-label="Pedidos a la medida">
    @foreach($pestanas as $clave => $p)
        <a href="{{ $p['url'] }}" class="pestana" aria-selected="{{ $seccion === $clave ? 'true' : 'false' }}" @if($seccion === $clave) aria-current="page" @endif>
            {{ $p['texto'] }} <span @class(['bloque-cuenta', 'cuenta-aviso' => $p['aviso']])>{{ $p['cuenta'] }}</span>
        </a>
    @endforeach
</nav>
