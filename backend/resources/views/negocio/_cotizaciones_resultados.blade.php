{{--
    Cotizaciones (pedazo «resultados» de CotizacionesController@index): las
    tarjetas, sus acciones y la paginación. Cambia al filtrar, al pasar de
    página o con el aviso «medida» cuando alguien del equipo cambia una.

    Cada tarjeta tiene una sola acción principal (la que sigue según el
    estado); lo demás va en «Más» para no llenarla de botones.
--}}
@php
    $plata = fn ($n) => '$ '.number_format((int) $n, 0, ',', '.');
    $fecha = fn ($f) => $f?->locale('es')->translatedFormat('j M');
    $fechaLarga = fn ($f) => $f?->locale('es')->translatedFormat('j M Y');
@endphp
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
@if($cotizaciones->isEmpty())
    @if($filtrado)
        <div class="vacio-filtros">
            <p class="inventario-vacio-titulo">Ninguna cotización coincide con estos filtros.</p>
            <p class="apagado">Prueba con otro nombre, número o estado, o quita los filtros para ver todas.</p>
            <a class="boton boton-claro boton-chico" href="{{ route('negocio.medida') }}" data-parcial-nav>Quitar filtros</a>
        </div>
    @else
        <div class="inventario-vacio">
            <p class="inventario-vacio-titulo">Todavía no hay cotizaciones.</p>
            <p class="apagado">Cuando un cliente pida un trabajo a la medida, anota aquí lo que quiere y cuánto vale, e imprímela para mandársela.</p>
            @if($puedeCotizar)<button type="button" class="boton boton-oscuro boton-chico" data-abrir="cotizacion-nueva">+ Hacer la primera</button>@endif
        </div>
    @endif
