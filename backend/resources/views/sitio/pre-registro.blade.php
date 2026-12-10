@extends('layouts.sitio')
@section('titulo', 'Pre-registro')
@section('descripcion', 'Pre-regístrate en Vitrina y sé de los primeros en probar la app en Maicao: tus datos, tu negocio con sus productos o servicios, y tus casas o patios en alquiler o venta.')

@section('contenido')
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<link rel="stylesheet" href="{{ asset('pre-registro.css') }}?v={{ filemtime(public_path('pre-registro.css')) }}">

@include('sitio._pre-registro-bienvenida')

<div data-pr-contenido hidden>
<section class="portada">
    <div class="sitio-ancho portada-sola pr-portada">
        <div class="pr-marca-formulario"><x-vitrina-logo :height="44" /></div>
        <h1>Sé de los primeros en usar Vitrina</h1>
        <p class="portada-texto">Déjanos tus datos y, si tienes un negocio o una casa para vender o alquilar, cuéntanos de ellos. Cuando la app esté lista te escribimos por WhatsApp para que la pruebes antes que nadie.</p>
    </div>
</section>

<div class="pr-envoltura">
    <form id="pre-registro" class="pr-form" action="{{ url('/pre-registro') }}" method="POST" enctype="multipart/form-data" novalidate
          data-max-productos="{{ \App\Models\PreRegistro::MAX_PRODUCTOS }}"
          data-max-servicios="{{ \App\Models\PreRegistro::MAX_SERVICIOS }}"
          data-max-propiedades="{{ \App\Models\PreRegistro::MAX_PROPIEDADES }}"
          data-barrios='@json($barrios)'>
        @csrf
        <input type="hidden" name="tiene_negocio" value="0">
        <input type="hidden" name="tiene_propiedad" value="0">
        <input type="hidden" name="oferta" value="">
        {{-- Trampa para robots: una persona no lo ve. --}}
        <label class="pr-trampa" aria-hidden="true">Sitio web<input name="sitio_web" tabindex="-1" autocomplete="off"></label>

        <ol class="pr-progreso" aria-label="Pasos del pre-registro" data-progreso></ol>

        {{-- ===================== 1. Datos de la persona ===================== --}}
        <section class="pr-paso" data-paso="cliente" aria-labelledby="pr-t-cliente">
            <header class="pr-paso-cabeza">
                <span class="pr-sobre">Tus datos</span>
                <h2 id="pr-t-cliente">Cuéntanos quién eres</h2>
                <p>Son los mismos datos que pide la app para crear tu cuenta de cliente.</p>
            </header>

            <div class="pr-fila">
                <label class="pr-campo"><span>Nombre(s)</span><input name="nombre" maxlength="80" autocomplete="given-name" required placeholder="Ej: María José"></label>
                <label class="pr-campo"><span>Apellidos</span><input name="apellidos" maxlength="80" autocomplete="family-name" required placeholder="Ej: Pérez Gómez"></label>
            </div>
            <div class="pr-fila">
                <label class="pr-campo">
                    <span>Celular con WhatsApp</span>
                    <span class="pr-tel"><b>+57</b><input name="telefono" type="tel" inputmode="numeric" maxlength="14" autocomplete="tel-national" required placeholder="300 123 4567"></span>
                </label>
                <label class="pr-campo"><span>Correo <em>(opcional)</em></span><input name="email" type="email" maxlength="120" autocomplete="email" placeholder="tucorreo@ejemplo.com"></label>
            </div>
            <p class="pr-ayuda">Con este celular entrarás a la app. La clave de 4 números la crearás en la app cuando la instales: aquí no te la pedimos.</p>

            <h3 class="pr-subtitulo">¿Dónde vives?</h3>
            <p class="pr-ayuda pr-ayuda-arriba">Es la dirección a la que te llegarían los domicilios.</p>
            @include('sitio._pre-registro-direccion', ['prefijo' => '', 'clave' => ''])
            <label class="pr-campo"><span>Indicaciones <em>(opcional)</em></span><input name="indicaciones" maxlength="200" placeholder="Ej: casa de rejas blancas, frente al parque"></label>

            @include('sitio._pre-registro-mapa', [
                'titulo' => 'Ubica tu casa en el mapa',
                'ayuda' => 'Así el domiciliario llega directo a tu puerta.',
                'prefijo' => '', 'clave' => '',
            ])

            <label class="pr-check pr-terminos">
                <input type="checkbox" name="acepta_terminos" value="1" required>
                <span>Acepto los <a href="{{ route('terminos') }}" target="_blank" rel="noopener">términos y condiciones</a> y autorizo el tratamiento de mis datos según la <a href="{{ route('privacidad') }}" target="_blank" rel="noopener">política de privacidad</a> (Ley 1581 de 2012).</span>
            </label>
            <p class="pr-error" data-error-for="acepta_terminos"></p>

        </section>

        {{-- ===================== 2. Qué ofrece el negocio ===================== --}}
        <section class="pr-paso" data-paso="oferta" aria-labelledby="pr-t-oferta" hidden>
            <header class="pr-paso-cabeza">
                <span class="pr-sobre">Tu negocio</span>
                <h2 id="pr-t-oferta">¿Qué ofrece tu negocio?</h2>
                <p class="pr-instruccion-oferta" id="pr-instruccion-oferta"><strong>Selecciona una opción para continuar.</strong> Toca la tarjeta que corresponda a lo que quieres hacer en Vitrina.</p>
            </header>
            <div class="pr-ofertas" role="group" aria-labelledby="pr-t-oferta" aria-describedby="pr-instruccion-oferta">
                <button type="button" class="pr-oferta" data-oferta="cliente">
                    <span class="pr-oferta-texto"><strong>Solo quiero ser cliente</strong><span>Finaliza tu pre-registro con los datos que ya completaste.</span><b class="pr-oferta-elegir" aria-hidden="true">Seleccionar</b></span>
                </button>
                <button type="button" class="pr-oferta" data-oferta="propiedades">
                    <span class="pr-oferta-texto"><strong>Solo tengo propiedades en alquiler/venta</strong><span>Añade tu propiedad y su información para finalizar.</span><b class="pr-oferta-elegir" aria-hidden="true">Seleccionar</b></span>
                </button>
                <button type="button" class="pr-oferta" data-oferta="productos">
                    <span class="pr-oferta-icono" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8h14l-1.2 11.1a2 2 0 0 1-2 1.9H8.2a2 2 0 0 1-2-1.9z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/></svg></span>
                    <span class="pr-oferta-texto">
                        <strong>¿Ofreces solo productos?</strong>
                        <span>Cosas que el cliente compra y se lleva, o que le llevas a domicilio.</span>
                        <small>Ej.: comida, víveres, ropa, zapatos, medicamentos, repuestos, celulares, materiales de construcción.</small>
                        <b class="pr-oferta-elegir" aria-hidden="true">Seleccionar</b>
                    </span>
                </button>
                <button type="button" class="pr-oferta" data-oferta="servicios">
                    <span class="pr-oferta-icono" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3.6 17.2a1.9 1.9 0 0 0 2.7 2.7l5.7-5.7a4 4 0 0 0 5.2-5.4l-2.4 2.4-2.4-.6-.6-2.4z"/></svg></span>
                    <span class="pr-oferta-texto">
                        <strong>¿Ofreces solo servicios?</strong>
                        <span>Un trabajo que haces o un tiempo que le dedicas al cliente, muchas veces con cita.</span>
                        <small>Ej.: corte de cabello, uñas, lavado de carros, reparación de celulares, latonería, consulta veterinaria, clases.</small>
                        <b class="pr-oferta-elegir" aria-hidden="true">Seleccionar</b>
                    </span>
                </button>
                <button type="button" class="pr-oferta" data-oferta="ambos">
                    <span class="pr-oferta-icono" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10h9l-.8 8.2a1.8 1.8 0 0 1-1.8 1.6H5.6a1.8 1.8 0 0 1-1.8-1.6z"/><path d="M5.5 10V8.8a2 2 0 0 1 4 0V10"/><path d="M18.2 4.6a3 3 0 0 0-3.9 3.8l-1.8 1.8M21 8.4a3 3 0 0 1-3.8 1.4l-3.4 3.4"/></svg></span>
                    <span class="pr-oferta-texto">
                        <strong>¿Ofreces servicios y productos?</strong>
                        <span>Vendes cosas y además haces trabajos.</span>
                        <small>Ej.: una barbería que corta y vende ceras, un taller que vende repuestos y los instala, una veterinaria con tienda y consultas.</small>
                        <b class="pr-oferta-elegir" aria-hidden="true">Seleccionar</b>
                    </span>
                </button>
            </div>
            <p class="pr-error" data-error-for="oferta"></p>
        </section>

        {{-- ===================== 3. Datos del negocio ===================== --}}
        <section class="pr-paso" data-paso="negocio" aria-labelledby="pr-t-negocio" hidden>
            <header class="pr-paso-cabeza">
                <span class="pr-sobre">Tu negocio</span>
                <h2 id="pr-t-negocio">Información de tu negocio</h2>
                <p>Así lo verán los clientes en la app.</p>
            </header>

            <div class="pr-fila">
                <label class="pr-campo"><span>Nombre del negocio</span><input name="negocio[nombre]" maxlength="80" required placeholder="Ej: Panadería La Espiga"></label>
                <label class="pr-campo">
                    <span>Tipo de negocio</span>
                    <select name="negocio[tipo_lista]" required data-tipo-lista>
                        <option value="">Elige uno…</option>
                        @foreach ($tipos as $tipo)
                            <option>{{ $tipo }}</option>
                        @endforeach
                        <option value="__otro">Otro…</option>
                    </select>
                </label>
            </div>
            <label class="pr-campo" data-tipo-otro hidden><span>¿Qué tipo de negocio es?</span><input maxlength="60" placeholder="Ej: Floristería" data-tipo-otro-entrada></label>
            <input type="hidden" name="negocio[tipo]" data-tipo-final>
            <p class="pr-error" data-error-for="negocio.tipo"></p>

            <label class="pr-campo"><span>Descripción <em>(opcional)</em></span><textarea name="negocio[descripcion]" maxlength="300" rows="3" placeholder="Ej: Pan artesanal recién horneado, tortas por encargo y desayunos."></textarea></label>
            <label class="pr-campo">
                <span>Celular del negocio <em>(si es distinto al tuyo)</em></span>
                <span class="pr-tel"><b>+57</b><input name="negocio[telefono]" type="tel" inputmode="numeric" maxlength="14" placeholder="300 123 4567"></span>
            </label>

            <h3 class="pr-subtitulo">¿Dónde queda?</h3>
            <button type="button" class="pr-enlace pr-misma" data-misma-casa>Mi negocio queda en mi casa: usar la misma dirección y el mismo punto</button>
            @include('sitio._pre-registro-direccion', ['prefijo' => 'negocio', 'clave' => 'negocio'])
            @include('sitio._pre-registro-mapa', [
                'titulo' => 'Ubica tu negocio en el mapa',
                'ayuda' => 'Es un mapa distinto al de tu casa: marca la entrada del negocio.',
                'prefijo' => 'negocio', 'clave' => 'negocio',
            ])

            <h3 class="pr-subtitulo">Horario y cómo atiendes</h3>
            <label class="pr-check"><input type="checkbox" name="negocio[siempre]" value="1" data-siempre><span>Atiendo las 24 horas, todos los días</span></label>
            <div data-horario>
                <span class="pr-etiqueta">Días que abre</span>
                <div class="pr-dias">
                    @foreach (['lun' => 'Lun', 'mar' => 'Mar', 'mie' => 'Mié', 'jue' => 'Jue', 'vie' => 'Vie', 'sab' => 'Sáb', 'dom' => 'Dom'] as $clave => $dia)
                        <label class="pr-dia"><input type="checkbox" name="negocio[dias][]" value="{{ $clave }}" @checked($clave !== 'dom')><span>{{ $dia }}</span></label>
                    @endforeach
                </div>
                <p class="pr-error" data-error-for="negocio.dias"></p>
                <div class="pr-fila">
                    <label class="pr-campo"><span>Abre a las</span><input type="time" name="negocio[abre]" value="08:00" required></label>
                    <label class="pr-campo"><span>Cierra a las</span><input type="time" name="negocio[cierra]" value="18:00" required></label>
                </div>
            </div>
            {{-- Se muestra según lo que ofrece: productos, servicios o ambos (pre-registro.js). --}}
            <div class="pr-pregunta pr-pregunta-chica" data-solo-productos>
                <strong>¿Cómo le llegan tus productos al cliente?</strong>
                <div class="pr-opciones-si-no">
                    @foreach ([
                        'domicilio' => 'Solo a domicilio',
                        'local' => 'Solo para recoger en el local',
                        'ambos' => 'A domicilio y para recoger en el local',
                    ] as $valor => $texto)
                        <label class="pr-pildora"><input type="radio" name="negocio[entrega]" value="{{ $valor }}" required>{{ $texto }}</label>
                    @endforeach
                </div>
                <p class="pr-error" data-error-for="negocio.entrega"></p>
            </div>
            <div class="pr-pregunta pr-pregunta-chica" data-solo-servicios>
                <strong>¿Dónde haces el trabajo?</strong>
                <div class="pr-opciones-si-no">
                    @foreach ([
                        'local' => 'Solo en mi local',
                        'cliente' => 'Solo donde el cliente (a domicilio)',
                        'ambos' => 'En mi local o donde el cliente',
                    ] as $valor => $texto)
                        <label class="pr-pildora"><input type="radio" name="negocio[atencion]" value="{{ $valor }}" required>{{ $texto }}</label>
                    @endforeach
                </div>
                <p class="pr-error" data-error-for="negocio.atencion"></p>
            </div>

            @include('sitio._pre-registro-foto', ['nombre' => 'negocio[foto]', 'clave' => 'negocio.foto', 'que' => 'tu negocio'])
        </section>

        {{-- ===================== 4. Productos y servicios ===================== --}}
        <section class="pr-paso" data-paso="catalogo" aria-labelledby="pr-t-catalogo" hidden>
            <header class="pr-paso-cabeza">
                <span class="pr-sobre">Tu negocio</span>
                <h2 id="pr-t-catalogo" data-titulo-catalogo>Tus productos y servicios</h2>
                <p>Añade algunos para empezar (máximo {{ \App\Models\PreRegistro::MAX_PRODUCTOS }} productos y {{ \App\Models\PreRegistro::MAX_SERVICIOS }} servicios). Después podrás añadir más desde la app.</p>
            </header>

            <div class="pr-lista" data-lista="productos">
                <div class="pr-lista-cabeza">
                    <h3>Productos <span class="pr-contador" data-contador></span></h3>
                </div>
                <div class="pr-items" data-items></div>
                <p class="pr-error" data-error-for="productos"></p>
                <button type="button" class="boton boton-claro pr-anadir" data-anadir>
                    <span aria-hidden="true">+</span> Añadir producto
                </button>
            </div>

            <div class="pr-lista" data-lista="servicios">
                <div class="pr-lista-cabeza">
                    <h3>Servicios <span class="pr-contador" data-contador></span></h3>
                </div>
                <div class="pr-items" data-items></div>
                <p class="pr-error" data-error-for="servicios"></p>
                <button type="button" class="boton boton-claro pr-anadir" data-anadir>
                    <span aria-hidden="true">+</span> Añadir servicio
                </button>
            </div>
        </section>

        {{-- ===================== 5. Propiedades ===================== --}}
        <section class="pr-paso" data-paso="propiedades" aria-labelledby="pr-t-propiedades" hidden>
            <header class="pr-paso-cabeza">
                <span class="pr-sobre">Propiedades</span>
                <h2 id="pr-t-propiedades">Tu casa o tu patio</h2>
                <p>Casas en venta, casas en alquiler o patios que alquilas para eventos. Puedes añadir hasta {{ \App\Models\PreRegistro::MAX_PROPIEDADES }}.</p>
            </header>
            <div class="pr-lista" data-lista="propiedades">
                <div class="pr-items" data-items></div>
                <p class="pr-error" data-error-for="propiedades"></p>
                <button type="button" class="boton boton-claro pr-anadir" data-anadir>
                    <span aria-hidden="true">+</span> Añadir otra propiedad <span class="pr-contador" data-contador></span>
                </button>
            </div>
        </section>

        {{-- ===================== Listo ===================== --}}
        <section class="pr-paso pr-listo" data-paso="listo" hidden tabindex="-1">
            <div class="pr-listo-icono" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 12.5l4.2 4.2 8.8-9.4"/></svg></div>
            <h2>¡Listo, <span data-listo-nombre></span>!</h2>
            <p class="pr-listo-numero" data-listo-numero hidden></p>
            <p>Ya quedaste pre-registrado en Vitrina. Cuando la app esté lista para probarla te escribiremos por WhatsApp al <b data-listo-celular></b>.</p>
            <p class="pr-ayuda">Si te equivocaste en algo, escríbenos a <a href="mailto:{{ config('vitrina.correo_contacto') }}">{{ config('vitrina.correo_contacto') }}</a>.</p>
            <a href="{{ route('sitio.inicio') }}" class="boton boton-oscuro">Conoce Vitrina</a>
        </section>

        <p class="pr-error pr-error-general" data-error-general role="alert" hidden></p>

        <div class="pr-acciones" data-acciones>
            <button type="button" class="boton boton-claro" data-atras hidden>Atrás</button>
            <button type="button" class="boton boton-oscuro" data-siguiente hidden>Continuar</button>
        </div>
    </form>
