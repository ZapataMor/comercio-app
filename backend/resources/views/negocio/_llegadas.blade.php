{{--
    Pestaña Llegadas de Trabajadores (módulo «personal»): el tablero de un día.
    Lo que pide atención va primero; los que llegaron, abajo; los que descansan,
    en una línea. Viene de App\Gestion\Llegadas::tablero().
    $llegadas, $diaLlegadas, $sedes, $sedeFiltro, $variasSedes
--}}
@php
    $g = $llegadas['grupos'];
    $n = $llegadas['cuentas'];
    $esHoy = $llegadas['esHoy'];
    $enlace = fn ($d) => route('negocio.equipo', array_filter([
        'pestana' => 'llegadas',
        'dia' => $d && ! $d->isToday() ? $d->toDateString() : null,
        'sede' => $sedeFiltro?->id,
    ]));
    $nombreDia = $esHoy ? 'Hoy' : ($diaLlegadas->isYesterday() ? 'Ayer' : ucfirst($diaLlegadas->copy()->locale('es')->translatedFormat('l')));
    $fecha = $diaLlegadas->copy()->locale('es')->translatedFormat('j \d\e F');
    $mostrar = 8;
    $hayAlguien = collect($g)->sum(fn ($lista) => $lista->count()) > 0;
@endphp

<div class="llegadas-barra">
    <div class="llegadas-dia">
        <a class="boton boton-claro boton-chico" href="{{ $enlace($diaLlegadas->copy()->subDay()) }}" data-parcial-nav data-precargar aria-label="Día anterior">‹</a>
        <p><strong>{{ $nombreDia }}</strong> <span class="apagado">{{ $fecha }}</span>@if($llegadas['festivo']) <span class="chip chip-acento">Festivo: {{ $llegadas['festivo'] }}</span>@endif</p>
        @unless($esHoy)
            <a class="boton boton-claro boton-chico" href="{{ $enlace($diaLlegadas->copy()->addDay()) }}" data-parcial-nav data-precargar aria-label="Día siguiente">›</a>
            <a class="enlace" href="{{ $enlace(null) }}" data-parcial-nav data-precargar>Volver a hoy</a>
        @endunless
    </div>
    <div class="llegadas-acciones">
        @if($variasSedes)
            <form method="GET" class="catalogo-filtros" data-parcial-form>
                <input type="hidden" name="pestana" value="llegadas">
                @unless($esHoy)<input type="hidden" name="dia" value="{{ $diaLlegadas->toDateString() }}">@endunless
                <select name="sede" aria-label="Filtrar por sede">
                    <option value="">Todas las sedes</option>
                    @foreach($sedes as $s)<option value="{{ $s->id }}" @selected($sedeFiltro?->id === $s->id)>{{ $s->nombre }}</option>@endforeach
                </select>
                <noscript><button class="boton boton-claro boton-chico">Filtrar</button></noscript>
            </form>
        @endif
        @if($puedeCorregir)
            <button type="button" class="boton boton-claro boton-chico" data-abrir="corregir-llegada"
                    data-corregir="{{ json_encode(['fecha' => $diaLlegadas->toDateString(), 'nuevo' => true]) }}">+ Agregar llegada</button>
        @endif
    </div>
</div>

@if(! $hayAlguien)
    <p class="apagado catalogo-vacio">{{ $sedeFiltro ? 'Nadie trabaja en esta sede todavía.' : 'Todavía no hay trabajadores.' }}</p>
@elseif($llegadas['sinRegistro'])
    <p class="apagado catalogo-vacio">Ese día todavía no se marcaban las llegadas en Vitrina.</p>
