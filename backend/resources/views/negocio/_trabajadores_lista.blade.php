{{--
    Trabajadores (pedazo «trabajadores» de TrabajadoresController@index): las
    tarjetas, las invitaciones y el modal de cada uno. Es lo único que cambia
    al filtrar por sede o cuando el equipo o sus tareas cambian en la app o en
    otra pestaña (panel-parcial.js con los avisos «equipo» y «tareas»).
--}}
@php
    use App\Gestion\Horario;
    use App\Gestion\Modulos;
    use App\Http\Controllers\Web\TrabajadoresController;
    $hoy = now();
    $diaHoy = $hoy->isoWeekday();
    $rolDe = fn ($m) => $m->pivot->rol === 'propietario' ? 'Dueño' : ($m->pivot->administrador ? 'Administrador' : 'Trabajador');
    $inicial = fn (?string $n) => mb_strtoupper(mb_substr($n ?: '?', 0, 1));
    $sedeDe = fn ($id) => $id ? $sedes->firstWhere('id', (int) $id) : null;
    $tonoTarea = fn ($t) => match ($t->estado) { 'hecha' => 'chip-exito', 'en_curso' => 'chip-acento', default => '' };
    $fechaCorta = fn ($f) => $f->isToday() ? 'Hoy' : ($f->isTomorrow() ? 'Mañana' : ($f->isYesterday() ? 'Ayer' : $f->copy()->locale('es')->translatedFormat('D j M')));
@endphp
<span hidden data-cuenta="{{ $cuentaTrabajadores }}"></span>
@if($miembros->isEmpty())
    @if($sedeFiltro)
        {{-- Hay trabajadores, pero no en esta sede: se dice y se ofrece ver todos. --}}
        <div class="vacio-filtros">
            <p class="inventario-vacio-titulo">Nadie trabaja en {{ $sedeFiltro->nombre }} todavía.</p>
            <p class="apagado">Elige otra sede o mira a todo el equipo.</p>
            <a class="boton boton-claro boton-chico" href="{{ route('negocio.equipo') }}" data-parcial-nav>Ver todas las sedes</a>
        </div>
    @else
        <div class="inventario-vacio">
            <p class="inventario-vacio-titulo">Todavía no hay trabajadores.</p>
            <p class="apagado">Se asocian con el código que cada persona tiene en su app de Vitrina.</p>
            @if($administra)<button type="button" class="boton boton-oscuro boton-chico" data-abrir="asociar">+ Asociar el primero</button>@endif
        </div>
    @endif
@else
    <ul class="trabajadores">
        @foreach($miembros as $m)
            @php
                $h = Horario::leer($m->pivot->horario);
                $sede = $sedeDe($m->pivot->sede_id);
                $suyas = $tareasDe->get($m->id, collect());
                $horasHoy = Horario::horasDelDia($h, $diaHoy);
            @endphp
            <li>
                <button type="button" class="trabajador" data-abrir="trabajador-{{ $m->id }}" aria-haspopup="dialog">
                    <span class="trabajador-cabeza">
                        <span class="panel-inicial" aria-hidden="true">{{ $inicial($m->name) }}</span>
                        <span class="trabajador-quien">
                            <span class="trabajador-nombre" title="{{ $m->name }} {{ $m->apellidos }}">{{ $m->name }} {{ $m->apellidos }}</span>
                            @if($m->pivot->cargo)<span class="trabajador-cargo" title="{{ $m->pivot->cargo }}">{{ $m->pivot->cargo }}</span>@endif
                        </span>
                        {{-- Solo quien se distingue lleva etiqueta: «Trabajador» lo son casi todos y le quitaba espacio al nombre. --}}
                        @if($m->pivot->rol === 'propietario' || $m->pivot->administrador)<span class="chip chip-acento">{{ $rolDe($m) }}</span>@endif
                    </span>
                    <span class="trabajador-semana" aria-label="Días de trabajo: {{ Horario::resumen($h) }}">
                        @foreach(Horario::INICIALES as $d => $letra)
                            <span @class(['semana-dia', 'si' => isset($h[$d]), 'hoy' => $d === $diaHoy]) title="{{ Horario::DIAS[$d] }}{{ isset($h[$d]) ? '' : ': descansa' }}" aria-hidden="true">{{ $letra }}</span>
                        @endforeach
                        <span class="trabajador-resumen" title="{{ Horario::resumen($h) }}">{{ Horario::resumen($h) }}</span>
                    </span>
                    {{-- La sede va en su propia línea (no en el pie): así el pie siempre ocupa una sola fila. --}}
                    @if($variasSedes)<span class="trabajador-sede" title="{{ $sede?->nombre ?? 'Todas las sedes' }}">📍 {{ $sede?->nombre ?? 'Todas las sedes' }}</span>@endif
                    <span class="trabajador-pie">
                        @if($h === null)
                            <span class="chip">Sin días definidos</span>
                        @elseif(Horario::trabaja($h, $hoy))
                            <span class="chip chip-exito" title="Hoy trabaja{{ $horasHoy ? ' · '.$horasHoy : '' }}">Hoy trabaja{{ $horasHoy ? ' · '.$horasHoy : '' }}</span>
                        @else
                            <span class="chip">Hoy descansa</span>
                        @endif
                        @if($suyas->isNotEmpty())<span class="chip chip-acento trabajador-tareas">{{ $suyas->count() }} {{ $suyas->count() === 1 ? 'tarea' : 'tareas' }}</span>@endif
                    </span>
                </button>
            </li>
        @endforeach
    </ul>
