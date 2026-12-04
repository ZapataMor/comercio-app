{{--
    Línea de tiempo de una herramienta, lo más nuevo arriba y agrupada por mes
    para que se lea por partes. $eventos: los de la etapa; $vacio: qué decir
    si no hay ninguno.
--}}
@php
    $pesos = fn (?int $v) => $v === null ? null : '$ '.number_format($v, 0, ',', '.');
    $meses = $eventos->groupBy(fn ($e) => $e->fecha->format('Y-m'));
@endphp
@if($eventos->isEmpty())
    <p class="apagado herr-vacio">{{ $vacio }}</p>
@else
    @foreach($meses as $eventosDelMes)
        <h3 class="herr-mes">{{ \Illuminate\Support\Str::ucfirst($eventosDelMes->first()->fecha->locale('es')->translatedFormat('F Y')) }}</h3>
        <ol class="herr-linea">
            @foreach($eventosDelMes as $e)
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
                            <time datetime="{{ $e->fecha->toDateString() }}">{{ $e->fecha->locale('es')->translatedFormat('j \d\e F') }}</time>
                            {{ $e->hecho_por ? ' · Lo hizo '.$e->hecho_por : '' }}
                            {{ $e->usuario ? ' · Anotó '.$e->usuario->name : '' }}
                        </p>
                    </div>
                    @if($puedeEditar && in_array($e->tipo, ['mantenimiento', 'nota'], true))
                        <form method="POST" action="{{ route('negocio.inventario.herramienta.evento.borrar', [$h->id, $e->id]) }}" class="herr-evento-borrar" data-confirmar="¿Borrar este {{ $e->tipo === 'nota' ? 'apunte' : 'mantenimiento' }} de la hoja de vida?">
                            @csrf @method('DELETE')
                            <input type="hidden" name="_herramienta" value="{{ $h->id }}">
                            <button class="enlace-boton" aria-label="Borrar {{ mb_strtolower($e->titulo()) }} del {{ $e->fecha->locale('es')->translatedFormat('j \d\e F') }}">Borrar</button>
                        </form>
                    @endif
                </li>
            @endforeach
        </ol>
    @endforeach
@endif
