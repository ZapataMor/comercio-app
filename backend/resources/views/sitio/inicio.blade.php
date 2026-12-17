@extends('layouts.sitio')

@section('titulo', 'Los negocios de Maicao en tu bolsillo')

@php
    $hoy = \Illuminate\Support\Str::ucfirst(now()->locale('es')->isoFormat('dddd D [de] MMMM [de] YYYY'));
@endphp

@section('contenido')
<section class="portada portada-inicio">
    <div class="sitio-ancho">
        <div class="cabecera-gaceta">
            <span>Hecho en Maicao, para Maicao</span>
            <span>{{ $hoy }}</span>
        </div>

        <h1 class="titular">La vitrina comercial de Colombia, <span class="marca">ahora en tu bolsillo.</span></h1>

        <div class="reticula portada-pie">
            <p class="portada-texto">
                Vitrina reúne los negocios de la ciudad en una sola app. Mira sus catálogos, pide a domicilio
                y paga directo al negocio, en efectivo o por transferencia. Sin intermediarios.
            </p>
            <div class="portada-acciones">
                <a href="{{ route('pre-registro') }}" class="boton boton-oscuro">Pre-regístrate para probarla <span class="flecha" aria-hidden="true">→</span></a>
                <a href="{{ route('sitio.como-funciona') }}" class="enlace">Ver cómo funciona</a>
                @include('sitio._sello-play')
            </div>
        </div>

        <dl class="datos">
            <div>
                <dt>Comisión por pedido</dt>
                <dd>0 %<span>Vitrina no cobra por cada venta.</span></dd>
            </div>
            <div>
                <dt>Cómo pagas</dt>
                <dd>Efectivo o transferencia<span>Directo al negocio, como siempre.</span></dd>
            </div>
            <div>
                <dt>Dónde</dt>
                <dd>Maicao, La Guajira<span>Con los negocios del barrio.</span></dd>
            </div>
        </dl>
    </div>
</section>

<section class="seccion" aria-labelledby="t-quien">
    <div class="sitio-ancho reticula">
        <header class="folio">
            <span class="folio-num">01</span>
            <p class="rotulo">Una app, tres papeles</p>
        </header>
        <div class="cuerpo">
            <h2 class="titulo-seccion" id="t-quien">Para quien compra, para quien vende y para quien entrega.</h2>
            <p class="entradilla">Cada persona entra con su celular y ve lo que necesita según su papel en Vitrina.</p>
            <ol class="sumario">
                <li>
                    <a href="{{ route('sitio.como-funciona') }}#clientes">
                        <span class="sumario-nombre">Clientes</span>
                        <span class="sumario-texto">Encuentra negocios en el mapa o por categoría, arma tu pedido y síguelo en vivo hasta tu puerta.</span>
                        <span class="flecha" aria-hidden="true">→</span>
                    </a>
                </li>
                <li>
                    <a href="{{ route('sitio.como-funciona') }}#negocios">
                        <span class="sumario-nombre">Negocios</span>
                        <span class="sumario-texto">Publica tu catálogo, recibe pedidos con alarma, organiza tu equipo y mira cuántas personas visitan tu tienda.</span>
                        <span class="flecha" aria-hidden="true">→</span>
                    </a>
                </li>
                <li>
                    <a href="{{ route('sitio.como-funciona') }}#domiciliarios">
                        <span class="sumario-nombre">Domiciliarios</span>
                        <span class="sumario-texto">Toma entregas cerca de ti, ve la ruta en el mapa y lleva la cuenta de lo que cobraste para cada negocio.</span>
                        <span class="flecha" aria-hidden="true">→</span>
                    </a>
                </li>
            </ol>
        </div>
    </div>
</section>

<section class="seccion" aria-labelledby="t-pasos">
    <div class="sitio-ancho reticula">
        <header class="folio">
            <span class="folio-num">02</span>
            <p class="rotulo">Así de simple</p>
        </header>
        <div class="cuerpo">
            <h2 class="titulo-seccion" id="t-pasos">De la vitrina a tu puerta en cuatro pasos.</h2>
            <ol class="pasos">
                <li><h3>Explora</h3><p>Busca por nombre, categoría o en el mapa de la ciudad.</p></li>
                <li><h3>Pide</h3><p>Elige productos, ajusta tu pedido y escoge cómo vas a pagar.</p></li>
                <li><h3>El negocio prepara</h3><p>Recibe tu pedido al instante y lo confirma.</p></li>
                <li><h3>Llega a tu puerta</h3><p>Un domiciliario lo lleva y tú lo sigues en el mapa.</p></li>
            </ol>
        </div>
    </div>
</section>

<section class="seccion" aria-labelledby="t-pago">
    <div class="sitio-ancho reticula">
        <header class="folio">
            <span class="folio-num">03</span>
            <p class="rotulo">Pagos</p>
        </header>
        <div class="cuerpo pago">
            <div>
                <p class="cifra-grande" aria-hidden="true">0<span>%</span></p>
                <p class="cifra-pie">De comisión por pedido · 100 % del pago al negocio</p>
            </div>
            <div>
                <h2 id="t-pago">Tu dinero va directo al negocio.</h2>
                <p>
                    Vitrina no cobra comisión por pedido ni recibe tus pagos. Pagas en efectivo al recibir
                    o por transferencia a la cuenta del negocio, como siempre lo has hecho.
                </p>
            </div>
        </div>
    </div>
</section>

<section class="seccion" aria-labelledby="t-negocios">
    <div class="sitio-ancho reticula">
        <header class="folio">
            <span class="folio-num">04</span>
            <p class="rotulo">Para negocios</p>
        </header>
        <div class="cuerpo negocios">
            <div>
                <h2 class="titulo-seccion" id="t-negocios">Una membresía fija. Sin sorpresas.</h2>
                <p class="entradilla">
                    Los negocios pagan un plan por su vitrina en la app, no por cada venta. Desde esta página
                    puedes ver los planes y pagar tu membresía con tu cuenta de Vitrina.
                </p>
                <div class="acciones">
                    <a href="{{ route('sitio.planes') }}" class="boton boton-oscuro">Ver planes <span class="flecha" aria-hidden="true">→</span></a>
                    @if (config('vitrina.login_web'))
                    <a href="{{ route('login') }}" class="boton boton-claro">Pagar mi membresía</a>
                    @endif
                </div>
            </div>
            <ul class="lista">
                <li>Catálogo con fotos, secciones y precios</li>
                <li>Pedidos en tiempo real con alarma</li>
                <li>Equipo del negocio con sus propios accesos</li>
                <li>Domiciliarios y entregas en el mapa</li>
                <li>Reseñas y visitas a tu tienda</li>
            </ul>
        </div>
    </div>
</section>
@endsection
