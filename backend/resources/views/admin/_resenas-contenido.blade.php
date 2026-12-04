{{--
    Moderación de reseñas: la lista global (admin.resenas) y la sección
    «Reseñas» de la ficha de un negocio ($contextoNegocio). Elegir qué mostrar
    cambia solo la zona «resultados» (panel-parcial.js).
--}}
@php $enNegocio = isset($contextoNegocio); @endphp
<form class="filters" method="GET" action="{{ $enNegocio ? route('admin.negocio', $contextoNegocio) : route('admin.resenas') }}" data-parcial-filtros="resultados">@if($enNegocio)<input type="hidden" name="seccion" value="resenas">@endif<label>Mostrar<select name="filtro">@foreach($enNegocio ? ['todas'=>'Todas','reportadas'=>'Reportadas','ocultas'=>'Ocultas'] : ['reportadas'=>'Reportadas','ocultas'=>'Ocultas','todas'=>'Todas'] as $v=>$l)<option value="{{ $v }}" @selected($filtro===$v)>{{ $l }}</option>@endforeach</select></label><button class="sin-js">Filtrar</button></form>
<p class="resultados-cuenta" data-parcial-cuenta="resultados" aria-live="polite">{{ $cuentaTexto }}</p>
<div data-parcial="resultados" data-parcial-vivo="resenas">
    @include('admin._resenas-resultados')
</div>
