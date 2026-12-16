@extends('layouts.documento')

@section('titulo', 'Aviso de privacidad')
@section('descripcion', 'Versión corta de la política de tratamiento de datos personales de Vitrina.')
@section('encabezado', 'Aviso de privacidad')
@section('vigencia', 'Vigente desde el 23 de noviembre de 2026 · Última actualización: 16 de diciembre de 2026.')

@php
    $responsable = config('vitrina.responsable');
    $documento = config('vitrina.documento');
    $correo = config('vitrina.correo_contacto');
    $ciudad = config('vitrina.ciudad');
    $direccion = config('vitrina.direccion');
    $telefono = config('vitrina.telefono');
@endphp

@section('documento')
<p>
    <strong>{{ $responsable }}</strong>@if (filled($documento)) ({{ $documento }})@endif, con domicilio en {{ $ciudad }},
    es el responsable del tratamiento de los datos personales que recogen la app y el sitio <strong>Vitrina</strong>,
    según la Ley 1581 de 2012 y el Decreto 1377 de 2013 (compilado en el Decreto 1074 de 2015).
</p>

<ul class="doc-ficha">
    @if (filled($direccion))
        <li><strong>Dirección:</strong> {{ $direccion }}</li>
    @endif
    @if (filled($telefono))
        <li><strong>Teléfono:</strong> {{ $telefono }}</li>
    @endif
    <li><strong>Correo:</strong> <a href="mailto:{{ $correo }}">{{ $correo }}</a></li>
</ul>

<h2>Qué datos tratamos y para qué</h2>
<p>
    Usamos tu nombre, celular, correo, direcciones, pedidos, consultas, viajes y publicaciones, y la ubicación de
    domiciliarios y conductores mientras trabajan, para crear y proteger tu cuenta, llevar tus pedidos y viajes, hacer
    llegar tus consultas a los negocios cercanos, publicar empleos, propiedades y actividades, avisarte de su estado,
    cobrar las membresías de los negocios, llevar el registro de identificación de los negocios que exige la ley,
    mejorar el servicio, prevenir fraudes y atender tus solicitudes. El negocio, el domiciliario o el conductor ven
    solo lo necesario para atenderte. Algunos proveedores técnicos (Google, Meta, Sentry) procesan datos fuera de
    Colombia por encargo nuestro. No vendemos tus datos ni te enviamos publicidad.
</p>

<h2>Datos sensibles</h2>
<p>
    Lo que cuentas a una droguería y la foto de tu fórmula médica son datos de salud. Darlos es
    <strong>voluntario</strong>: no estás obligado a autorizar su tratamiento. Si los das, los ven solo las droguerías
    cercanas que pueden atenderte, sin tu nombre ni tu celular hasta que eliges una, y los usamos solo para que te
    ofrezcan productos y para mostrarte el aviso de urgencias. Tampoco estás obligado a responder preguntas sobre
    datos de niños, niñas y adolescentes.
</p>

<h2>Tus derechos</h2>
<p>
    Puedes conocer, actualizar, rectificar y pedir que borremos tus datos, pedir prueba de tu autorización, saber qué
    uso les hemos dado, revocarla y presentar quejas ante la Superintendencia de Industria y Comercio.
</p>

<h2>Cómo ejercerlos</h2>
<p>
    Escríbenos a <a href="mailto:{{ $correo }}">{{ $correo }}</a>, entra a <em>Mi perfil</em> en la app o usa la página de
    <a href="{{ route('sitio.contacto') }}">contacto y PQR</a>. Para borrar tu cuenta, ve a
    <a href="{{ route('eliminar-cuenta') }}">eliminar mi cuenta</a>.
</p>

<h2>Política completa</h2>
<p>
    Todos los detalles están en la <a href="{{ route('privacidad') }}">política de tratamiento de datos personales</a>.
    Si la cambiamos, te avisaremos antes de que empiece a regir.
</p>
@endsection
