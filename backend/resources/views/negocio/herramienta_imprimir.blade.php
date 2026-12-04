{{--
    Hoja de vida de una herramienta para imprimir (HerramientasController@ver
    con ?imprimir=1, el botón «Imprimir» del modal). Una hoja sola, sin menú,
    sin botones ni formularios: la ficha, sus mantenimientos y el historial.
--}}
@php
    $a = $h->articulo;
    $fecha = fn ($f) => $f?->locale('es')->translatedFormat('j M Y');
    $etapa = 'ficha';
@endphp
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $h->codigo }} · Hoja de vida - {{ $negocioWeb->nombre ?? 'Vitrina' }}</title>
    <link rel="icon" type="image/svg+xml" href="{{ asset('images/vitrina-mark.svg') }}">
    <link rel="stylesheet" href="{{ asset('brand.css') }}">
    <link rel="stylesheet" href="{{ asset('sitio.css') }}?v={{ filemtime(public_path('sitio.css')) }}">
    <link rel="stylesheet" href="{{ asset('panel.css') }}?v={{ filemtime(public_path('panel.css')) }}">
</head>
<body class="sitio panel hoja-impresa">
    <main>
        <p class="hoja-impresa-pie">{{ $negocioWeb->nombre ?? '' }} · Hoja de vida impresa el {{ $fecha(now()) }}</p>
        <header class="hoja-titulo">
            <h1>{{ $h->codigo }} <span>{{ $a->nombre }}</span></h1>
            <div class="hoja-resumen">
                <span class="chip {{ $h->estadoChip() }}">{{ $h->estadoTexto() }}</span>
                @if($h->deBaja())
                    <span>Desde el {{ $fecha($h->baja_at) }}</span>
                @else
                    <span>La tiene <strong>{{ $h->responsable?->name ?? 'nadie' }}</strong></span>
                @endif
            </div>
        </header>
        <div class="herr-etapas">@include('negocio._herramienta_etapas')</div>
    </main>
    <script>window.addEventListener('load', () => window.print());</script>
</body>
</html>