</div>

{{-- ===================== Plantillas ===================== --}}
<template id="pr-tpl-productos">
    <article class="pr-item">
        <div class="pr-item-cabeza"><strong data-item-titulo>Producto</strong><button type="button" class="pr-enlace" data-quitar>Quitar</button></div>
        <div class="pr-fila">
            <label class="pr-campo"><span>Nombre del producto</span><input name="productos[__i__][nombre]" maxlength="80" required placeholder="Ej: Pan de bono"></label>
            <label class="pr-campo"><span>Precio</span><span class="pr-precio"><b>$</b><input name="productos[__i__][precio]" inputmode="numeric" maxlength="13" required placeholder="2.500" data-precio></span></label>
        </div>
        <label class="pr-campo"><span>Descripción <em>(opcional)</em></span><textarea name="productos[__i__][descripcion]" maxlength="300" rows="2" placeholder="Ej: Unidad de 80 g, recién horneado."></textarea></label>
    </article>
</template>

<template id="pr-tpl-servicios">
    <article class="pr-item">
        <div class="pr-item-cabeza"><strong data-item-titulo>Servicio</strong><button type="button" class="pr-enlace" data-quitar>Quitar</button></div>
        <div class="pr-fila pr-fila-3">
            <label class="pr-campo pr-ancho-2"><span>Nombre del servicio</span><input name="servicios[__i__][nombre]" maxlength="80" required placeholder="Ej: Corte de cabello"></label>
            <label class="pr-campo"><span>Precio</span><span class="pr-precio"><b>$</b><input name="servicios[__i__][precio]" inputmode="numeric" maxlength="13" required placeholder="15.000" data-precio></span></label>
        </div>
        <label class="pr-campo">
            <span>¿Cuánto dura? <em>(opcional)</em></span>
            <select name="servicios[__i__][duracion]">
                <option value="">Varía / no sé</option>
                @foreach ([15 => '15 minutos', 30 => '30 minutos', 45 => '45 minutos', 60 => '1 hora', 90 => '1 hora y media', 120 => '2 horas', 180 => '3 horas', 240 => '4 horas o más'] as $min => $texto)
                    <option value="{{ $min }}">{{ $texto }}</option>
                @endforeach
            </select>
        </label>
        <label class="pr-campo"><span>Descripción <em>(opcional)</em></span><textarea name="servicios[__i__][descripcion]" maxlength="300" rows="2" placeholder="Ej: Corte con máquina y tijera, incluye lavado."></textarea></label>
    </article>
