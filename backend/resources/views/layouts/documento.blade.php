{{--
    Páginas legales y de texto largo del sitio. Cada página puede definir
    $indice (['ancla' => 'Título']) antes de sus secciones para mostrar el
    índice lateral.
--}}
@extends('layouts.sitio')

@section('contenido')
<header class="portada portada-pagina doc-portada">
    <div class="sitio-ancho reticula">
        <p class="folio rotulo">@yield('etiqueta', 'Legal')</p>
        <div class="cuerpo">
            <h1>@yield('encabezado')</h1>
            @hasSection('vigencia')
                <p class="doc-vigencia">@yield('vigencia')</p>
            @endif
        </div>
    </div>
</header>

<div @class(['sitio-ancho', 'reticula', 'doc-cuerpo', 'sin-indice' => empty($indice)])>
    @if (! empty($indice))
        <details class="doc-indice" open>
            <summary>En esta página</summary>
            <nav aria-label="En esta página">
                @foreach ($indice as $ancla => $titulo)
                    <a href="#{{ $ancla }}">{{ $titulo }}</a>
                @endforeach
            </nav>
        </details>
    @endif

    <article class="doc">
        @yield('documento')

        <p class="doc-otras">
            Más información:
            <a href="{{ route('terminos') }}">términos y condiciones</a> ·
            <a href="{{ route('privacidad') }}">política de privacidad</a> ·
            <a href="{{ route('cancelaciones') }}">cancelaciones y devoluciones</a> ·
            <a href="{{ route('sitio.contacto') }}">contacto y PQR</a>.
        </p>
    </article>
</div>
@endsection
