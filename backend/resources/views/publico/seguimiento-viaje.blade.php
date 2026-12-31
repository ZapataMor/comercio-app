{{--
    Seguir un viaje de Transporte en vivo (SeguimientoViajeController). La
    abre la familia desde WhatsApp, casi siempre en el celular: el estado
    grande arriba, el mapa, y quién conduce con su placa.
--}}
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <meta name="referrer" content="no-referrer">
    <title>{{ $viaje ? 'Viaje en vivo' : 'Enlace vencido' }} · Vitrina</title>
    <link rel="icon" type="image/svg+xml" href="{{ asset('images/vitrina-mark.svg') }}">
    <link rel="stylesheet" href="{{ asset('brand.css') }}">
    <link rel="stylesheet" href="{{ asset('sitio.css') }}?v={{ filemtime(public_path('sitio.css')) }}">
    @if ($viaje)
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
    @endif
    <link rel="stylesheet" href="{{ asset('seguimiento-viaje.css') }}?v={{ filemtime(public_path('seguimiento-viaje.css')) }}">
    <script src="{{ asset('web-theme.js') }}"></script>
</head>
<body class="sitio seguimiento">
<header class="seguimiento-barra">
    <x-vitrina-logo :height="30" />
    <span>Viaje en vivo</span>
</header>

<main class="seguimiento-cuerpo">
@if (! $viaje)
    <section class="seguimiento-tarjeta seguimiento-vencido">
        <h1>Este enlace ya no está activo</h1>
        <p>Los enlaces para seguir un viaje dejan de funcionar una hora después de que el viaje termina. Si te preocupa alguien, llámalo directamente.</p>
        <a class="boton boton-acento" href="tel:123">Emergencias: llamar al 123</a>
    </section>
@else
    @php($c = $viaje->conductor)
    @php($datos = $c?->conductor)
    @if ($comparte)
        <p class="seguimiento-comparte">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/></svg>
            <span>{{ $comparte }}</span>
        </p>
    @endif
    <section class="seguimiento-estado" id="estado" data-estado="{{ $estado['estado'] }}" aria-live="polite">
        <p class="seguimiento-punto {{ $estado['en_camino'] ? 'vivo' : '' }}">{{ $estado['en_camino'] ? 'En vivo' : 'Viaje cerrado' }}</p>
        <h1 id="estado-titulo">{{ $estado['titulo'] }}</h1>
        <p id="estado-detalle">{{ $estado['detalle'] }}</p>
        <p class="seguimiento-senal" id="estado-senal" hidden></p>
    </section>

    <div id="mapa" class="seguimiento-mapa" role="img" aria-label="Mapa del viaje: punto de recogida, destino y dónde va el conductor"
         data-estado-url="{{ route('viaje.seguimiento.estado', $codigo) }}"
         data-viaje="{{ json_encode($estado) }}"
         data-vehiculo="{{ $viaje->vehiculo }}"></div>

    <section class="seguimiento-tarjeta">
        <p class="seguimiento-etiqueta">Hacia</p>
        <p class="seguimiento-destino">{{ $estado['destino']['texto'] ?: 'El punto marcado en el mapa' }}</p>
        @if ($estado['parada'])
            <p class="seguimiento-etiqueta">Con una parada en {{ $estado['parada']['texto'] ?: 'el camino' }}</p>
        @endif
    </section>

    @if ($lleva)
        <section class="seguimiento-tarjeta">
            <p class="seguimiento-etiqueta">{{ $estado['en_camino'] ? 'Lleva a' : 'Llevó a' }}</p>
            <p class="seguimiento-destino">{{ $lleva }}</p>
        </section>
    @endif

    @if ($c && $datos)
        <section class="seguimiento-tarjeta seguimiento-conductor">
            @if ($foto = $datos->urlFoto('persona'))
                <img src="{{ $foto }}" alt="Foto de {{ $c->nombre_completo }}" width="72" height="72">
            @endif
            <div>
                <p class="seguimiento-etiqueta">Conduce</p>
                <p class="seguimiento-nombre">{{ $c->nombre_completo }}</p>
                <p>{{ ucfirst(\App\Support\Viajes::vehiculoTexto($datos->vehiculo)) }} {{ $datos->marca }} {{ mb_strtolower($datos->color) }}</p>
                <p class="conductor-placa">{{ $datos->placa }}</p>
            </div>
            @if ($vehiculo = $datos->urlFoto('vehiculo'))
                <img class="seguimiento-vehiculo" src="{{ $vehiculo }}" alt="Vehículo de {{ $c->nombre_completo }}" width="120" height="90">
            @endif
        </section>
    @endif

    <section class="seguimiento-tarjeta seguimiento-ayuda">
        <h2>¿Algo no va bien?</h2>
        <p>Primero intenta llamar a quien va en el viaje. Si crees que está en peligro, llama a emergencias.</p>
        <div class="seguimiento-botones">
            <a class="boton boton-acento" href="tel:123">Llamar al 123</a>
            @if (filled(config('viajes.policia.telefono')))
                <a class="boton boton-claro" href="tel:{{ config('viajes.policia.telefono') }}">{{ config('viajes.policia.nombre') }}</a>
            @endif
        </div>
    </section>

    <p class="seguimiento-pie">Te compartieron este viaje desde Vitrina. El enlace deja de funcionar una hora después de que el viaje termina.</p>
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" defer></script>
    <script src="{{ asset('seguimiento-viaje.js') }}?v={{ filemtime(public_path('seguimiento-viaje.js')) }}" defer></script>
@endif
</main>
</body>
</html>
