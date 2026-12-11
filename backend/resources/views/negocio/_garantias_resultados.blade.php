{{--
    Reclamos de garantía (pedazo «resultados» de GarantiasController@index):
    tarjetas iguales a las de Cotizaciones (panel.css «Cotizaciones en
    tarjetas») y sus modales. Una acción principal según el estado: empezar
    la revisión o resolverlo; lo demás va en «⋯».
--}}
@php
    $dia = fn ($f) => $f?->locale('es')->translatedFormat('j M');
    $hora = fn ($f) => $f?->locale('es')->translatedFormat('g:i a');
@endphp
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
@if($reclamos->isEmpty())
    @if($filtrado)
        <div class="vacio-filtros">
            <p class="inventario-vacio-titulo">Ningún reclamo coincide con estos filtros.</p>
            <p class="apagado">Prueba con otro nombre o número, o mira los reclamos abiertos.</p>
            <a class="boton boton-claro boton-chico" href="{{ route('negocio.medida.garantias') }}" data-parcial-nav>Quitar filtros</a>
        </div>
    @else
        <div class="inventario-vacio">
            <p class="inventario-vacio-titulo">No hay reclamos abiertos.</p>
            <p class="apagado">Cuando un cliente avise que algo falló en un trabajo entregado, regístralo aquí para revisarlo y dejar anotado cómo se resolvió.</p>
            @if($puedeAtender && $trabajosEntregados->isNotEmpty())<button type="button" class="boton boton-oscuro boton-chico" data-abrir="reclamo-nuevo">+ Registrar reclamo</button>@endif
        </div>
    @endif
