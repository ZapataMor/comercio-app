{{--
    Lo que se ve de una herramienta sin abrir nada (pedazo «resumen» de
    HerramientasController@ver): su estado, quién la tiene y si le toca
    mantenimiento. El detalle de cada cosa está en su etapa.
--}}
@php
    $fecha = fn ($f) => $f?->locale('es')->translatedFormat('j M Y');
    $m = $h->mantenimiento();
@endphp
<div class="herr-resumen">
    <span class="herr-resumen-dato"><small>Estado</small><span class="chip {{ $h->estadoChip() }}">{{ $h->estadoTexto() }}</span></span>
    @if($h->deBaja())
        <span class="herr-resumen-dato"><small>Desde</small><strong>{{ $fecha($h->baja_at) }}</strong></span>
    @else
        <span class="herr-resumen-dato"><small>La tiene</small><strong>{{ $h->responsable?->name ?? 'Nadie' }}</strong></span>
        <span class="herr-resumen-dato"><small>Mantenimiento</small>
            @if($m === 'vencido')
                <span class="chip chip-peligro">{{ $h->mantenimientoTexto() }}</span>
            @elseif($m === 'pronto')
                <span class="chip chip-aviso">{{ $h->mantenimientoTexto() }}</span>
            @elseif($h->proximo_mantenimiento)
                <strong>{{ $fecha($h->proximo_mantenimiento) }}</strong>
            @else
                <span class="apagado">Sin programar</span>
            @endif
        </span>
    @endif
</div>
