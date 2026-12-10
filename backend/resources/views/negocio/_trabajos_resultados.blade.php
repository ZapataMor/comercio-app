{{--
    Trabajos en curso (pedazo «resultados» de TrabajosController@index): las
    cotizaciones aprobadas en tarjetas iguales a las de Cotizaciones (misma
    forma en todas; ver panel.css «Cotizaciones en tarjetas»). Una acción
    principal (el paso que sigue), «Ver hoja» y «⋯» con lo demás.
--}}
@php
    use App\Models\Cotizacion;
    use App\Models\Produccion;
    $plata = fn ($n) => '$ '.number_format((int) $n, 0, ',', '.');
    $fecha = fn ($f) => $f?->locale('es')->translatedFormat('D j M');
    $fechaCorta = fn ($f) => $f?->locale('es')->translatedFormat('j M');
    // El paso que sigue: [acción, texto, texto corto para pantallas angostas].
    $siguiente = [
        'por_empezar' => ['empezar', 'Empezar', 'Empezar'],
        'en_produccion' => ['listo', 'Ya está listo', 'Listo'],
        'listo' => ['entregar', 'Entregado al cliente', 'Entregado'],
    ];
@endphp
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
@if($trabajos->isEmpty())
    @if($filtrado)
        <div class="vacio-filtros">
            <p class="inventario-vacio-titulo">Ningún trabajo coincide con estos filtros.</p>
            <p class="apagado">Prueba con otro nombre o número, o mira todos los trabajos en curso.</p>
            <a class="boton boton-claro boton-chico" href="{{ route('negocio.medida.trabajos') }}" data-parcial-nav>Quitar filtros</a>
        </div>
    @else
        <div class="inventario-vacio">
            <p class="inventario-vacio-titulo">No hay trabajos en curso.</p>
            <p class="apagado">Cuando un cliente apruebe una cotización, el trabajo aparece aquí para llevarlo hasta la entrega.</p>
        </div>
    @endif
