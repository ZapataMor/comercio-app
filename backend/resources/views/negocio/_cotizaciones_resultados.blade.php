{{--
    Cotizaciones (pedazo «resultados» de CotizacionesController@index): la lista,
    sus acciones y la paginación. Cambia al filtrar, al pasar de página o con
    el aviso «medida» cuando alguien del equipo cambia una cotización.
--}}
@php
    $plata = fn ($n) => '$ '.number_format((int) $n, 0, ',', '.');
    $fecha = fn ($f) => $f?->locale('es')->translatedFormat('j M Y');
@endphp
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
@if($cotizaciones->isEmpty())
    <div class="inventario-vacio">
        @if($filtrado)
            <p class="inventario-vacio-titulo">Ninguna cotización con esos filtros.</p>
        @else
            <p class="inventario-vacio-titulo">Todavía no hay cotizaciones.</p>
            <p class="apagado">Cuando un cliente pida un trabajo a la medida, anota aquí lo que quiere y cuánto vale, e imprímela para mandársela.</p>
            @if($puedeCotizar)<button type="button" class="boton boton-oscuro boton-chico" data-abrir="cotizacion-nueva">+ Hacer la primera</button>@endif
        @endif
    </div>
@else
    <ul class="filas cotizaciones">
        @foreach($cotizaciones as $c)
            @php $actual = $c->estadoActual(); @endphp
            <li class="cotizacion" id="fila-cotizacion-{{ $c->id }}">
                <div class="cotizacion-datos">
                    <p class="cotizacion-titulo"><span class="cotizacion-codigo">{{ $c->codigo() }}</span> <strong>{{ $c->titulo }}</strong></p>
                    <p class="apagado">
                        {{ $c->cliente_nombre }}
                        @if($c->cliente_telefono) · <a class="enlace" href="tel:{{ $c->cliente_telefono }}">{{ $c->cliente_telefono }}</a>@endif
                        · {{ $fecha($c->created_at) }}@if($c->autor) por {{ $c->autor->name }}@endif
                    </p>
                    @if($c->medidas)<p class="apagado">Medidas: {{ $c->medidas }}</p>@endif
                    @if($actual === 'rechazada' && $c->motivo_rechazo)<p class="apagado">No se hizo: {{ $c->motivo_rechazo }}</p>@endif
                </div>
                <div class="cotizacion-cifras">
                    <strong class="cotizacion-total">{{ $plata($c->total) }}</strong>
                    <span class="apagado">
                        @if($c->entrega_estimada)Entrega {{ $fecha($c->entrega_estimada) }}@endif
                        @if($c->entrega_estimada && $c->valida_hasta && $c->editable()) · @endif
                        @if($c->valida_hasta && $c->editable())Válida hasta {{ $fecha($c->valida_hasta) }}@endif
                    </span>
                </div>
                <div class="cotizacion-acciones">
                    <span @class(['chip', $c->estadoChip()])>{{ $c->estadoTexto() }}</span>
                    @if($c->trabajo_estado)<a @class(['chip', 'chip-enlace', $c->trabajoChip()]) href="{{ route('negocio.medida.trabajos', ['vista' => 'todos', 'buscar' => $c->codigo()]) }}">Trabajo: {{ mb_strtolower($c->trabajoTexto()) }}</a>@endif
                    <a class="boton boton-claro boton-chico" href="{{ route('negocio.medida.imprimir', $c->id) }}" target="_blank" rel="noopener">Ver hoja</a>
                    @if($puedeCotizar)
                        @if($c->editable())
                            <button type="button" class="boton boton-claro boton-chico" data-abrir="cotizacion-{{ $c->id }}" aria-haspopup="dialog">Editar</button>
                        @endif
                        @if($c->estado === 'borrador')
                            <form method="POST" action="{{ route('negocio.medida.estado', $c->id) }}">@csrf
                                <input type="hidden" name="accion" value="enviar">
                                <button class="boton boton-oscuro boton-chico">Marcar enviada</button>
                            </form>
                            <form method="POST" action="{{ route('negocio.medida.eliminar', $c->id) }}" data-confirmar="¿Borrar el borrador {{ $c->codigo() }}? No se puede deshacer.">@csrf @method('DELETE')
                                <button class="enlace-boton peligro">Borrar</button>
                            </form>
                        @elseif($c->estado === 'enviada')
                            <form method="POST" action="{{ route('negocio.medida.estado', $c->id) }}">@csrf
                                <input type="hidden" name="accion" value="aprobar">
                                <button class="boton boton-oscuro boton-chico">El cliente aprobó</button>
                            </form>
                            <details class="agenda-motivo">
                                <summary class="boton boton-claro boton-chico">No la quiso</summary>
                                <form method="POST" action="{{ route('negocio.medida.estado', $c->id) }}">@csrf
                                    <input type="hidden" name="accion" value="rechazar">
                                    <label class="campo-panel">¿Por qué?<textarea name="motivo_rechazo" rows="2" maxlength="500" required placeholder="Le pareció caro, lo hizo con otro…"></textarea></label>
                                    <button class="boton boton-peligro boton-chico">Marcar rechazada</button>
                                </form>
                            </details>
                            <form method="POST" action="{{ route('negocio.medida.estado', $c->id) }}">@csrf
                                <input type="hidden" name="accion" value="borrador">
                                <button class="enlace-boton">Volver a borrador</button>
                            </form>
                        @endif
                    @endif
                </div>
            </li>
        @endforeach
    </ul>
    {{ $cotizaciones->links('negocio._paginas') }}

    {{-- Un modal de edición por cotización que todavía se puede cambiar. --}}
    @if($puedeCotizar)
        @foreach($cotizaciones->getCollection()->filter->editable() as $c)
            <dialog class="modal modal-solo-edicion modal-grande" id="cotizacion-{{ $c->id }}" aria-labelledby="cotizacion-{{ $c->id }}-titulo">
                <div class="modal-cabeza">
                    <h2 id="cotizacion-{{ $c->id }}-titulo">{{ $c->codigo() }} · {{ $c->titulo }}</h2>
                    <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
                </div>
                <div class="modal-edicion">@include('negocio._cotizacion_form', ['c' => $c])</div>
            </dialog>
        @endforeach
    @endif
@endif
