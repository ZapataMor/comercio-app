<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>@yield('titulo', 'Vitrina') - @yield('marca', 'Vitrina')</title>
    <link rel="icon" type="image/svg+xml" href="{{ asset('images/vitrina-mark.svg') }}">
    <link rel="stylesheet" href="{{ asset('brand.css') }}">
    <link rel="stylesheet" href="{{ asset('web-app.css') }}?v={{ filemtime(public_path('web-app.css')) }}">
    <script src="{{ asset('web-theme.js') }}" defer></script>
    <script src="https://cdn.tailwindcss.com"></script>
@if(request()->routeIs('admin.*'))
{{-- El canal en vivo se autoriza con un POST que lleva este token. --}}
<meta name="csrf-token" content="{{ csrf_token() }}">
{{-- Antes de pintar: con JS los filtros se aplican solos y el botón «Filtrar» sobra (.sin-js). --}}
<script>document.documentElement.classList.add('con-js')</script>
<link rel="stylesheet" href="{{ asset('admin.css') }}?v={{ filemtime(public_path('admin.css')) }}">
<script src="{{ asset('admin.js') }}?v={{ filemtime(public_path('admin.js')) }}" defer></script>
@endif
</head>
<body class="{{ request()->routeIs('admin.*') ? 'admin-shell' : '' }} web-legacy bg-slate-100 text-slate-800 min-h-screen">

    @auth
    @php $u = auth()->user(); @endphp
    <header class="bg-white border-b shadow-sm">
        <div class="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
            <a href="{{ $u->hasRole('administrador') ? route('admin.panel') : url('/') }}" class="vitrina-header-brand">
                <x-vitrina-logo :height="38" />
                @if ($u->hasRole('administrador'))
                    <span class="vitrina-header-label">Administración</span>
                @endif
            </a>

            <div class="flex items-center gap-3 text-sm shrink-0">
                <span class="text-slate-400 hidden sm:inline">{{ $u->name }}</span>
                <form method="POST" action="{{ route('logout') }}">
                    @csrf
                    <button class="text-red-600 hover:underline">Salir</button>
                </form>
            </div>
        </div>
    </header>
    @endauth

    @guest
        @unless (request()->routeIs('login'))
        <header class="bg-white border-b shadow-sm">
            <div class="max-w-3xl mx-auto px-4 py-3">
                <a href="{{ url('/') }}" class="vitrina-header-brand"><x-vitrina-logo :height="38" /></a>
            </div>
        </header>
        @endunless
    @endguest

    <main class="max-w-3xl mx-auto px-4 py-6">

        {{-- Mensajes flash --}}
        @if (session('ok'))
            <div class="mb-4 rounded-lg bg-green-100 text-green-800 px-4 py-3 text-sm">{{ session('ok') }}</div>
        @endif
        @if (session('error'))
            <div class="mb-4 rounded-lg bg-red-100 text-red-800 px-4 py-3 text-sm">{{ session('error') }}</div>
        @endif

        @if ($errors->any())<div role="alert" class="card admin-error"><strong>Revisa estos datos</strong><ul>@foreach($errors->all() as $error)<li>{{ $error }}</li>@endforeach</ul></div>@endif
        @yield('contenido')
    </main>

@if(request()->routeIs('admin.*'))
    {{-- Cambios en vivo (canal privado «admin», autorizado con la sesión) y carga parcial de listas. --}}
    <script>window.vitrinaEnVivo = {!! json_encode(['clave' => config('broadcasting.connections.reverb.key'), 'puerto' => 8080, 'canal' => \App\Support\EnVivo::ADMIN, 'auth' => route('admin.envivo.auth')]) !!};</script>
    @if(config('broadcasting.connections.reverb.key'))<script src="{{ asset('vendor/pusher-8.5.0.min.js') }}"></script>@endif
    <script src="{{ asset('panel-envivo.js') }}?v={{ filemtime(public_path('panel-envivo.js')) }}"></script>
    <script src="{{ asset('panel-parcial.js') }}?v={{ filemtime(public_path('panel-parcial.js')) }}"></script>
    @stack('pie')
@endif

</body>
</html>
