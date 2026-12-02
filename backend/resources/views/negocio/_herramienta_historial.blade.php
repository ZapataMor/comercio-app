{{-- La hoja de vida de una herramienta, lo más nuevo arriba (pedazo «historial» de HerramientasController@ver). --}}
@php
    $pesos = fn (?int $v) => $v === null ? null : '$ '.number_format($v, 0, ',', '.');
    $fecha = fn ($f) => $f?->locale('es')->translatedFormat('j M Y');
@endphp
<section class="bloque herr-vida">
    <h2>Hoja de vida <span class="bloque-cuenta">{{ $h->eventos->count() }}</span></h2>
    @if($h->eventos->isEmpty())
        <p class="apagado">Todavía no tiene nada anotado.</p>
    @else
        <ol class="herr-linea">
            @foreach($h->eventos as $e)
                <li class="herr-evento herr-evento-{{ $e->tipo }}">
                    <span class="herr-evento-signo" aria-hidden="true">{{ $e->signo() }}</span>
                    <div class="herr-evento-cuerpo">
                        <p class="herr-evento-titulo">
                            <strong>{{ $e->titulo() }}</strong>
                            @if($e->costo !== null && $e->tipo === 'mantenimiento')<span class="chip">{{ $pesos($e->costo) }}</span>@endif
                            @if($e->tipo === 'mantenimiento' && $e->estado_despues)<span class="chip chip-exito">Quedó disponible</span>@endif
                        </p>
                        @if($e->descripcion)<p class="herr-evento-texto">{{ $e->descripcion }}</p>@endif
                        <p class="herr-evento-pie">
                            {{ $fecha($e->fecha) }}
                            {{ $e->hecho_por ? ' · Lo hizo '.$e->hecho_por : '' }}
                            {{ $e->usuario ? ' · Anotó '.$e->usuario->name : '' }}
                        </p>
                    </div>
                    @if($puedeEditar && in_array($e->tipo, ['mantenimiento', 'nota'], true))
                        <form method="POST" action="{{ route('negocio.inventario.herramienta.evento.borrar', [$h->id, $e->id]) }}" class="herr-evento-borrar" data-confirmar="¿Borrar este {{ $e->tipo === 'nota' ? 'apunte' : 'mantenimiento' }} de la hoja de vida?">
                            @csrf @method('DELETE')
                            <button class="enlace-boton" aria-label="Borrar">Borrar</button>
                        </form>
                    @endif
                </li>
            @endforeach
        </ol>
    @endif
</section>