</template>

<template id="pr-tpl-propiedades">
    <article class="pr-item pr-propiedad">
        <div class="pr-item-cabeza"><strong data-item-titulo>Propiedad</strong><button type="button" class="pr-enlace" data-quitar>Quitar</button></div>
        <span class="pr-etiqueta">¿Qué ofreces?</span>
        <div class="pr-tipos-propiedad">
            <label class="pr-pildora"><input type="radio" name="propiedades[__i__][tipo]" value="venta" required data-tipo-propiedad>Casa en venta</label>
            <label class="pr-pildora"><input type="radio" name="propiedades[__i__][tipo]" value="alquiler" data-tipo-propiedad>Casa en alquiler</label>
            <label class="pr-pildora"><input type="radio" name="propiedades[__i__][tipo]" value="eventos" data-tipo-propiedad>Patio en alquiler para eventos</label>
        </div>
        <p class="pr-error" data-error-for="propiedades.__i__.tipo"></p>

        <div class="pr-propiedad-cuerpo" data-cuerpo hidden>
            <label class="pr-campo"><span>Título</span><input name="propiedades[__i__][titulo]" maxlength="80" required data-titulo-propiedad placeholder="Ej: Casa de 3 habitaciones en el centro"></label>
            <div class="pr-fila">
                <label class="pr-campo"><span data-precio-etiqueta>Precio</span><span class="pr-precio"><b>$</b><input name="propiedades[__i__][precio]" inputmode="numeric" maxlength="15" required placeholder="0" data-precio></span></label>
                <label class="pr-check pr-check-centro"><input type="checkbox" name="propiedades[__i__][negociable]" value="1"><span>El precio es negociable</span></label>
            </div>
            <div class="pr-fila pr-fila-3">
                <label class="pr-campo" data-solo-casa><span>Habitaciones</span><input type="number" name="propiedades[__i__][habitaciones]" min="0" max="50" inputmode="numeric"></label>
                <label class="pr-campo" data-solo-casa><span>Baños</span><input type="number" name="propiedades[__i__][banos]" min="0" max="50" inputmode="numeric"></label>
                <label class="pr-campo" data-solo-eventos><span>¿Para cuántas personas?</span><input type="number" name="propiedades[__i__][capacidad]" min="1" max="10000" inputmode="numeric"></label>
                <label class="pr-campo"><span>Área en m² <em>(opcional)</em></span><input type="number" name="propiedades[__i__][area_m2]" min="1" inputmode="numeric"></label>
            </div>
            <label class="pr-campo"><span>Descripción <em>(opcional)</em></span><textarea name="propiedades[__i__][descripcion]" maxlength="500" rows="3" placeholder="Cuéntale a la gente lo más importante."></textarea></label>

            <span class="pr-etiqueta">¿Qué tiene? <em>(marca lo que aplique)</em></span>
            <div class="pr-chips" data-solo-casa>
                @foreach ($caracteristicasCasa as $c)
                    <label class="pr-chip"><input type="checkbox" name="propiedades[__i__][caracteristicas][]" value="{{ $c }}"><span>{{ $c }}</span></label>
                @endforeach
            </div>
            <div class="pr-chips" data-solo-eventos>
                @foreach ($caracteristicasEventos as $c)
                    <label class="pr-chip"><input type="checkbox" name="propiedades[__i__][caracteristicas][]" value="{{ $c }}"><span>{{ $c }}</span></label>
                @endforeach
            </div>

            <h3 class="pr-subtitulo">¿Dónde queda?</h3>
            @include('sitio._pre-registro-direccion', ['prefijo' => 'propiedades[__i__]', 'clave' => 'propiedades.__i__'])
            @include('sitio._pre-registro-mapa', [
                'titulo' => 'Ubica la propiedad en el mapa',
                'ayuda' => 'Cada propiedad tiene su propio mapa: marca la entrada.',
                'prefijo' => 'propiedades[__i__]', 'clave' => 'propiedades.__i__',
            ])
            @include('sitio._pre-registro-foto', ['nombre' => 'propiedades[__i__][foto]', 'clave' => 'propiedades.__i__.foto', 'que' => 'la casa o el patio'])
        </div>
    </article>
</template>

 </div>
<noscript><p class="sitio-ancho">Activa JavaScript para completar el pre-registro.</p></noscript>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" defer></script>
<script src="{{ asset('pre-registro.js') }}?v={{ filemtime(public_path('pre-registro.js')) }}" defer></script>
@endsection
