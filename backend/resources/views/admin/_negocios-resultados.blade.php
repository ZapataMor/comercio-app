{{--
    Zona «resultados» de Negocios: con ?parcial=resultados llega solo esto.
    Trae los puntos del mapa (#negocios-map-data): admin-negocios.js los
    vuelve a pintar al llegar, y los textos del mapa pasan con data-actualiza.
--}}
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
<span hidden data-actualiza="mapa-cuenta">{{ $ubicaciones->count() }} negocios en el mapa · {{ $negocios->total() }} en total</span>
<span hidden data-actualiza="mapa-estado">@include('admin._negocios-mapa-estado')</span>
<h2>Todos los negocios ({{ $negocios->total() }})</h2>
<div class="negocios-cards">
    @forelse($negocios as $n)
        <article class="negocio-card">
            <div class="negocio-card-top">
                <span class="negocio-avatar" aria-hidden="true">{{ mb_strtoupper(mb_substr($n->nombre, 0, 1)) }}</span>
                <span class="negocio-estado {{ $n->activo ? 'abierto' : 'cerrado' }}">{{ $n->activo ? 'Abierto' : 'Cerrado' }}</span>
            </div>
            <h3><a href="{{ route('admin.negocio', $n) }}">{{ $n->nombre }}</a></h3>
            <p class="muted">{{ $n->direccion ?: 'Sin dirección registrada' }}@if($n->barrio) · {{ $n->barrio }}@endif</p>
            <dl><dt>Propietario</dt><dd>{{ $n->user?->nombre_completo ?? 'Sin propietario' }}</dd><dt>Catálogo</dt><dd>{{ $n->productos_count }} productos</dd></dl>
            <div class="negocio-card-actions">
                <a href="{{ route('admin.negocio', $n) }}">Ver negocio →</a>
                @if($n->lat !== null && $n->lng !== null && abs($n->lat)<=90 && abs($n->lng)<=180)
                    <button type="button" class="negocio-ver-mapa" data-negocio-id="{{ $n->id }}" hidden>Ver en mapa</button>
                @else
                    <span class="muted">Sin ubicación</span>
                @endif
            </div>
        </article>
    @empty
        @if($filtrado)
            <div class="card vacio-filtros"><p>No hay negocios con estos filtros.</p><a href="{{ route('admin.negocios') }}" data-parcial-nav>Quitar filtros</a></div>
        @else
            <p class="card">Todavía no hay negocios registrados.</p>
        @endif
    @endforelse
</div>
{{ $negocios->links('negocio._paginas') }}
<script type="application/json" id="negocios-map-data">{!! json_encode($ubicaciones, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) !!}</script>