@else
    <ul class="cot-tarjetas">
        @foreach($reclamos as $r)
            @php $t = $r->trabajo; @endphp
            <li @class(['cot-tarjeta', 'cot-tarjeta-vencida' => $r->demorado(), 'cot-tarjeta-rechazada' => $r->estado === 'no_procede']) id="reclamo-{{ $r->id }}-tarjeta">
                <div class="pedido-cabeza">
                    <span class="pedido-codigo">{{ $r->codigo() }}</span>
                    <span class="pedido-hora">{{ $r->atiende ? trim($r->atiende->name.' '.$r->atiende->apellidos) : 'Sin asignar' }}</span>
                </div>
                <div class="cot-chips">
                    <span @class(['chip', $r->estadoChip()])>{{ $r->estadoTexto() }}</span>
                    <span @class(['chip', 'chip-exito' => $r->en_garantia, 'chip-peligro' => ! $r->en_garantia])>{{ $r->en_garantia ? 'En garantía' : 'Fuera de garantía' }}</span>
                    @if($r->fotos)<span class="chip">{{ count($r->fotos) }} {{ count($r->fotos) === 1 ? 'foto' : 'fotos' }}</span>@endif
                </div>
                <h3 class="cot-titulo">{{ $r->problema }}</h3>
                <p class="cot-cliente">
                    <span class="cot-cliente-nombre">{{ $t->cliente_nombre }}</span>
                    @if($t->cliente_telefono)<a class="enlace" href="tel:{{ $t->cliente_telefono }}">{{ $t->cliente_telefono }}</a>@endif
                </p>
                {{-- Siempre está (aunque vacío) para que todas las tarjetas tengan la misma forma. --}}
                @if(! $r->abierto() && $r->respuesta)
                    <p @class(['cot-detalle', 'cot-motivo' => $r->estado === 'no_procede'])>{{ $r->estado === 'no_procede' ? '«'.$r->respuesta.'»' : $r->respuesta }}</p>
                @else
                    <p class="cot-detalle"><a class="enlace" href="{{ route('negocio.medida.trabajos', ['vista' => 'todos', 'buscar' => $t->codigo()]) }}">{{ $t->codigo() }}</a> · {{ $t->titulo }}</p>
                @endif

                <div class="pedido-pie cot-pie">
                    @if(! $r->abierto())
                        <span class="trabajo-entrega">{{ $r->estado === 'resuelto' ? 'Resuelto' : 'Cerrado' }} el {{ $dia($r->cerrado_at) }}</span>
                    @elseif($r->revision_at && $r->revision_at->gte(today()))
                        <span class="trabajo-entrega">Revisión {{ $dia($r->revision_at) }} · {{ $hora($r->revision_at) }}</span>
                    @else
                        <span class="trabajo-entrega">Avisó el {{ $dia($r->reportado_el) }}</span>
                        @php $dias = $r->diasAbierto(); @endphp
                        <span @class(['cot-fecha', 'cot-fecha-alerta' => $r->demorado(), 'cot-fecha-aviso' => ! $r->demorado() && $dias > 2])>{{ $dias === 0 ? 'Hoy' : ($dias === 1 ? 'Hace 1 día' : 'Hace '.$dias.' días') }}</span>
                    @endif
                </div>

                <div class="cot-acciones">
                    @if($puedeAtender && $r->estado === 'recibido')
                        <form method="POST" action="{{ route('negocio.medida.garantias.estado', $r->id) }}" class="cot-principal">@csrf
                            <input type="hidden" name="accion" value="revisar">
                            <button class="boton boton-oscuro boton-chico" title="Marcar que ya se está revisando"><span class="cot-boton-texto">Revisar</span></button>
                        </form>
                    @elseif($puedeAtender && $r->estado === 'en_revision')
                        <button type="button" class="boton boton-oscuro boton-chico cot-principal" data-abrir="reclamo-{{ $r->id }}-resolver" aria-haspopup="dialog"><span class="cot-boton-texto">Resolver</span></button>
                    @endif
                    <a @class(['boton', 'boton-claro', 'boton-chico', 'cot-principal' => ! ($puedeAtender && $r->abierto())]) href="{{ route('negocio.medida.trabajos', ['vista' => 'todos', 'buscar' => $t->codigo()]) }}">Ver trabajo</a>

                    @if($puedeAtender)
                        <details class="cot-mas">
                            <summary class="boton boton-claro boton-chico" aria-label="Más acciones de {{ $r->codigo() }}" title="Más acciones">⋯</summary>
                            <div class="cot-menu">
                                @if($r->abierto())
                                    <button type="button" class="cot-menu-opcion" data-abrir="reclamo-{{ $r->id }}" aria-haspopup="dialog">Cambiar datos, revisión o fotos</button>
                                    @if($r->estado === 'recibido')
                                        <button type="button" class="cot-menu-opcion" data-abrir="reclamo-{{ $r->id }}-resolver" aria-haspopup="dialog">Ya se resolvió</button>
                                    @endif
                                    <form method="POST" action="{{ route('negocio.medida.garantias.estado', $r->id) }}" class="cot-menu-rechazo">@csrf
                                        <input type="hidden" name="accion" value="no_procede">
                                        <label class="campo-panel">No procede. ¿Por qué?
                                            <textarea name="respuesta" rows="2" maxlength="2000" required placeholder="Golpe de un carro, mal uso, ya no estaba en garantía…"></textarea>
                                        </label>
                                        <button class="boton boton-peligro boton-chico">Marcar que no procede</button>
                                    </form>
                                @else
                                    <form method="POST" action="{{ route('negocio.medida.garantias.estado', $r->id) }}">@csrf
                                        <input type="hidden" name="accion" value="reabrir">
                                        <button class="cot-menu-opcion">Reabrir (el problema volvió)</button>
                                    </form>
                                @endif
                            </div>
                        </details>
                    @endif
                </div>
            </li>
        @endforeach
    </ul>
    {{ $reclamos->links('negocio._paginas') }}

    @if($puedeAtender)
        @foreach($reclamos->getCollection()->filter->abierto() as $r)
            <dialog class="modal modal-solo-edicion modal-mediano" id="reclamo-{{ $r->id }}" aria-labelledby="reclamo-{{ $r->id }}-titulo">
                <div class="modal-cabeza">
                    <h2 id="reclamo-{{ $r->id }}-titulo">{{ $r->codigo() }} · {{ $r->problema }}</h2>
                    <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
                </div>
                <div class="modal-edicion">@include('negocio._reclamo_form', ['r' => $r])</div>
            </dialog>
            <dialog class="modal modal-solo-edicion modal-mediano" id="reclamo-{{ $r->id }}-resolver" aria-labelledby="reclamo-{{ $r->id }}-resolver-titulo">
                <div class="modal-cabeza">
                    <h2 id="reclamo-{{ $r->id }}-resolver-titulo">{{ $r->codigo() }} · Resolver</h2>
                    <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
                </div>
                <div class="modal-edicion">
                    <form method="POST" action="{{ route('negocio.medida.garantias.estado', $r->id) }}" class="formulario producto-form">@csrf
                        <input type="hidden" name="accion" value="resolver">
                        <input type="hidden" name="_resolver" value="{{ $r->id }}">
                        @if(old('_resolver') === (string) $r->id && $errors->any())
                            <p class="ancho aviso aviso-error" role="alert">{{ $errors->first() }}</p>
                        @endif
                        <p class="ancho apagado">{{ $r->problema }} · {{ $r->trabajo->codigo() }} de {{ $r->trabajo->cliente_nombre }}{{ $r->en_garantia ? '' : ' · fuera de garantía (se cobra)' }}</p>
                        <label class="campo-panel ancho">Qué se hizo
                            <textarea name="respuesta" rows="3" maxlength="2000" required placeholder="Se cambió la rueda y se ajustó el riel; se le dio un repaso de pintura.">{{ old('_resolver') === (string) $r->id ? old('respuesta') : '' }}</textarea>
                        </label>
                        <div class="ancho botonera producto-form-acciones">
                            <button class="boton boton-oscuro boton-chico">Marcar resuelto</button>
                            <button type="button" class="enlace-boton" data-cerrar>Cancelar</button>
                        </div>
                    </form>
                </div>
            </dialog>
        @endforeach
    @endif
@endif
