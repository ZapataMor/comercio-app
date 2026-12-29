{{-- Un día de un probador (Probadores::celda). El clic lo cambia: admin-probadores.js. --}}
@php($signo = ['si' => '✓', 'no' => '✕', 'vacio' => '', 'antes' => '–'][$celda['estado']])
@php($dice = $dia->locale('es')->isoFormat('dddd D [de] MMMM').': '.$celda['detalle'])
@if($celda['siguiente'])
<button type="button" @class(['prob-dia', 'prob-'.$celda['estado'], 'prob-manual' => $celda['manual']]) data-usuario="{{ $persona->id }}" data-fecha="{{ $dia->toDateString() }}" data-marca="{{ $celda['siguiente'] }}" title="{{ $dice }}" aria-label="{{ $persona->nombre_completo }}, {{ $dice }}. Cambiar">{{ $signo }}</button>
@else
<span class="prob-dia prob-antes" title="{{ $dice }}"><span aria-hidden="true">{{ $signo }}</span><span class="solo-lector">{{ $celda['detalle'] }}</span></span>
@endif
