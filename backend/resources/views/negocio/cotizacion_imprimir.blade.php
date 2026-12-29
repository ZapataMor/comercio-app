{{--
    Una cotización en una hoja para el cliente (CotizacionesController@imprimir):
    sin menú ni botones al imprimir. Con ?imprimir=1 abre el diálogo de imprimir
    solo; ahí se puede elegir «Guardar como PDF» para mandarla por WhatsApp.
--}}
@php
    $plata = fn ($n) => '$ '.number_format((int) $n, 0, ',', '.');
    $fecha = fn ($f) => $f?->locale('es')->translatedFormat('j \d\e F \d\e Y');
    $cantidad = fn ($n) => rtrim(rtrim(number_format((float) $n, 3, ',', '.'), '0'), ',');
@endphp
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Cotización {{ $c->codigo() }} - {{ $negocio->nombre }}</title>
    <link rel="icon" type="image/svg+xml" href="{{ asset('images/vitrina-mark.svg') }}">
    <link rel="stylesheet" href="{{ asset('brand.css') }}">
    <link rel="stylesheet" href="{{ asset('sitio.css') }}?v={{ filemtime(public_path('sitio.css')) }}">
    <link rel="stylesheet" href="{{ asset('panel.css') }}?v={{ filemtime(public_path('panel.css')) }}">
</head>
<body class="sitio panel hoja-impresa hoja-cotizacion">
    <main>
        <div class="hoja-botones no-imprimir">
            <a class="enlace" href="{{ route('negocio.medida') }}">← Volver a las cotizaciones</a>
            <button type="button" class="boton boton-oscuro boton-chico" onclick="window.print()">Imprimir o guardar PDF</button>
        </div>

        <header class="cot-hoja-cabeza">
            <div>
                <h1>{{ $negocio->nombre }}</h1>
                <p class="apagado">
                    @if($negocio->direccionPublica()){{ $negocio->direccionPublica() }}<br>@endif
                    @if($negocio->telefono)Cel. {{ $negocio->telefono }}@endif
                </p>
            </div>
            <div class="cot-hoja-numero">
                <p>Cotización</p>
                <strong>{{ $c->codigo() }}</strong>
                <span class="apagado">{{ $fecha($c->created_at) }}</span>
            </div>
        </header>

        <section class="cot-hoja-bloque">
            <p><span class="apagado">Para:</span> <strong>{{ $c->cliente_nombre }}</strong>@if($c->cliente_telefono) · {{ $c->cliente_telefono }}@endif</p>
            <h2>{{ $c->titulo }}</h2>
            @if($c->descripcion)<p class="cot-hoja-texto">{{ $c->descripcion }}</p>@endif
            @if($c->medidas)<p><span class="apagado">Medidas:</span> {{ $c->medidas }}</p>@endif
        </section>

        <table class="tabla cot-hoja-tabla">
            <thead><tr><th>Descripción</th><th class="num">Cant.</th><th class="num">Precio c/u</th><th class="num">Subtotal</th></tr></thead>
            <tbody>
                @foreach($c->lineasConSubtotal() as $l)
                    <tr>
                        <td>{{ $l['descripcion'] }}</td>
                        <td class="num">{{ $cantidad($l['cantidad']) }}</td>
                        <td class="num">{{ $plata($l['precio']) }}</td>
                        <td class="num">{{ $plata($l['subtotal']) }}</td>
                    </tr>
                @endforeach
            </tbody>
            <tfoot><tr><th colspan="3">Total</th><th class="num">{{ $plata($c->total) }}</th></tr></tfoot>
        </table>

        <section class="cot-hoja-bloque cot-hoja-condiciones">
            @if($c->entrega_estimada)<p><span class="apagado">Entrega estimada:</span> {{ $fecha($c->entrega_estimada) }}</p>@endif
            @if($c->valida_hasta)<p><span class="apagado">Precio válido hasta:</span> {{ $fecha($c->valida_hasta) }}</p>@endif
            <p><span class="apagado">Garantía:</span> {{ $c->garantia_meses ? $c->garantiaTexto().' desde la entrega' : 'Sin garantía' }}</p>
            @if($c->notas)<p class="cot-hoja-texto">{{ $c->notas }}</p>@endif
        </section>

        @if($c->fotos)
            <section class="cot-hoja-fotos">
                @foreach($c->fotos as $i => $foto)
                    <img src="{{ $foto }}" alt="Foto {{ $i + 1 }} de {{ $c->titulo }}">
                @endforeach
            </section>
        @endif

        <p class="hoja-impresa-pie">Hecha con Vitrina · {{ $negocio->nombre }}</p>
    </main>
    @if(request()->boolean('imprimir'))<script>window.addEventListener('load', () => window.print());</script>@endif
</body>
</html>
