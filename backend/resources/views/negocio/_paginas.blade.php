{{--
    Paginación del panel del negocio (sin Tailwind). Dentro de una zona
    [data-parcial], panel-parcial.js cambia de página sin recargar y deja
    precargadas la anterior y la siguiente. Los enlaces nunca llevan ?parcial=
    (la lista se pudo haber pedido como pedazo).
--}}
@php $limpia = [\App\Support\Parcial::class, 'limpiar']; @endphp
@if ($paginator->hasPages())
    <nav class="paginas" aria-label="Páginas">
        <span>Página {{ $paginator->currentPage() }} de {{ $paginator->lastPage() }}</span>
        <div>
            @if ($paginator->onFirstPage())
                <span class="boton-pagina" aria-disabled="true">Anterior</span>
            @else
                <a href="{{ $limpia($paginator->previousPageUrl()) }}" rel="prev" data-parcial-nav data-precargar>Anterior</a>
            @endif
            @if ($paginator->hasMorePages())
                <a href="{{ $limpia($paginator->nextPageUrl()) }}" rel="next" data-parcial-nav data-precargar>Siguiente</a>
            @else
                <span class="boton-pagina" aria-disabled="true">Siguiente</span>
            @endif
        </div>
    </nav>
@endif