@endif

@if($invitaciones->isNotEmpty())
    <h2 class="trabajadores-subtitulo">Invitaciones sin aceptar <span class="bloque-cuenta">{{ $invitaciones->count() }}</span></h2>
    <ul class="trabajadores">
        @foreach($invitaciones as $i)
            @php $h = Horario::leer($i->horario); @endphp
            <li class="trabajador trabajador-invitado">
                <span class="trabajador-cabeza">
                    <span class="panel-inicial" aria-hidden="true">{{ $inicial($i->invitado?->name) }}</span>
                    <span class="trabajador-quien">
                        <span class="trabajador-nombre" title="{{ $i->invitado?->nombre_completo ?? 'Persona' }}">{{ $i->invitado?->nombre_completo ?? 'Persona' }}</span>
                        <span class="trabajador-cargo" title="{{ $i->cargo ?: 'Trabajador' }}">{{ $i->cargo ?: 'Trabajador' }}{{ $variasSedes ? ' · '.($i->sede?->nombre ?? 'Todas las sedes') : '' }}</span>
                    </span>
                    <span class="chip">Pendiente</span>
                </span>
                <p class="trabajador-espera">Invitado el {{ $i->created_at->format('d/m/Y') }}. Queda asociado cuando acepte la invitación en su app.</p>
                <p class="trabajador-resumen">{{ Horario::resumen($h) }}</p>
                @if($administra)
                    <form method="POST" action="{{ route('negocio.equipo.invitacion.cancelar', $i->id) }}" class="trabajador-pie" data-confirmar="¿Cancelar la invitación de {{ $i->invitado?->name }}?">@csrf @method('DELETE')
                        <button class="boton boton-chico boton-peligro">Cancelar invitación</button>
                    </form>
                @endif
            </li>
        @endforeach
    </ul>
@endif

