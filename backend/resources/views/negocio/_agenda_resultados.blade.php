{{--
    Citas próximas (pedazo «resultados» de PanelNegocioController@agenda): la
    tabla, sus acciones y la paginación. Cambia al pasar de página o con el
    aviso «citas» cuando se reserva, confirma, reasigna o cancela una cita.
    Las acciones siguen las reglas de la app (Api\CitaController).
--}}
@php
    $etiqueta = ['pendiente' => 'Por confirmar', 'confirmada' => 'Confirmada', 'completada' => 'Completada', 'cancelada' => 'Cancelada', 'rechazada' => 'Rechazada', 'vencida' => 'Vencida', 'no_asistio' => 'No asistió'];
    $tono = ['pendiente' => 'chip-acento', 'confirmada' => 'chip-exito', 'cancelada' => 'chip-peligro', 'rechazada' => 'chip-peligro', 'no_asistio' => 'chip-peligro'];
@endphp
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
@if($citas->isEmpty())
    <div class="inventario-vacio">
        <p class="inventario-vacio-titulo">No hay citas próximas.</p>
        <p class="apagado">Las citas que reserven tus clientes en Vitrina aparecen aquí al instante.</p>
    </div>
@else
    <div class="tabla-scroll">
        <table class="tabla agenda-tabla">
            <thead><tr><th>Fecha</th><th>Servicio</th><th>Cliente</th><th>Profesional</th><th>Estado</th>@if($puedeAtender)<th>Acciones</th>@endif</tr></thead>
            <tbody>
            @foreach($citas as $c)
                @php
                    $suya = $puedeAtender && ($administra || $c->profesional_id === $yo->id);
                    $futura = $c->inicio?->isFuture();
                @endphp
                <tr id="cita-{{ $c->id }}">
                    <td class="fuerte">{{ $c->inicio?->format('d/m/Y') }}<br><span class="apagado">{{ $c->inicio?->format('g:i a') }} – {{ $c->fin?->format('g:i a') }}</span></td>
                    <td>{{ $c->servicio_nombre }}
                        @foreach(\App\Support\Personalizacion::detalle($c->elecciones) as $linea)<br><span class="apagado">{{ $linea }}</span>@endforeach
                        @if($c->precio !== null)<br><strong>$ {{ number_format($c->precio, 0, ',', '.') }}</strong>@endif
                        @if($c->entrega_minutos)<br><span class="apagado">{{ \App\Support\TiempoServicio::entrega($c->entrega_minutos) }}@if($dia = \App\Support\TiempoServicio::diaEntrega($c->entrega_minutos, $c->inicio)) (hacia el {{ $dia->format('d/m/Y') }})@endif</span>@endif
                    </td>
                    <td>{{ $c->cliente_nombre }}
                        @if($c->a_nombre_de)<br><span class="apagado">Para {{ $c->a_nombre_de }}</span>@endif
                        @if($c->cliente_telefono)<br><a class="enlace" href="tel:{{ $c->cliente_telefono }}">{{ $c->cliente_telefono }}</a>@endif
                        @if($c->notas)<br><span class="apagado">{{ $c->notas }}</span>@endif
                    </td>
                    <td>{{ $c->profesional ? trim($c->profesional->name.' '.$c->profesional->apellidos) : '—' }}</td>
                    <td>
                        <span @class(['chip', $tono[$c->estado] ?? null])>{{ $etiqueta[$c->estado] ?? ucfirst($c->estado) }}</span>
                        @if($c->origen === 'presencial')<br><span class="apagado">Presencial</span>@endif
                        @if($c->llegada_at)<br><span class="apagado">Llegó {{ $c->llegada_at->format('g:i a') }}</span>@endif
                        @if($c->motivo && in_array($c->estado, ['cancelada', 'rechazada'], true))<br><span class="apagado">{{ $c->motivo }}</span>@endif
                    </td>
                    @if($puedeAtender)
                        <td class="agenda-acciones">
                            @if($suya && $c->estado === 'pendiente')
                                <form method="POST" action="{{ route('negocio.citas.estado', $c->id) }}">@csrf
                                    <input type="hidden" name="estado" value="confirmada">
                                    <button class="boton boton-oscuro boton-chico">Confirmar</button>
                                </form>
                                <details class="agenda-motivo">
                                    <summary class="boton boton-claro boton-chico">Rechazar</summary>
                                    <form method="POST" action="{{ route('negocio.citas.estado', $c->id) }}">@csrf
                                        <input type="hidden" name="estado" value="rechazada">
                                        <label class="campo-panel">Motivo (lo ve el cliente)<textarea name="motivo" rows="2" maxlength="500" required></textarea></label>
                                        <button class="boton boton-peligro boton-chico">Rechazar solicitud</button>
                                    </form>
                                </details>
                            @endif
                            @if($suya && $c->estado === 'confirmada')
                                @if(! $c->llegada_at)
                                    <form method="POST" action="{{ route('negocio.citas.llegada', $c->id) }}">@csrf
                                        <button class="boton boton-oscuro boton-chico">El cliente llegó</button>
                                    </form>
                                @elseif($c->fin?->lte(now()))
                                    <form method="POST" action="{{ route('negocio.citas.estado', $c->id) }}">@csrf
                                        <input type="hidden" name="estado" value="completada">
                                        <button class="boton boton-oscuro boton-chico">Completar</button>
                                    </form>
                                @endif
                                <details class="agenda-motivo">
                                    <summary class="boton boton-claro boton-chico">Cancelar</summary>
                                    <form method="POST" action="{{ route('negocio.citas.estado', $c->id) }}">@csrf
                                        <input type="hidden" name="estado" value="cancelada">
                                        <label class="campo-panel">Motivo (lo ve el cliente)<textarea name="motivo" rows="2" maxlength="500" required></textarea></label>
                                        <button class="boton boton-peligro boton-chico">Cancelar la cita</button>
                                    </form>
                                </details>
                            @endif
                            @if($administra && $futura && in_array($c->estado, ['pendiente', 'confirmada'], true) && $profesionales->count() > 1)
                                <details class="agenda-motivo">
                                    <summary class="enlace">Reasignar</summary>
                                    <form method="POST" action="{{ route('negocio.citas.reasignar', $c->id) }}">@csrf
                                        <label class="campo-panel">Pasarla a
                                            <select name="profesional_id" required>
                                                @foreach($profesionales->where('id', '!=', $c->profesional_id) as $p)
                                                    <option value="{{ $p->id }}">{{ trim($p->name.' '.$p->apellidos) }}</option>
                                                @endforeach
                                            </select>
                                        </label>
                                        <button class="boton boton-claro boton-chico">Reasignar</button>
                                    </form>
                                </details>
                            @endif
                        </td>
                    @endif
                </tr>
            @endforeach
            </tbody>
        </table>
    </div>
    {{ $citas->links('negocio._paginas') }}
@endif