@else
    <ul class="cot-tarjetas">
        @foreach($trabajos as $t)
            @php
                $atraso = $t->diasAtraso();
                $abierto = $t->trabajo_estado !== 'entregado';
                $diasFalta = $t->entrega_estimada && ! $atraso && $abierto ? (int) today()->diffInDays($t->entrega_estimada) : null;
                $prod = $t->producciones->first();
                $principal = $puedeLlevar ? ($siguiente[$t->trabajo_estado] ?? null) : null;
                $puedeMandar = $puedeLlevar && $puedeProducir && in_array($t->trabajo_estado, ['por_empezar', 'en_produccion'], true) && ! ($prod && $prod->estado === Produccion::POR_HACER);
            @endphp
            <li @class(['cot-tarjeta', 'cot-tarjeta-vencida' => $atraso > 0, 'cot-tarjeta-rechazada' => ! $abierto]) id="trabajo-{{ $t->id }}">
                <div class="pedido-cabeza">
                    <span class="pedido-codigo">{{ $t->codigo() }}</span>
                    <span class="pedido-hora" title="Aprobada el {{ $t->aprobada_at?->locale('es')->translatedFormat('j M Y') }}">{{ $plata($t->total) }}</span>
                </div>
                <div class="cot-chips">
                    <span @class(['chip', $t->trabajoChip()])>{{ $t->trabajoTexto() }}</span>
                    @if($t->prioridad !== 'normal' && $abierto)<span @class(['chip', $t->prioridadChip()])>Prioridad {{ mb_strtolower(Cotizacion::PRIORIDADES[$t->prioridad]) }}</span>@endif
                    @if(! $abierto)
                        {{-- Entregado: lo que importa es hasta cuándo cubre la garantía. --}}
                        @if($t->enGarantia())
                            <span @class(['chip', 'chip-acento' => $t->garantia_hasta->gt(today()->addDays(30)), 'chip-aviso' => $t->garantia_hasta->lte(today()->addDays(30))]) title="Hasta el {{ $t->garantia_hasta->locale('es')->translatedFormat('j \d\e F \d\e Y') }}">Garantía hasta {{ $t->garantia_hasta->locale('es')->translatedFormat('M Y') }}</span>
                        @else
                            <span class="chip">{{ $t->garantia_meses ? 'Garantía vencida' : 'Sin garantía' }}</span>
                        @endif
                    @endif
                </div>
                <h3 class="cot-titulo">{{ $t->titulo }}</h3>
                <p class="cot-cliente">
                    <span class="cot-cliente-nombre">{{ $t->cliente_nombre }}</span>
                    @if($t->cliente_telefono)<a class="enlace" href="tel:{{ $t->cliente_telefono }}">{{ $t->cliente_telefono }}</a>@endif
                </p>
                {{-- Siempre está (aunque vacío) para que todas las tarjetas tengan la misma forma. --}}
                <p class="cot-detalle">
                    @if($prod)
                        Producción: <a class="enlace" href="{{ route('negocio.inventario.produccion') }}">{{ $prod->nombre }}</a> · {{ $prod->estado === Produccion::POR_HACER ? 'por hacer' : 'terminada' }}
                    @else
                        {{ $t->medidas }}
                    @endif
                </p>

                {{-- Abajo, lo que más importa: cuándo se entrega. --}}
                <div class="pedido-pie cot-pie">
                    @if(! $abierto)
                        <span class="trabajo-entrega">Entregado {{ $fechaCorta($t->entregado_at) }}</span>
                    @elseif($t->entrega_estimada)
                        <span class="trabajo-entrega">{{ $fecha($t->entrega_estimada) }}</span>
                        @if($atraso)
                            <span class="cot-fecha cot-fecha-alerta">Atrasado {{ $atraso }} {{ $atraso === 1 ? 'día' : 'días' }}</span>
                        @elseif($diasFalta === 0)
                            <span class="cot-fecha cot-fecha-alerta">Se entrega hoy</span>
                        @elseif($diasFalta === 1)
                            <span class="cot-fecha cot-fecha-aviso">Se entrega mañana</span>
                        @elseif($diasFalta <= 7)
                            <span class="cot-fecha cot-fecha-aviso">Faltan {{ $diasFalta }} días</span>
                        @else
                            <span class="cot-fecha">Faltan {{ $diasFalta }} días</span>
                        @endif
                    @else
                        <span class="trabajo-entrega apagado">Sin fecha de entrega</span>
                    @endif
                </div>

                <div class="cot-acciones">
                    @if($principal)
                        <form method="POST" action="{{ route('negocio.medida.trabajos.mover', $t->id) }}" class="cot-principal">@csrf
                            <input type="hidden" name="accion" value="{{ $principal[0] }}">
                            <button class="boton boton-oscuro boton-chico" aria-label="{{ $principal[1] }}"><span class="cot-boton-texto cot-texto-largo">{{ $principal[1] }}</span><span class="cot-boton-texto cot-texto-corto" aria-hidden="true">{{ $principal[2] }}</span></button>
                        </form>
                    @endif
                    <a @class(['boton', 'boton-claro', 'boton-chico', 'cot-principal' => ! $principal]) href="{{ route('negocio.medida.imprimir', $t->id) }}" target="_blank" rel="noopener">Ver hoja</a>

                    @if(! $abierto && ($puedeLlevar || $puedeGarantias))
                        <details class="cot-mas">
                            <summary class="boton boton-claro boton-chico" aria-label="Más acciones de {{ $t->codigo() }}" title="Más acciones">⋯</summary>
                            <div class="cot-menu">
                                @if($puedeGarantias)
                                    <a class="cot-menu-opcion" href="{{ route('negocio.medida.garantias', ['reclamar' => $t->id]) }}">Registrar un reclamo de garantía</a>
                                @endif
                                @if($puedeLlevar)
                                    <form method="POST" action="{{ route('negocio.medida.trabajos.garantia', $t->id) }}" class="cot-menu-form">@csrf
                                        <p class="cot-menu-titulo">Garantía</p>
                                        <label class="campo-panel">Meses desde la entrega (0 = sin garantía)
                                            <input type="number" name="garantia_meses" min="0" max="{{ Cotizacion::MAX_GARANTIA_MESES }}" required value="{{ $t->garantia_meses }}">
                                        </label>
                                        <button class="boton boton-claro boton-chico">Guardar garantía</button>
                                    </form>
                                    <form method="POST" action="{{ route('negocio.medida.trabajos.mover', $t->id) }}" class="cot-menu-separado">@csrf
                                        <input type="hidden" name="accion" value="volver">
                                        <button class="cot-menu-opcion">Volver a «listo» (se marcó por error)</button>
                                    </form>
                                @endif
                            </div>
                        </details>
                    @endif
                    @if($puedeLlevar && $abierto)
                        <details class="cot-mas">
                            <summary class="boton boton-claro boton-chico" aria-label="Más acciones de {{ $t->codigo() }}" title="Más acciones">⋯</summary>
                            <div class="cot-menu">
                                <form method="POST" action="{{ route('negocio.medida.trabajos.planear', $t->id) }}" class="cot-menu-form">@csrf
                                    <p class="cot-menu-titulo">Fecha y prioridad</p>
                                    <div class="cot-menu-campos">
                                        <label class="campo-panel">Entrega<input type="date" name="entrega_estimada" value="{{ $t->entrega_estimada?->format('Y-m-d') }}"></label>
                                        <label class="campo-panel">Prioridad
                                            <select name="prioridad">
                                                @foreach(Cotizacion::PRIORIDADES as $clave => $texto)<option value="{{ $clave }}" @selected($t->prioridad === $clave)>{{ $texto }}</option>@endforeach
                                            </select>
                                        </label>
                                    </div>
                                    <button class="boton boton-oscuro boton-chico">Guardar</button>
                                </form>
                                @if($puedeMandar)
                                    <form method="POST" action="{{ route('negocio.medida.trabajos.produccion', $t->id) }}" class="cot-menu-form">@csrf
                                        <p class="cot-menu-titulo">Mandar a producción</p>
                                        <div class="cot-menu-campos">
                                            <label class="campo-panel">Modelo
                                                <select name="modelo_id">
                                                    <option value="">Sin modelo</option>
                                                    @foreach($modelos as $m)<option value="{{ $m->id }}">{{ $m->nombre }}</option>@endforeach
                                                </select>
                                            </label>
                                            <label class="campo-panel">Cantidad<input name="cantidad" inputmode="decimal" value="1" required></label>
                                        </div>
                                        <button class="boton boton-claro boton-chico">Anotar en producción</button>
                                    </form>
                                @endif
                                @if($t->trabajo_estado !== 'por_empezar')
                                    <form method="POST" action="{{ route('negocio.medida.trabajos.mover', $t->id) }}" class="cot-menu-separado">@csrf
                                        <input type="hidden" name="accion" value="volver">
                                        <button class="cot-menu-opcion">Volver un paso (se marcó por error)</button>
                                    </form>
                                @endif
                            </div>
                        </details>
                    @endif
                </div>
            </li>
        @endforeach
    </ul>
    {{ $trabajos->links('negocio._paginas') }}
@endif
