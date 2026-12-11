{{--
    Visitas para medir (pedazo «resultados» de VisitasController@index): las
    tarjetas, iguales a las de Cotizaciones (panel.css «Cotizaciones en
    tarjetas»), y sus modales. Una acción principal según el estado: anotar
    medidas, hacer la cotización o verla; lo demás va en «⋯».
--}}
@php
    $dia = fn ($f) => $f?->locale('es')->translatedFormat('j M');
    $hora = fn ($f) => $f?->locale('es')->translatedFormat('g:i a');
    $mapa = fn ($v) => 'https://www.google.com/maps/search/?api=1&query='.urlencode($v->direccion.', '.config('vitrina.ciudad'));
    $relativo = function ($v) {
        $dias = (int) today()->diffInDays($v->inicio->copy()->startOfDay(), false);

        return match (true) {
            $dias === 0 => 'Hoy',
            $dias === 1 => 'Mañana',
            $dias === -1 => 'Ayer',
            $dias < 0 => 'Hace '.abs($dias).' días',
            $dias < 7 => 'El '.$v->inicio->locale('es')->translatedFormat('l'),
            default => 'En '.$dias.' días',
        };
    };
@endphp
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
@if($visitas->isEmpty())
    @if($filtrado)
        <div class="vacio-filtros">
            <p class="inventario-vacio-titulo">Ninguna visita coincide con estos filtros.</p>
            <p class="apagado">Prueba con otro nombre, dirección o número, o mira las próximas visitas.</p>
            <a class="boton boton-claro boton-chico" href="{{ route('negocio.medida.visitas') }}" data-parcial-nav>Quitar filtros</a>
        </div>
    @else
        <div class="inventario-vacio">
            <p class="inventario-vacio-titulo">No hay visitas para medir por hacer.</p>
            <p class="apagado">Cuando un cliente necesite que vayan a tomar las medidas, agéndalo aquí: quien vaya anota las medidas y las fotos, y con eso sale la cotización.</p>
            @if($puedeVisitar)<button type="button" class="boton boton-oscuro boton-chico" data-abrir="visita-nueva">+ Agendar visita</button>@endif
        </div>
    @endif
