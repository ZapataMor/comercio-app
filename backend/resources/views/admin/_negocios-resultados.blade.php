{{--
    Zona «resultados» de Negocios: con ?parcial=resultados llega solo esto.
    Trae los puntos del mapa (#negocios-map-data): admin-negocios.js los
    vuelve a pintar al llegar, y los textos del mapa pasan con data-actualiza.
--}}
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
<span hidden data-actualiza="mapa-cuenta">{{ $ubicaciones->count() }} negocios en el mapa · {{ $negocios->total() }} en total</span>
<span hidden data-actualiza="mapa-estado">@include('admin._negocios-mapa-estado')</span>
@if($porAprobar->isNotEmpty())
    {{-- Revisión: nadie más los ve hasta aprobarlos (ver Support\AprobacionNegocios). --}}
    <section class="por-aprobar" aria-labelledby="por-aprobar-titulo">
        <h2 id="por-aprobar-titulo">Por revisar ({{ $porAprobar->whereNull('rechazado_at')->count() }})</h2>
        <p class="muted">Negocios nuevos que todavía no ve el público. Revisa los datos y el catálogo antes de publicarlos.</p>
        <div class="negocios-cards">
            @foreach($porAprobar as $n)
                <article class="negocio-card">
                    <div class="negocio-card-top">
                        <span class="negocio-avatar" aria-hidden="true">{{ mb_strtoupper(mb_substr($n->nombre, 0, 1)) }}</span>
                        @if($n->rechazado_at)
                            <span class="badge badge-neutro">Esperando corrección</span>
                        @else
                            <span class="badge">En revisión</span>
                        @endif
                    </div>
                    <h3><a href="{{ route('admin.negocio', $n) }}">{{ $n->nombre }}</a></h3>
                    <p class="muted">{{ $n->tiposNegocio->pluck('nombre')->join(' · ') ?: $n->categoria }}</p>
                    <p class="muted">{{ $n->direccion ?: 'Sin dirección registrada' }}@if($n->barrio) · {{ $n->barrio }}@endif</p>
                    <dl>
                        <dt>Propietario</dt><dd>{{ $n->user?->nombre_completo ?? 'Sin propietario' }}@if($n->telefono) · {{ $n->telefono }}@endif</dd>
                        <dt>Catálogo</dt><dd>{{ $n->productos_count }} productos</dd>
                        <dt>Creado</dt><dd>{{ $n->created_at->diffForHumans() }}</dd>
                        @if($n->rechazado_at)<dt>Le pediste corregir</dt><dd>{{ $n->rechazo_motivo }}</dd>@endif
                    </dl>
                    <a href="{{ route('admin.negocio', $n) }}">Revisar negocio →</a>
                    @include('admin._accion', ['accion'=>'aprobar-negocio', 'id'=>$n->id, 'label'=>'Aprobar y publicar', 'confirmar'=>'¿Publicar «'.$n->nombre.'»? Lo verán todos los clientes.'])
                    @unless($n->rechazado_at)
                        <details><summary>Pedir corrección</summary>
                            @include('admin._accion', ['accion'=>'rechazar-negocio', 'id'=>$n->id, 'motivo'=>true, 'label'=>'Enviar al dueño', 'confirmar'=>'¿Pedir al dueño que corrija su negocio?'])
                        </details>
                    @endunless
                    <details><summary>Rechazar</summary>
                        <p class="muted">No se publicará y el dueño no podrá pedir otra revisión. Le avisamos con el motivo.</p>
                        @include('admin._accion', ['accion'=>'descartar-negocio', 'id'=>$n->id, 'motivo'=>true, 'label'=>'Rechazar negocio', 'confirmar'=>'¿Rechazar «'.$n->nombre.'»? Pasará a «Tiendas eliminadas».'])
                    </details>
                </article>
            @endforeach
        </div>
    </section>
@endif
<h2 class="admin-subtitulo">Todos los negocios ({{ $negocios->total() }})</h2>
<div class="negocios-cards">
    @forelse($negocios as $n)
        <article class="negocio-card">
            <div class="negocio-card-top">
                <span class="negocio-avatar" aria-hidden="true">{{ mb_strtoupper(mb_substr($n->nombre, 0, 1)) }}</span>
                @if($n->aprobado_at === null)
                    <span @class(['badge', 'badge-neutro' => $n->rechazado_at])>{{ $n->rechazado_at ? 'Esperando corrección' : 'En revisión' }}</span>
                @else
                    <span @class(['badge', $n->activo ? 'badge-exito' : 'badge-neutro'])>{{ $n->activo ? 'Abierto' : 'Cerrado' }}</span>
                @endif
            </div>
            <h3><a href="{{ route('admin.negocio', $n) }}">{{ $n->nombre }}</a></h3>
            <p class="muted">{{ $n->direccion ?: 'Sin dirección registrada' }}@if($n->barrio) · {{ $n->barrio }}@endif</p>
            <dl><dt>Propietario</dt><dd>{{ $n->user?->nombre_completo ?? 'Sin propietario' }}</dd><dt>Catálogo</dt><dd>{{ $n->productos_count }} productos</dd></dl>
            <div class="negocio-card-actions">
                <a href="{{ route('admin.negocio', $n) }}">Ver negocio →</a>
                @if($n->lat !== null && $n->lng !== null && abs($n->lat)<=90 && abs($n->lng)<=180)
                    <button type="button" class="negocio-ver-mapa secundario chico" data-negocio-id="{{ $n->id }}" hidden>Ver en mapa</button>
                @else
                    <span class="muted">Sin ubicación</span>
                @endif
            </div>
        </article>
    @empty
        @if($filtrado)
            <x-admin.vacio icono="buscar" class="vacio-filtros"><p>No hay negocios con estos filtros.</p><a href="{{ route('admin.negocios') }}" data-parcial-nav>Quitar filtros</a></x-admin.vacio>
        @else
            <x-admin.vacio icono="negocios"><p>Todavía no hay negocios registrados.</p></x-admin.vacio>
        @endif
    @endforelse
</div>
{{ $negocios->links('negocio._paginas') }}
<script type="application/json" id="negocios-map-data">{!! json_encode($ubicaciones, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) !!}</script>