@else
    <div class="llegadas-cuentas" role="list" aria-label="Resumen del día">
        <div class="llegadas-cuenta" role="listitem"><p>A tiempo</p><strong>{{ $n['a_tiempo'] }}</strong></div>
        <div class="llegadas-cuenta" role="listitem"><p>Tarde</p><strong>{{ $n['tarde'] }}</strong></div>
        <div @class(['llegadas-cuenta', 'llegadas-cuenta-aviso' => $n['sin_llegar'] > 0]) role="listitem"><p>{{ $esHoy ? 'No han llegado' : 'No vinieron' }}</p><strong>{{ $n['sin_llegar'] }}</strong></div>
        <div class="llegadas-cuenta" role="listitem"><p>Descansan</p><strong>{{ $n['descansan'] }}</strong></div>
    </div>

    @foreach([
        'sin_llegar' => $esHoy ? 'No han llegado' : 'No vinieron',
        'por_llegar' => 'Todavía no es su hora',
        'llegaron' => 'Llegaron',
    ] as $grupo => $titulo)
        @continue($g[$grupo]->isEmpty())
        <h2 class="llegadas-titulo">{{ $titulo }} <span class="bloque-cuenta">{{ $g[$grupo]->count() }}</span></h2>
        <ul class="llegadas-lista">
            @foreach($g[$grupo] as $i => $f)
                @if($i === $mostrar)
                    </ul>
                    <details class="llegadas-mas">
                        <summary>Ver {{ $g[$grupo]->count() - $mostrar === 1 ? 'el que falta' : 'los '.($g[$grupo]->count() - $mostrar).' restantes' }}</summary>
                        <ul class="llegadas-lista">
                @endif
                <li class="llegada-item">
                    <button type="button" class="llegada-fila" data-abrir="trabajador-{{ $f['id'] }}" aria-haspopup="dialog">
                        <span class="panel-inicial" aria-hidden="true">{{ $f['inicial'] }}</span>
                        <span class="llegada-quien">
                            <span class="llegada-nombre">{{ $f['nombre'] }}</span>
                            <span class="apagado">{{ collect([$f['cargo'], $variasSedes ? ($f['sede'] ?? 'Todas las sedes') : null])->filter()->join(' · ') ?: 'Trabajador' }}</span>
                        </span>
                        @if($grupo === 'llegaron')
                            <span class="llegada-hora">
                                {{ $f['llegada'] }}
                                @if($f['salida'])<small>Salió {{ $f['salida'] }}{{ $f['salida_la_puso'] ? ' · la dijo después' : '' }}</small>
                                @elseif($f['sin_salida'])<small class="llegada-sin-salida">Sin salida</small>@endif
                            </span>
                            @if($f['correccion'])<span class="chip" title="{{ $f['correccion'] }}">✎ Corregida</span>
                            @elseif($f['con_codigo'])<span class="chip" title="Escaneó el código de la pantalla de la sede">📍 Con el código</span>@endif
                            @if($f['minutos_tarde'] > 0)
                                <span class="chip">{{ \App\Gestion\Llegadas::textoTarde($f['minutos_tarde']) }}</span>
                            @elseif($f['minutos_tarde'] === 0)
                                <span class="chip chip-exito">A tiempo</span>
                            @else
                                <span class="chip">{{ $f['en_descanso'] ? 'Día de descanso' : ($f['sin_horario'] ? 'Sin horario' : 'Sin hora fija') }}</span>
                            @endif
                        @elseif($grupo === 'por_llegar')
                            <span class="llegada-hora apagado">Entra {{ $f['entrada_esperada'] }}</span>
                            <span class="chip">Por llegar</span>
                        @else
                            <span class="llegada-hora apagado">{{ $f['entrada_esperada'] ? 'Entraba '.$f['entrada_esperada'] : ($f['sin_horario'] ? 'Sin horario' : 'Sin hora fija') }}</span>
                            <span class="chip chip-aviso">{{ $esHoy ? 'Sin marcar' : 'No marcó' }}</span>
                        @endif
                    </button>
                    @if($puedeCorregir && $grupo !== 'por_llegar')
                        <button type="button" class="enlace-boton llegada-corregir" data-abrir="corregir-llegada"
                                data-corregir="{{ json_encode([...$f['formulario'], 'nombre' => $f['nombre']]) }}"
                                aria-label="{{ $f['formulario']['nuevo'] ? 'Agregar la llegada de' : 'Corregir la llegada de' }} {{ $f['nombre'] }}">{{ $f['formulario']['nuevo'] ? 'Agregar' : 'Corregir' }}</button>
                    @endif
                </li>
                @if($loop->last && $i >= $mostrar)
                        </ul>
                    </details>
                @endif
            @endforeach
        @if($g[$grupo]->count() <= $mostrar)</ul>@endif
    @endforeach

    @if($g['descansan']->isNotEmpty())
        {{-- Plegado: con muchos trabajadores, la lista de nombres no estorba. --}}
        <details class="llegadas-descansan">
            <summary>{{ $esHoy ? 'Descansan hoy' : 'Descansaron' }} <span class="bloque-cuenta">{{ $g['descansan']->count() }}</span></summary>
            <p>{{ $g['descansan']->map(fn ($f) => $f['nombre'].($f['motivo'] ? ' ('.$f['motivo'].')' : ''))->join(', ', ' y ') }}.</p>
        </details>
    @endif
@endif

@if($administra)
    {{-- El aviso al dueño cuando alguien no llega (Llegadas::avisarPendientes). Los chips se
         guardan al tocarlos sin recargar (panel-trabajadores.js); sin JavaScript, envían el formulario. --}}
    @php
        $espera = $negocioWeb->aviso_llegadas_min;
        $textoEspera = fn (int $m) => \App\Http\Controllers\Web\TrabajadoresController::textoEspera($m);
    @endphp
    <section class="aviso-llegadas" aria-labelledby="aviso-llegadas-titulo">
        <div class="aviso-llegadas-texto">
            <span class="aviso-llegadas-icono" aria-hidden="true">🔔</span>
            <div>
                <h3 id="aviso-llegadas-titulo">Aviso cuando alguien no llega</h3>
                <p>Te llega una notificación en la app si alguien no ha marcado su llegada pasado ese tiempo de su hora de entrada. Los que se cumplen juntos van en un solo aviso.</p>
            </div>
        </div>
        <form method="POST" action="{{ route('negocio.equipo.llegadas.aviso') }}" class="aviso-llegadas-opciones" data-aviso-form>@csrf @method('PUT')
            <div class="chips-opcion" role="group" aria-label="Cuánto esperar antes de avisarte">
                @foreach(\App\Gestion\Llegadas::ESPERAS_AVISO as $min)
                    <button name="minutos" value="{{ $min }}" class="chip-opcion" aria-pressed="{{ $espera === $min ? 'true' : 'false' }}">{{ $min % 60 === 0 ? $textoEspera($min) : $min.' min' }}</button>
                @endforeach
                <button name="minutos" value="no" class="chip-opcion" aria-pressed="{{ $espera === null ? 'true' : 'false' }}">No avisar</button>
            </div>
            <p class="aviso-llegadas-estado" data-aviso-estado aria-live="polite">{{ $espera === null ? 'Ahora no te avisamos.' : 'Ahora te avisamos a los '.$textoEspera($espera).' de su hora de entrada.' }}</p>
        </form>
    </section>

    @include('negocio._pantallas_sede')
@endif

<p class="bloque-nota llegadas-nota">Cada trabajador marca su llegada y su salida desde el Inicio de su app (con el botón o, si su sede lo pide, escaneando el código de la pantalla). La hora esperada sale de su horario en Trabajadores; hasta {{ \App\Gestion\Llegadas::TOLERANCIA_MINUTOS }} minutos después cuenta como a tiempo.</p>
