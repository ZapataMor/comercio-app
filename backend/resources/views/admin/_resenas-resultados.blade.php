{{--
    Zona «resultados» de la moderación de reseñas: con ?parcial=resultados
    llega solo esto. Se refresca en vivo cuando llegan reseñas o reportes,
    salvo mientras se escribe un motivo (panel-parcial.js no borra lo escrito).
--}}
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
@forelse($resenas as $r)<article class="card">
<div class="card-cabeza"><div><h3>{{ $r['autor'] }}</h3><p><x-admin.estrellas :valor="$r['estrellas']" /> {{ collect([$r['negocio'], $r['producto'], $r['fecha']])->filter()->join(' · ') }}</p></div><span @class(['badge', $r['oculta'] ? 'badge-peligro' : 'badge-exito'])>{{ $r['oculta']?'Oculta':'Visible' }}</span></div>
@if($r['comentario'])<p class="cita">{{ $r['comentario'] }}</p>@endif
@if($r['respuesta'])<p class="cita"><small>Respuesta</small>{{ $r['respuesta'] }}</p>@endif
@if(count($r['reportes']))<p class="badges" aria-label="Motivos de los reportes">@foreach($r['reportes'] as $reporte)<span class="badge">{{ $reporte['motivo'] }} ({{ $reporte['cantidad'] }})</span>@endforeach</p>@endif
<div class="moderar">
@include('admin._accion',['accion'=>$r['oculta']?'restaurar':'ocultar','id'=>$r['id'],'label'=>$r['oculta']?'Restaurar':'Ocultar','motivo'=>true])
@if(count($r['reportes']))@include('admin._accion',['accion'=>'descartar-reportes','id'=>$r['id'],'label'=>'Descartar reportes','motivo'=>false])@endif
</div>
<details id="historial-resena-{{ $r['id'] }}" style="margin-top:12px"><summary>Historial de moderación</summary>@forelse($r['historial'] as $h)<p>{{ $h['fecha'] }} · {{ $h['admin'] }} · {{ $h['accion'] }} · {{ $h['motivo'] }}</p>@empty<p class="muted">Sin acciones previas.</p>@endforelse</details></article>
@empty
    {{-- Cada lista dice por qué está vacía. --}}
    <x-admin.vacio icono="estrella"><p>{{ ['reportadas' => 'No hay reseñas reportadas por revisar.', 'ocultas' => 'No hay reseñas ocultas.'][$filtro] ?? (isset($contextoNegocio) ? 'Este negocio todavía no tiene reseñas.' : 'Todavía no hay reseñas.') }}</p></x-admin.vacio>
@endforelse
@include('admin._paginas')
