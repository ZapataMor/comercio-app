{{--
    Tareas (pedazo «tareas» de TrabajadoresController@index): los grupos (Atrasadas,
    Hoy, Mañana…) y el modal de cada tarea, también de las que se abren desde la
    ficha de un trabajador. Cambia al filtrar o con los avisos «tareas» y «equipo».
--}}
@php
    use App\Models\Pedido;
    $inicial = fn (?string $n) => mb_strtoupper(mb_substr($n ?: '?', 0, 1));
    $tonoTarea = fn ($t) => match ($t->estado) { 'hecha' => 'chip-exito', 'en_curso' => 'chip-acento', default => '' };
    $fechaCorta = fn ($f) => $f->isToday() ? 'Hoy' : ($f->isTomorrow() ? 'Mañana' : ($f->isYesterday() ? 'Ayer' : $f->copy()->locale('es')->translatedFormat('D j M')));
    // Grupo de cada tarea.
    $grupoTarea = function ($t) {
        if ($t->estado === 'hecha') {
            return 'Hechas';
        }
        if (! $t->fecha) {
            return 'Sin fecha';
        }

        return match (true) {
            $t->fecha->lt(today()) => 'Atrasadas',
            $t->fecha->isToday() => 'Hoy',
            $t->fecha->isTomorrow() => 'Mañana',
            default => 'Próximos días',
        };
    };
    $ordenGrupos = ['Atrasadas', 'Hoy', 'Mañana', 'Próximos días', 'Sin fecha', 'Hechas'];
    $porGrupo = $tareas->groupBy($grupoTarea)->sortBy(fn ($v, $k) => array_search($k, $ordenGrupos, true));
@endphp
<span hidden data-cuenta="{{ $cuentaTareas }}"></span>
@if($tareas->isEmpty())
    @if($filtradoTareas)
        {{-- Hay tareas, pero no con estos filtros: se dice y se ofrece quitarlos. --}}
        <div class="vacio-filtros">
            <p class="inventario-vacio-titulo">Ninguna tarea coincide con estos filtros.</p>
            <p class="apagado">Prueba con otro estado u otro trabajador, o quita los filtros para ver las que están por hacer.</p>
            <a class="boton boton-claro boton-chico" href="{{ route('negocio.equipo', ['pestana' => 'tareas']) }}" data-parcial-nav>Quitar filtros</a>
        </div>
    @else
        <div class="inventario-vacio">
            <p class="inventario-vacio-titulo">No hay tareas por hacer.</p>
            <p class="apagado">Una tarea puede ser algo por hacer o atender un pedido en curso; a quien la recibe le llega a su app.</p>
            @if($puedeAsignar)<button type="button" class="boton boton-oscuro boton-chico" data-abrir="tarea-nueva">+ Asignar la primera</button>@endif
        </div>
    @endif
@else
    @foreach($porGrupo as $grupo => $delGrupo)
        <section class="tareas-grupo">
            <h2 @class(['tareas-grupo-titulo', 'atrasadas' => $grupo === 'Atrasadas'])>{{ $grupo }} <span class="bloque-cuenta">{{ $delGrupo->count() }}</span></h2>
            <ul class="tareas">
                @foreach($delGrupo as $t)
                    @php $puedeMarcar = $puedeAsignar || $t->user_id === auth()->id(); @endphp
                    <li @class(['tarea', 'hecha' => $t->estado === 'hecha', 'urgente' => $t->urgente && $t->estado !== 'hecha'])>
                        <button type="button" class="tarea-abrir" data-abrir="tarea-{{ $t->id }}" aria-haspopup="dialog">
                            <span class="tarea-chips">
                                <span @class(['chip', $tonoTarea($t)])>{{ $t->estadoTexto() }}</span>
                                @if($t->urgente && $t->estado !== 'hecha')<span class="chip chip-peligro">Urgente</span>@endif
                                @if($t->pedido)<span class="chip tarea-pedido">🧾 {{ $t->pedido->codigo ?? '#'.$t->pedido->id }}</span>@endif
                            </span>
                            <span class="tarea-titulo">{{ $t->titulo }}</span>
                            @if($t->descripcion)<span class="tarea-descripcion">{{ $t->descripcion }}</span>@endif
                            <span class="tarea-quien">
                                <span class="panel-inicial" aria-hidden="true">{{ $inicial($t->trabajador?->name) }}</span>
                                <span>{{ $t->trabajador?->name ?? 'Sin trabajador' }}</span>
                                @if($t->fecha)<span @class(['tarea-fecha', 'atrasada' => $t->atrasada()])>{{ $fechaCorta($t->fecha) }}</span>@endif
                            </span>
                        </button>
                        @if($puedeMarcar && $t->estado !== 'hecha')
                            <form method="POST" action="{{ route('negocio.equipo.tareas.estado', $t->id) }}" class="tarea-pie">@csrf @method('PATCH')
                                @if($t->estado === 'pendiente')
                                    <button class="enlace-boton" name="estado" value="en_curso">Empezar</button>
                                @endif
                                <button class="boton boton-claro boton-chico" name="estado" value="hecha">✓ Marcar hecha</button>
                            </form>
                        @endif
                    </li>
                @endforeach
            </ul>
        </section>
    @endforeach
