@extends('layouts.sitio')

@section('titulo', 'Cómo funciona')
@section('descripcion', 'Cómo se usa Vitrina si eres cliente, negocio o domiciliario, y cómo se paga cada pedido.')

@php
    $roles = [
        'clientes' => [
            'sobre' => 'Si vas a comprar',
            'nombre' => 'Clientes',
            'intro' => 'Entras con tu celular o tu cuenta de Google y una clave de 4 números.',
            'pasos' => [
                ['Encuentra lo que buscas', 'Explora los negocios por categoría, búscalos por nombre o míralos en el mapa de la ciudad.'],
                ['Arma tu pedido', 'Elige productos del catálogo, ajústalos a tu gusto y agrega tu dirección de entrega.'],
                ['Escoge cómo pagar', 'En efectivo al recibir o por transferencia a la cuenta del negocio. Vitrina no toca tu dinero.'],
                ['Síguelo en vivo', 'Te avisamos cada cambio de estado y ves al domiciliario en el mapa mientras va hacia ti.'],
                ['Califica', 'Deja una reseña del negocio y de los productos para ayudar a otros clientes.'],
            ],
        ],
        'negocios' => [
            'sobre' => 'Si tienes un negocio',
            'nombre' => 'Negocios',
            'intro' => 'Tu vitrina en la app, con un plan mensual y sin comisión por venta.',
            'pasos' => [
                ['Crea tu vitrina', 'Sube tu logo, tus fotos, tu horario y tu ubicación en el mapa.'],
                ['Publica tu catálogo', 'Organiza tus productos por secciones, con fotos, precios y opciones.'],
                ['Recibe pedidos', 'Suena una alarma con cada pedido nuevo, aunque tengas el celular en el bolsillo.'],
                ['Despacha', 'Usa tus propios domiciliarios o los de Vitrina, y lleva la cuenta de lo que te deben.'],
                ['Mide cómo te va', 'Mira tus pedidos, reseñas y cuántas personas entran a tu tienda.'],
            ],
        ],
        'domiciliarios' => [
            'sobre' => 'Si vas a entregar',
            'nombre' => 'Domiciliarios',
            'intro' => 'Trabajas cuando quieres: activa tu turno y toma las entregas que te sirvan.',
            'pasos' => [
                ['Regístrate', 'Envía la placa, las fotos de tu vehículo, la de tu cara y tu cédula. Te avisamos al aprobarte.'],
                ['Activa tu turno', 'Mientras estás en turno, los negocios te ven disponible.'],
                ['Toma una entrega', 'Ves la dirección del negocio y la del cliente antes de aceptar.'],
                ['Entrega y cobra', 'Sigue la ruta en el mapa y cobra en efectivo o confirma la transferencia.'],
                ['Cuentas claras', 'La app te muestra cuánto le debes a cada negocio por lo que cobraste.'],
            ],
        ],
    ];
@endphp

@section('contenido')
<header class="portada portada-pagina">
    <div class="sitio-ancho reticula">
        <p class="folio rotulo">Cómo funciona</p>
        <div class="cuerpo">
            <h1>Así se mueve un pedido en Vitrina.</h1>
            <p class="portada-texto">
                Tres personas, una sola app: el cliente que pide, el negocio que prepara y el domiciliario que entrega.
                Aquí te contamos qué hace cada uno.
            </p>
        </div>
    </div>
</header>

@foreach ($roles as $id => $rol)
<section class="seccion" id="{{ $id }}" aria-labelledby="t-{{ $id }}">
    <div class="sitio-ancho reticula">
        <header class="folio">
            <span class="folio-num">{{ sprintf('%02d', $loop->iteration) }}</span>
            <p class="rotulo">{{ $rol['sobre'] }}</p>
        </header>
        <div class="cuerpo rol-cuerpo">
            <div class="rol-cabeza">
                <h2 id="t-{{ $id }}">{{ $rol['nombre'] }}</h2>
                <p class="rol-intro">{{ $rol['intro'] }}</p>
            </div>
            <ol class="rol-pasos">
                @foreach ($rol['pasos'] as [$titulo, $texto])
                    <li><div><b>{{ $titulo }}</b><span>{{ $texto }}</span></div></li>
                @endforeach
            </ol>
        </div>
    </div>
</section>
@endforeach

<section class="seccion" aria-labelledby="t-pagos">
    <div class="sitio-ancho reticula">
        <header class="folio">
            <span class="folio-num">04</span>
            <p class="rotulo" id="t-pagos">Pagos y cancelaciones</p>
        </header>
        <div class="cuerpo dos-columnas">
            <article>
                <h3>¿Cómo se paga un pedido?</h3>
                <p>
                    Siempre directo entre el cliente y el negocio: en efectivo al domiciliario o por transferencia a la
                    cuenta del negocio. Vitrina no cobra comisión por pedido ni guarda tu dinero.
                </p>
            </article>
            <article>
                <h3>¿Y si cancelo?</h3>
                <p>
                    Puedes cancelar tu pedido mientras el domiciliario no haya salido hacia tu dirección. Si ya transferiste,
                    el negocio te devuelve el dinero. <a href="{{ route('cancelaciones') }}">Lee las reglas completas</a>.
                </p>
            </article>
        </div>
    </div>
</section>

<section class="cierre" aria-labelledby="t-cierre">
    <div class="sitio-ancho reticula">
        <div class="cuerpo">
            <h2 id="t-cierre">¿Listo para probar Vitrina?</h2>
            <p>Pre-regístrate y te escribimos por WhatsApp cuando puedas entrar. Si tienes un negocio, mira los planes de membresía.</p>
            <div class="acciones">
                <a href="{{ route('pre-registro') }}" class="boton boton-oscuro">Pre-regístrate <span class="flecha" aria-hidden="true">→</span></a>
                <a href="{{ route('sitio.planes') }}" class="enlace">Ver planes</a>
            </div>
            <div class="acciones">@include('sitio._sello-play')</div>
        </div>
    </div>
</section>
@endsection
