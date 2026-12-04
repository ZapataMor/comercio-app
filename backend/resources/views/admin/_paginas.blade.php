{{--
    Paginación para las listas del administrador que llegan como arreglo
    ($pagina y $ultima_pagina, p. ej. reseñas). Igual que negocio._paginas:
    dentro de una zona [data-parcial] cambia de página sin recargar, deja
    precargadas la anterior y la siguiente, y nunca lleva ?parcial=.
--}}
@php $enlace = fn (int $p) => \App\Support\Parcial::limpiar(request()->fullUrlWithQuery(['page' => $p])); @endphp
@if($ultima_pagina > 1)
    <nav class="paginas" aria-label="Páginas">
        <span>Página {{ $pagina }} de {{ $ultima_pagina }}</span>
        <div>
            @if($pagina > 1)<a href="{{ $enlace($pagina - 1) }}" rel="prev" data-parcial-nav data-precargar>Anterior</a>@else<span class="boton-pagina" aria-disabled="true">Anterior</span>@endif
            @if($pagina < $ultima_pagina)<a href="{{ $enlace($pagina + 1) }}" rel="next" data-parcial-nav data-precargar>Siguiente</a>@else<span class="boton-pagina" aria-disabled="true">Siguiente</span>@endif
        </div>
    </nav>
@endif