@endif

{{-- ---------------------------------------------- Modal de cada tarea --}}
@php $conModal = $tareas->concat($tareasDe->flatten())->unique('id'); @endphp
@foreach($conModal as $t)
    @php $puedeMarcar = $puedeAsignar || $t->user_id === auth()->id(); @endphp
    <dialog class="modal modal-mediano" id="tarea-{{ $t->id }}" aria-labelledby="tarea-{{ $t->id }}-titulo">
        <div class="modal-cabeza">
            <div class="pedido-modal-titulo">
                <span @class(['chip', $tonoTarea($t)])>{{ $t->estadoTexto() }}</span>
                @if($t->urgente && $t->estado !== 'hecha')<span class="chip chip-peligro">Urgente</span>@endif
                @if($t->atrasada())<span class="chip chip-peligro">Atrasada</span>@endif
            </div>
            <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
        </div>
        <div class="modal-detalle pedido-detalle">
            <h2 id="tarea-{{ $t->id }}-titulo" class="tarea-modal-titulo">{{ $t->titulo }}</h2>
            @if($t->descripcion)<p class="detalle-descripcion">{{ $t->descripcion }}</p>@endif

            @if($puedeMarcar)
                <form method="POST" action="{{ route('negocio.equipo.tareas.estado', $t->id) }}" class="tarea-estados" role="group" aria-label="Estado de la tarea">@csrf @method('PATCH')
                    @foreach(\App\Models\TareaTrabajo::ESTADOS as $valor => $texto)
                        <button name="estado" value="{{ $valor }}" @class(['tarea-estado', 'activo' => $t->estado === $valor]) @if($t->estado === $valor) aria-pressed="true" disabled @else aria-pressed="false" @endif>{{ $valor === 'hecha' ? '✓ ' : '' }}{{ $texto }}</button>
                    @endforeach
                </form>
            @endif

            <dl class="detalle-datos tarea-datos">
                <dt>Trabajador</dt><dd>{{ $t->trabajador?->name ?? '—' }}{{ $t->trabajador ? ' '.$t->trabajador->apellidos : '' }}</dd>
                <dt>Para cuándo</dt><dd>{{ $t->fecha ? ucfirst($t->fecha->copy()->locale('es')->translatedFormat('l j \d\e F')) : 'Sin fecha' }}</dd>
                @if($variasSedes)<dt>Sede</dt><dd>{{ $t->sede?->nombre ?? 'Todas las sedes' }}</dd>@endif
                @if($t->pedido)
                    <dt>Pedido</dt>
                    <dd>
                        <strong class="pedido-codigo">{{ $t->pedido->codigo ?? '#'.$t->pedido->id }}</strong>
                        <span class="chip">{{ Pedido::ESTADO_LABEL[$t->pedido->estado] ?? $t->pedido->estado }}</span>
                        <span>{{ $t->pedido->cliente?->name ?? 'Cliente' }} · $ {{ number_format((float) $t->pedido->total, 0, ',', '.') }}</span>
                        <a class="enlace" href="{{ route('negocio.pedidos', ['buscar' => $t->pedido->codigo]) }}">Ver el pedido</a>
                    </dd>
                @endif
                <dt>Asignada por</dt><dd>{{ $t->creador?->name ?? '—' }} · {{ $t->created_at->format('d/m/Y g:i a') }}</dd>
                @if($t->hecha_at)<dt>Hecha</dt><dd>{{ $t->hecha_at->format('d/m/Y g:i a') }}</dd>@endif
            </dl>

            @if($puedeAsignar)
                <div class="detalle-acciones">
                    <button type="button" class="boton boton-oscuro boton-chico" data-editar>Editar</button>
                    <form method="POST" action="{{ route('negocio.equipo.tareas.eliminar', $t->id) }}" data-confirmar="¿Eliminar la tarea «{{ $t->titulo }}»?">@csrf @method('DELETE')
                        <button class="boton boton-chico boton-peligro">Eliminar</button>
                    </form>
                </div>
            @endif
        </div>
        @if($puedeAsignar)
            <div class="modal-edicion">
                <h2>Editar la tarea</h2>
                @include('negocio._tarea_form', ['t' => $t])
            </div>
        @endif
    </dialog>
@endforeach