@else
    <ul class="cot-tarjetas">
        @foreach($cotizaciones as $c)
            @php
                $actual = $c->estadoActual();
                // Cuánto le queda al precio (solo mientras espera respuesta).
                $quedan = $actual === 'enviada' && $c->valida_hasta ? (int) today()->diffInDays($c->valida_hasta) : null;
            @endphp
            <li @class(['cot-tarjeta', 'cot-tarjeta-'.$actual]) id="fila-cotizacion-{{ $c->id }}">
                <div class="pedido-cabeza">
                    <span class="pedido-codigo">{{ $c->codigo() }}</span>
                    <span class="pedido-hora" title="Hecha el {{ $fechaLarga($c->created_at) }}{{ $c->autor ? ' por '.$c->autor->name : '' }}">{{ $fecha($c->created_at) }}</span>
                </div>
                <div class="cot-chips">
                    <span @class(['chip', $c->estadoChip()])>{{ $c->estadoTexto() }}{{ $c->respondida_por && in_array($c->estado, ['aprobada', 'rechazada'], true) ? ' en la app' : '' }}</span>
                    @if($c->estadoActual() === 'enviada' && isset($enApp[$c->cliente_telefono]))
                        {{-- Le llegó a su app: ¿ya la abrió? --}}
                        <span @class(['chip', 'chip-exito' => $c->vista_cliente_at]) title="{{ $c->vista_cliente_at ? 'La abrió el '.$c->vista_cliente_at->locale('es')->translatedFormat('j M, g:i a') : 'Le llegó a su app de Vitrina' }}">{{ $c->vista_cliente_at ? 'Vista en la app' : 'En su app, sin ver' }}</span>
                    @endif
                    @if($c->trabajo_estado)
                        <a @class(['chip', 'chip-enlace', $c->trabajoChip()]) href="{{ route('negocio.medida.trabajos', ['vista' => 'todos', 'buscar' => $c->codigo()]) }}">Trabajo: {{ mb_strtolower($c->trabajoTexto()) }}</a>
                    @endif
                    @if($c->fotos)<span class="chip" title="Tiene fotos o boceto">{{ count($c->fotos) }} {{ count($c->fotos) === 1 ? 'foto' : 'fotos' }}</span>@endif
                </div>
                <h3 class="cot-titulo">{{ $c->titulo }}</h3>
                <p class="cot-cliente">
                    <span class="cot-cliente-nombre">{{ $c->cliente_nombre }}</span>
                    @if($c->cliente_telefono)<a class="enlace" href="tel:{{ $c->cliente_telefono }}">{{ $c->cliente_telefono }}</a>@endif
                </p>
                {{-- Siempre está (aunque vacío) para que todas las tarjetas tengan la misma forma. --}}
                @if($actual === 'rechazada' && $c->motivo_rechazo)
                    <p class="cot-detalle cot-motivo">«{{ $c->motivo_rechazo }}»</p>
                @else
                    <p class="cot-detalle">{{ $c->medidas }}</p>
                @endif

                <div class="pedido-pie cot-pie">
                    <span class="pedido-total">{{ $plata($c->total) }}</span>
                    @if($actual === 'vencida')
                        <span class="cot-fecha cot-fecha-alerta">Venció el {{ $fecha($c->valida_hasta) }}</span>
                    @elseif($quedan !== null && $quedan <= 3)
                        <span class="cot-fecha cot-fecha-aviso">{{ $quedan === 0 ? 'Vence hoy' : ($quedan === 1 ? 'Vence mañana' : 'Vence en '.$quedan.' días') }}</span>
                    @elseif($c->editable() && $c->valida_hasta)
                        <span class="cot-fecha">Vale hasta {{ $fecha($c->valida_hasta) }}</span>
                    @elseif($actual === 'aprobada' && $c->entrega_estimada)
                        <span class="cot-fecha">Entrega {{ $fecha($c->entrega_estimada) }}</span>
                    @elseif($actual === 'rechazada')
                        <span class="cot-fecha">El {{ $fecha($c->rechazada_at) }}</span>
                    @endif
                </div>

                {{-- Una sola fila: la acción que sigue (ocupa lo que sobre), la hoja y «⋯» con lo demás. --}}
                @php
                    // Hecha desde una visita: todavía sin precios, lo que sigue es ponérselos.
                    $sinPrecios = $puedeCotizar && $c->estado === 'borrador' && ! $c->lineas;
                    $principal = $puedeCotizar && ! $sinPrecios ? match ($c->estado) { 'borrador' => ['enviar', 'Marcar enviada', 'Enviada'], 'enviada' => ['aprobar', 'El cliente aprobó', 'Aprobó'], default => null } : null;
                    $verTrabajo = ! $principal && ! $sinPrecios && $c->trabajo_estado;
                @endphp
                <div class="cot-acciones">
                    @if($sinPrecios)
                        <button type="button" class="boton boton-oscuro boton-chico cot-principal" data-abrir="cotizacion-{{ $c->id }}" aria-haspopup="dialog"><span class="cot-boton-texto">Ponerle precios</span></button>
                    @elseif($principal)
                        <form method="POST" action="{{ route('negocio.medida.estado', $c->id) }}" class="cot-principal">@csrf
                            <input type="hidden" name="accion" value="{{ $principal[0] }}">
                            {{-- En pantallas muy angostas sale la versión corta. --}}
                            <button class="boton boton-oscuro boton-chico" aria-label="{{ $principal[1] }}"><span class="cot-boton-texto cot-texto-largo">{{ $principal[1] }}</span><span class="cot-boton-texto cot-texto-corto" aria-hidden="true">{{ $principal[2] }}</span></button>
                        </form>
                    @elseif($verTrabajo)
                        <a class="boton boton-claro boton-chico cot-principal" href="{{ route('negocio.medida.trabajos', ['vista' => 'todos', 'buscar' => $c->codigo()]) }}"><span class="cot-boton-texto">Ver trabajo</span></a>
                    @endif
                    <a @class(['boton', 'boton-claro', 'boton-chico', 'cot-principal' => ! $principal && ! $verTrabajo && ! $sinPrecios]) href="{{ route('negocio.medida.imprimir', $c->id) }}" target="_blank" rel="noopener">Ver hoja</a>

                    @if($puedeCotizar && $c->editable())
                        <details class="cot-mas">
                            <summary class="boton boton-claro boton-chico" aria-label="Más acciones de {{ $c->codigo() }}" title="Más acciones">⋯</summary>
                            <div class="cot-menu">
                                <button type="button" class="cot-menu-opcion" data-abrir="cotizacion-{{ $c->id }}" aria-haspopup="dialog">Editar la cotización</button>
                                @if($c->estado === 'enviada')
                                    <form method="POST" action="{{ route('negocio.medida.estado', $c->id) }}">@csrf
                                        <input type="hidden" name="accion" value="borrador">
                                        <button class="cot-menu-opcion">Volver a borrador para corregirla</button>
                                    </form>
                                    <form method="POST" action="{{ route('negocio.medida.estado', $c->id) }}" class="cot-menu-rechazo">@csrf
                                        <input type="hidden" name="accion" value="rechazar">
                                        <label class="campo-panel">El cliente no la quiso. ¿Por qué?
                                            <textarea name="motivo_rechazo" rows="2" maxlength="500" required placeholder="Le pareció caro, lo hizo con otro…"></textarea>
                                        </label>
                                        <button class="boton boton-peligro boton-chico">Marcar rechazada</button>
                                    </form>
                                @else
                                    @if($c->lineas)
                                        <form method="POST" action="{{ route('negocio.medida.estado', $c->id) }}">@csrf
                                            <input type="hidden" name="accion" value="aprobar">
                                            <button class="cot-menu-opcion">El cliente ya la aprobó</button>
                                        </form>
                                    @endif
                                    <form method="POST" action="{{ route('negocio.medida.eliminar', $c->id) }}" data-confirmar="¿Borrar el borrador {{ $c->codigo() }}? No se puede deshacer.">@csrf @method('DELETE')
                                        <button class="cot-menu-opcion peligro">Borrar borrador</button>
                                    </form>
                                @endif
                            </div>
                        </details>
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