{{-- ------------------------------------------- Modal de cada trabajador --}}
@foreach($miembros as $m)
    @php
        $h = Horario::leer($m->pivot->horario);
        $sede = $sedeDe($m->pivot->sede_id);
        $todosLosPermisos = $m->pivot->rol === 'propietario' || $m->pivot->administrador;
        $suyos = json_decode($m->pivot->permisos_gestion ?? '[]', true) ?: [];
        $suyas = $tareasDe->get($m->id, collect());
    @endphp
    <dialog class="modal modal-mediano" id="trabajador-{{ $m->id }}" aria-labelledby="trabajador-{{ $m->id }}-titulo">
        <div class="modal-cabeza">
            <div class="pedido-modal-titulo">
                <h2 id="trabajador-{{ $m->id }}-titulo">{{ $m->name }} {{ $m->apellidos }}</h2>
                <span @class(['chip', 'chip-acento' => $todosLosPermisos])>{{ $rolDe($m) }}</span>
            </div>
            <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
        </div>

        <div class="modal-detalle pedido-detalle">
            <div class="trabajador-ficha">
                <span class="panel-inicial" aria-hidden="true">{{ $inicial($m->name) }}</span>
                <div>
                    <p class="trabajador-ficha-cargo">{{ $m->pivot->cargo ?: 'Sin cargo' }}</p>
                    {{-- El código (para asociar) y los permisos de cada uno son cosa de quien administra. --}}
                    <p class="apagado">@if($administra)Código <strong class="trabajador-codigo">#{{ $m->codigo_publico }}</strong>@endif @if($m->pivot->created_at){{ $administra ? '·' : '' }} En el negocio desde el {{ $m->pivot->created_at->format('d/m/Y') }}@endif</p>
                    @if($m->telefono)<p><a class="enlace" href="tel:{{ $m->telefono }}">{{ $m->telefono }}</a></p>@endif
                </div>
            </div>

            <div class="pedido-columnas trabajador-columnas">
                <section class="pedido-caja">
                    <h3>Días de trabajo</h3>
                    <p class="trabajador-resumen-grande">{{ Horario::resumen($h) }}</p>
                    <ul class="trabajador-dias">
                        @foreach(Horario::DIAS as $d => $nombre)
                            <li @class(['si' => isset($h[$d]), 'hoy' => $d === $diaHoy])>
                                <span>{{ $nombre }}@if($d === $diaHoy) <small>hoy</small>@endif</span>
                                <strong>{{ isset($h[$d]) ? (Horario::horasDelDia($h, $d) ?? 'Sin hora fija') : 'Descansa' }}</strong>
                            </li>
                        @endforeach
                    </ul>
                    <p class="trabajador-sede-linea">📍 {{ $variasSedes ? ($sede?->nombre ?? 'Todas las sedes') : ($sedes->first()?->nombre ?? 'Sede principal') }}</p>
                </section>

                @if($administra)
                <section class="pedido-caja">
                    <h3>Permisos</h3>
                    @if($todosLosPermisos)
                        <p>{{ $m->pivot->rol === 'propietario' ? 'Es el dueño: tiene todos los permisos.' : 'Es administrador del negocio: tiene todos los permisos.' }}</p>
                    @else
                        <ul class="trabajador-permisos-lista">
                            @foreach(array_slice(TrabajadoresController::PERMISOS_VITRINA, 0, 3, true) as $permiso => $texto)
                                @php $tiene = (bool) $m->pivot->$permiso; @endphp
                                <li class="permiso"><span @class(['permiso-marca', 'si' => $tiene])>{{ $tiene ? '✓' : '·' }}</span> {{ $texto }}</li>
                            @endforeach
                        </ul>
                        @php $deModulos = array_intersect_key($asignables, array_flip($suyos)); @endphp
                        @if($asignables)
                            <p class="trabajador-modulos-titulo">De los módulos</p>
                            @if($deModulos)
                                <ul class="trabajador-permisos-lista">
                                    @foreach($deModulos as $permiso => [$modulo, $texto])
                                        <li class="permiso"><span class="permiso-marca si">✓</span> <span>{{ $texto }} <span class="apagado">· {{ Modulos::get($modulo)['nombre'] }}</span></span></li>
                                    @endforeach
                                </ul>
                            @else
                                <p class="apagado">Ninguno todavía.</p>
                            @endif
                        @endif
                    @endif
                </section>
                @endif
            </div>

            <section class="pedido-caja">
                <div class="caja-barra">
                    <h3>Tareas por hacer <span class="bloque-cuenta">{{ $suyas->count() }}</span></h3>
                    @if($puedeAsignar)<button type="button" class="boton boton-claro boton-chico" data-abrir="tarea-nueva" data-para="{{ $m->id }}">+ Asignarle una tarea</button>@endif
                </div>
                @if($suyas->isEmpty())
                    <p class="apagado">No tiene tareas por hacer.</p>
                @else
                    <ul class="trabajador-tareas-lista">
                        @foreach($suyas as $t)
                            <li>
                                <button type="button" class="trabajador-tarea" data-abrir="tarea-{{ $t->id }}">
                                    <span @class(['chip', $tonoTarea($t)])>{{ $t->estadoTexto() }}</span>
                                    <span class="trabajador-tarea-titulo">{{ $t->titulo }}</span>
                                    @if($t->urgente)<span class="chip chip-peligro">Urgente</span>@endif
                                    @if($t->fecha)<span @class(['tarea-fecha', 'atrasada' => $t->atrasada()])>{{ $fechaCorta($t->fecha) }}</span>@endif
                                </button>
                            </li>
                        @endforeach
                    </ul>
                @endif
            </section>

            @if(isset($pestanasModulos['llegadas']) || isset($pestanasModulos['pagos']))
                <div class="pedido-columnas trabajador-columnas">
                    @isset($pestanasModulos['llegadas'])
                        <section class="pedido-caja">
                            <h3>Llegada de hoy</h3>
                            @php $suya = $llegadasHoy->get($m->id); $tardeHoy = $suya?->minutosTarde(); @endphp
                            @if($suya)
                                <p>
                                    Llegó a las <strong>{{ Horario::hora($suya->entrada_at->format('H:i')) }}</strong>
                                    @if($tardeHoy > 0)<span class="chip">{{ \App\Gestion\Llegadas::textoTarde($tardeHoy) }}</span>@elseif($tardeHoy === 0)<span class="chip chip-exito">A tiempo</span>@endif
                                </p>
                                <p class="apagado">{{ $suya->salida_at ? 'Salió a las '.Horario::hora($suya->salida_at->format('H:i')) : 'Todavía no marca la salida.' }}</p>
                            @elseif(Horario::trabaja($h, $hoy) || $h === null)
                                <p class="apagado">Todavía no marca su llegada{{ ($e = Horario::leer($m->pivot->horario)[$diaHoy]['entrada'] ?? null) ? ' (entra a las '.Horario::hora($e).')' : '' }}.</p>
                            @else
                                <p class="apagado">Hoy descansa.</p>
                            @endif
                            <p class="llegada-ficha-acciones">
                                <a class="enlace" href="{{ route('negocio.equipo', ['pestana' => 'llegadas']) }}">Ver las llegadas del día</a>
                                @if($puedeCorregir)
                                    <button type="button" class="enlace-boton" data-abrir="corregir-llegada"
                                            data-corregir="{{ json_encode(['user_id' => $m->id, 'nombre' => trim($m->name.' '.$m->apellidos), 'fecha' => today()->toDateString(), 'entrada' => $suya?->entrada_at->format('H:i'), 'salida' => $suya?->salida_at?->format('H:i'), 'nuevo' => ! $suya]) }}">{{ $suya ? 'Corregir' : 'Agregar' }}</button>
                                @endif
                            </p>
                        </section>
                    @endisset
                    @isset($pestanasModulos['pagos'])
                        <section class="pedido-caja">
                            <h3>Pagos @if($pestanasModulos['pagos']['pronto'])<span class="pestana-pronto">pronto</span>@endif</h3>
                            <p class="apagado">Se van a definir con un contador.</p>
                        </section>
                    @endisset
                </div>
            @endif

            @if($administra)
                <div class="detalle-acciones">
                    <button type="button" class="boton boton-oscuro boton-chico" data-editar>Editar sede, días y permisos</button>
                    @if($m->pivot->rol !== 'propietario' && $m->id !== auth()->id())
                        <form method="POST" action="{{ route('negocio.equipo.quitar', $m->id) }}" data-confirmar="¿Quitar a {{ $m->name }} del negocio? Deja de ver los pedidos y sus tareas por hacer se borran.">@csrf @method('DELETE')
                            <button class="boton boton-chico boton-peligro">Quitar del negocio</button>
                        </form>
                    @endif
                </div>
            @endif
        </div>

        @if($administra)
            <div class="modal-edicion">
                <h2>Editar a {{ $m->name }}</h2>
                @include('negocio._trabajador_form', ['m' => $m])
            </div>
        @endif
    </dialog>
@endforeach
