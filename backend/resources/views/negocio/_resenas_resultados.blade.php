{{--
    Reseñas (pedazo «resultados» de PanelNegocioController@resenas): la lista
    y la paginación. Cambia al pasar de página o con el aviso «resenas» cuando
    un cliente califica un pedido, el negocio responde o el admin oculta una.
--}}
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
@if($resenas->isEmpty())
    <div class="inventario-vacio">
        <p class="inventario-vacio-titulo">Todavía no hay reseñas.</p>
        <p class="apagado">Las que dejen tus clientes al calificar un pedido aparecen aquí al instante.</p>
    </div>
@else
    <ul class="filas">
        @foreach($resenas as $r)
            <li class="resena"><span class="estrellas" aria-label="{{ (int) $r->estrellas }} de 5 estrellas">{{ str_repeat('★', (int) $r->estrellas) }}</span> <span class="apagado">{{ $r->created_at?->format('d/m/Y') }}</span><p>{{ $r->comentario ?: 'Sin comentario.' }}</p></li>
        @endforeach
    </ul>
    {{ $resenas->links('negocio._paginas') }}
@endif