@else
    <ul class="cot-tarjetas">
        @foreach($visitas as $v)
            @php
                $actual = $v->estadoActual();
                $pendiente = $v->estado === 'pendiente';
            @endphp
            <li @class(['cot-tarjeta', 'cot-tarjeta-vencida' => $actual === 'sin_marcar', 'cot-tarjeta-rechazada' => $actual === 'cancelada']) id="visita-{{ $v->id }}-tarjeta">
                <div class="pedido-cabeza">
                    <span class="pedido-codigo">{{ $v->codigo() }}</span>
                    <span class="pedido-hora">{{ $v->trabajador ? trim($v->trabajador->name.' '.$v->trabajador->apellidos) : 'Sin asignar' }}</span>
                </div>
                <div class="cot-chips">
                    <span @class(['chip', $v->estadoChip()])>{{ $v->estadoTexto() }}</span>
                    @if($v->cotizacion)
                        <a class="chip chip-enlace chip-acento" href="{{ route('negocio.medida', ['buscar' => $v->cotizacion->codigo()]) }}">Cotización {{ $v->cotizacion->codigo() }}</a>
                    @elseif($v->porCotizar())
                        <span class="chip chip-aviso">Por cotizar</span>
                    @endif
                    @if($v->fotos)<span class="chip">{{ count($v->fotos) }} {{ count($v->fotos) === 1 ? 'foto' : 'fotos' }}</span>@endif
                </div>
                <h3 class="cot-titulo">{{ $v->titulo }}</h3>
                <p class="cot-cliente">
                    <span class="cot-cliente-nombre">{{ $v->cliente_nombre }}</span>
                    @if($v->cliente_telefono)<a class="enlace" href="tel:{{ $v->cliente_telefono }}">{{ $v->cliente_telefono }}</a>@endif
                </p>
                {{-- Siempre está (aunque vacío) para que todas las tarjetas tengan la misma forma. --}}
                @if($v->estado === 'hecha')
                    <p class="cot-detalle">{{ $v->medidas ?: $v->notas }}</p>
                @elseif($v->estado === 'cancelada' && $v->motivo_cancelacion)
                    <p class="cot-detalle cot-motivo">«{{ $v->motivo_cancelacion }}»</p>
                @else
                    <p class="cot-detalle">{{ $v->direccion }}</p>
                @endif

                <div class="pedido-pie cot-pie">
                    @if($v->estado === 'hecha')
                        <span class="trabajo-entrega">Medida el {{ $dia($v->hecha_at) }}</span>
                    @elseif($v->estado === 'cancelada')
                        <span class="trabajo-entrega">Cancelada el {{ $dia($v->cancelada_at) }}</span>
                    @else
                        <span class="trabajo-entrega">{{ $dia($v->inicio) }} · {{ $hora($v->inicio) }}</span>
                        <span @class(['cot-fecha', 'cot-fecha-alerta' => $actual === 'sin_marcar', 'cot-fecha-aviso' => $actual === 'pendiente' && $v->inicio->isToday()])>{{ $relativo($v) }}</span>
                    @endif
                </div>

                <div class="cot-acciones">
                    @if($pendiente && $puedeVisitar)
                        <button type="button" class="boton boton-oscuro boton-chico cot-principal" data-abrir="medidas-{{ $v->id }}" aria-haspopup="dialog" aria-label="Anotar medidas"><span class="cot-boton-texto cot-texto-largo">Anotar medidas</span><span class="cot-boton-texto cot-texto-corto" aria-hidden="true">Medidas</span></button>
                    @elseif($v->porCotizar() && $puedeCotizar)
                        <form method="POST" action="{{ route('negocio.medida.visitas.cotizar', $v->id) }}" class="cot-principal">@csrf
                            <button class="boton boton-oscuro boton-chico" title="Hacer la cotización con lo medido"><span class="cot-boton-texto">Cotizar</span></button>
                        </form>
                    @elseif($v->cotizacion)
                        <a class="boton boton-claro boton-chico cot-principal" href="{{ route('negocio.medida', ['buscar' => $v->cotizacion->codigo()]) }}"><span class="cot-boton-texto">Ver cotización</span></a>
                    @elseif($v->estado === 'cancelada' && $puedeVisitar)
                        <button type="button" class="boton boton-claro boton-chico cot-principal" data-abrir="visita-{{ $v->id }}" aria-haspopup="dialog"><span class="cot-boton-texto">Reagendar</span></button>
                    @endif

                    @if($v->estado === 'hecha' && $puedeVisitar)
                        <button type="button" class="boton boton-claro boton-chico" data-abrir="medidas-{{ $v->id }}" aria-haspopup="dialog">Ver medidas</button>
                    @elseif($v->estado !== 'cancelada')
                        <a class="boton boton-claro boton-chico" href="{{ $mapa($v) }}" target="_blank" rel="noopener" title="Abrir {{ $v->direccion }} en el mapa">Mapa</a>
                    @endif

                    @if($puedeVisitar && ($pendiente || $v->porCotizar()))
                        <details class="cot-mas">
                            <summary class="boton boton-claro boton-chico" aria-label="Más acciones de {{ $v->codigo() }}" title="Más acciones">⋯</summary>
                            <div class="cot-menu">
                                @if($pendiente)
                                    <button type="button" class="cot-menu-opcion" data-abrir="visita-{{ $v->id }}" aria-haspopup="dialog">Cambiar fecha, quién va o datos</button>
                                    <form method="POST" action="{{ route('negocio.medida.visitas.estado', $v->id) }}" class="cot-menu-rechazo">@csrf
                                        <input type="hidden" name="accion" value="cancelar">
                                        <label class="campo-panel">¿Por qué se cancela? <span class="ayuda">Opcional</span>
                                            <textarea name="motivo" rows="2" maxlength="500" placeholder="El cliente ya no quiere, no estaba en casa…"></textarea>
                                        </label>
                                        <button class="boton boton-peligro boton-chico">Cancelar visita</button>
                                    </form>
                                @else
                                    <form method="POST" action="{{ route('negocio.medida.visitas.estado', $v->id) }}">@csrf
                                        <input type="hidden" name="accion" value="reabrir">
                                        <button class="cot-menu-opcion">Volver a pendiente (se marcó por error)</button>
                                    </form>
                                @endif
                            </div>
                        </details>
                    @endif
                </div>
            </li>
        @endforeach
    </ul>
    {{ $visitas->links('negocio._paginas') }}

    @if($puedeVisitar)
        @foreach($visitas as $v)
            @if($v->estado !== 'hecha')
                <dialog class="modal modal-solo-edicion modal-mediano" id="visita-{{ $v->id }}" aria-labelledby="visita-{{ $v->id }}-titulo">
                    <div class="modal-cabeza">
                        <h2 id="visita-{{ $v->id }}-titulo">{{ $v->codigo() }} · {{ $v->estado === 'cancelada' ? 'Reagendar' : 'Cambiar la visita' }}</h2>
                        <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
                    </div>
                    <div class="modal-edicion">@include('negocio._visita_form', ['v' => $v])</div>
                </dialog>
            @endif
            @if($v->estado !== 'cancelada')
                <dialog class="modal modal-solo-edicion modal-mediano" id="medidas-{{ $v->id }}" aria-labelledby="medidas-{{ $v->id }}-titulo">
                    <div class="modal-cabeza">
                        <h2 id="medidas-{{ $v->id }}-titulo">{{ $v->codigo() }} · Lo que se midió</h2>
                        <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
                    </div>
                    <div class="modal-edicion">@include('negocio._visita_medidas_form', ['v' => $v])</div>
                </dialog>
            @endif
        @endforeach
    @endif
@endif
