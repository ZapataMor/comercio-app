<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    {{-- El canal en vivo se autoriza con un POST que lleva este token. --}}
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>@yield('titulo', 'Vitrina') - @yield('marca', 'Vitrina')</title>
    <link rel="icon" type="image/svg+xml" href="{{ asset('images/vitrina-mark.svg') }}">
    <link rel="stylesheet" href="{{ asset('brand.css') }}">
    {{-- Colores día/noche, letras y base compartidos con el sitio y el panel del negocio. --}}
    <link rel="stylesheet" href="{{ asset('sitio.css') }}?v={{ filemtime(public_path('sitio.css')) }}">
    <link rel="stylesheet" href="{{ asset('admin.css') }}?v={{ filemtime(public_path('admin.css')) }}">
    {{-- Antes de pintar: el modo (día de 5:00 a 17:59) y con-js, que oculta los botones que con JS sobran (.sin-js). --}}
    <script src="{{ asset('web-theme.js') }}"></script>
    <script>document.documentElement.classList.add('con-js')</script>
    <script src="{{ asset('admin.js') }}?v={{ filemtime(public_path('admin.js')) }}" defer></script>
</head>
<body class="sitio admin">
<a class="saltar" href="#contenido">Ir al contenido</a>
{{-- Plantilla del panel del administrador: el sitio y el panel del negocio tienen la suya. --}}
<div class="admin-marco">
    @include('admin._nav')
    <main class="admin-contenido" id="contenido">
        @include('admin._secciones')
        @if (session('ok'))<div class="aviso aviso-ok" role="status"><x-admin.icono nombre="listo" /><p>{{ session('ok') }}</p></div>@endif
        @if (session('error'))<div class="aviso aviso-peligro" role="alert"><x-admin.icono nombre="alerta" /><p>{{ session('error') }}</p></div>@endif
        @if ($errors->any())<div class="aviso aviso-peligro" role="alert"><x-admin.icono nombre="alerta" /><div><strong>Revisa estos datos</strong><ul>@foreach($errors->all() as $error)<li>{{ $error }}</li>@endforeach</ul></div></div>@endif
        @yield('contenido')
    </main>
</div>

    {{-- Cambios en vivo (canal privado «admin», autorizado con la sesión) y carga parcial de listas. --}}
    <script>window.vitrinaEnVivo = {!! json_encode(['clave' => config('broadcasting.connections.reverb.key'), 'puerto' => 8080, 'canal' => \App\Support\EnVivo::ADMIN, 'auth' => route('admin.envivo.auth')]) !!};</script>
    @if(config('broadcasting.connections.reverb.key'))<script src="{{ asset('vendor/pusher-8.5.0.min.js') }}"></script>@endif
    <script src="{{ asset('panel-envivo.js') }}?v={{ filemtime(public_path('panel-envivo.js')) }}"></script>
    <script src="{{ asset('panel-parcial.js') }}?v={{ filemtime(public_path('panel-parcial.js')) }}"></script>
    @stack('pie')
</body>
</html>
