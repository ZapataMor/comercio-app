{{--
    Pestañas de Pedidos a la medida: Visitas, Cotizaciones, Trabajos y Garantías.
    $pestanas viene de CotizacionesController::pestanas(); $seccion dice cuál se mira.
    En el celular la barra se desliza de lado: se centra sola en la que se mira.
--}}
<nav class="pestanas modulo-pestanas" aria-label="Pedidos a la medida">
    @foreach($pestanas as $clave => $p)
        <a href="{{ $p['url'] }}" class="pestana" aria-selected="{{ $seccion === $clave ? 'true' : 'false' }}" @if($seccion === $clave) aria-current="page" @endif>
            {{ $p['texto'] }} <span @class(['bloque-cuenta', 'cuenta-aviso' => $p['aviso']])>{{ $p['cuenta'] }}</span>
        </a>
    @endforeach
</nav>
<script>(() => {
    const n = document.currentScript.previousElementSibling, a = n.querySelector('[aria-current]');
    const centrar = () => { if (a && n.scrollWidth > n.clientWidth) n.scrollLeft = a.offsetLeft - n.offsetLeft - (n.clientWidth - a.offsetWidth) / 2; };
    centrar();
    // Con la letra ya cargada las pestañas miden distinto: se vuelve a centrar.
    document.fonts && document.fonts.ready.then(centrar);
})();</script>
