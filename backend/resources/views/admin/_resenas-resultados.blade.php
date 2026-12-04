{{--
    Zona «resultados» de la moderación de reseñas: con ?parcial=resultados
    llega solo esto. Se refresca en vivo cuando llegan reseñas o reportes,
    salvo mientras se escribe un motivo (panel-parcial.js no borra lo escrito).
--}}
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
@forelse($resenas as $r)<article class="card"><h2>{{ $r['autor'] }} · {{ $r['estrellas'] }} / 5</h2><p>{{ $r['negocio'] }} · {{ $r['producto'] }} · {{ $r['fecha'] }} · {{ $r['oculta']?'Oculta':'Visible' }}</p><p>{{ $r['comentario'] }}</p>@if($r['respuesta'])<p>Respuesta: {{ $r['respuesta'] }}</p>@endif
@foreach($r['reportes'] as $reporte)<p>{{ $reporte['motivo'] }} ({{ $reporte['cantidad'] }})</p>@endforeach
@include('admin._accion',['accion'=>$r['oculta']?'restaurar':'ocultar','id'=>$r['id'],'label'=>$r['oculta']?'Restaurar':'Ocultar','motivo'=>true])
@if(count($r['reportes']))@include('admin._accion',['accion'=>'descartar-reportes','id'=>$r['id'],'label'=>'Descartar reportes','motivo'=>false])@endif
<details id="historial-resena-{{ $r['id'] }}"><summary>Historial de moderación</summary>@forelse($r['historial'] as $h)<p>{{ $h['fecha'] }} · {{ $h['admin'] }} · {{ $h['accion'] }} · {{ $h['motivo'] }}</p>@empty<p>Sin acciones previas.</p>@endforelse</details></article>
@empty
    {{-- Cada lista dice por qué está vacía. --}}
    <p class="card">{{ ['reportadas' => 'No hay reseñas reportadas por revisar.', 'ocultas' => 'No hay reseñas ocultas.'][$filtro] ?? (isset($contextoNegocio) ? 'Este negocio todavía no tiene reseñas.' : 'Todavía no hay reseñas.') }}</p>
@endforelse
@include('admin._paginas')
