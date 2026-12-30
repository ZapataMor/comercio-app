{{--
    Pedidos del administrador: la lista global (admin.pedidos) y la sección
    «Pedidos» de la ficha de un negocio ($contextoNegocio). Los filtros se
    aplican al escribir o al cambiar (panel-parcial.js) y solo se cambia la
    zona «resultados»; el botón «Filtrar» queda para quien no tiene JS.
--}}
@php
    $enNegocio = isset($contextoNegocio);
    // En la ficha del negocio se ven todos por defecto; en la lista global, los que están en curso.
    // «Listo» a secas: reúne los que esperan al cliente y los que esperan al domiciliario.
    $etiquetas = array_replace(\App\Models\Pedido::ESTADO_LABEL, ['listo' => 'Listo']);
    $estados = $enNegocio
        ? ['todos' => 'Todos', 'en_curso' => 'En curso', ...$etiquetas]
        : ['en_curso' => 'En curso', 'todos' => 'Todos', ...$etiquetas];
    $limpio = $enNegocio ? route('admin.negocio', [$contextoNegocio, 'seccion' => 'pedidos']) : route('admin.pedidos');
@endphp
<form class="filters" method="GET" action="{{ $enNegocio ? route('admin.negocio', $contextoNegocio) : route('admin.pedidos') }}" data-parcial-filtros="resultados">
@if($enNegocio)<input type="hidden" name="seccion" value="pedidos">@endif
<label>Código<input type="search" name="buscar" value="{{ request('buscar') }}" maxlength="100"></label>
<label>Estado<select name="estado">@foreach($estados as $v=>$l)<option value="{{ $v }}" @selected(request('estado', $enNegocio ? 'todos' : 'en_curso')===$v)>{{ $l }}</option>@endforeach</select></label>
<label>Entrega<select name="entrega"><option value="">Todas</option>@foreach(\App\Models\Pedido::TIPO_ENTREGA_LABEL as $v=>$l)<option value="{{ $v }}" @selected(request('entrega')===$v)>{{ $l }}</option>@endforeach</select></label>
<label>Desde<input type="date" name="desde" value="{{ request('desde') }}"></label><label>Hasta<input type="date" name="hasta" value="{{ request('hasta') }}"></label>
@if(request('negocio') && ! $enNegocio)<input type="hidden" name="negocio" value="{{ request('negocio') }}">@endif
<label>Fecha según<select name="fecha"><option value="creacion" @selected(request('fecha')!=='resultado')>Creación</option><option value="resultado" @selected(request('fecha')==='resultado')>Entrega / cancelación</option></select></label><label>Demoras<select name="demorados"><option value="0">Todos</option><option value="1" @selected(request('demorados')==='1')>30 min o más sin cambios</option></select></label><button class="sin-js">Filtrar</button><a href="{{ $limpio }}" data-parcial-nav="resultados" data-quitar-filtros @unless($filtrado) hidden @endunless>Quitar filtros</a></form>
<p class="resultados-cuenta" data-parcial-cuenta="resultados" aria-live="polite">{{ $cuentaTexto }}</p>
<div data-parcial="resultados" data-parcial-vivo="pedidos">
    @include('admin._pedidos-resultados')
</div>
