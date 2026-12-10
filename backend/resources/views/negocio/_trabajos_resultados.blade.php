{{--
    Trabajos en curso (pedazo «resultados» de TrabajosController@index): las
    cotizaciones aprobadas con su entrega, prioridad, estado y producción.
--}}
@php
    use App\Models\Cotizacion;
    use App\Models\Produccion;
    $plata = fn ($n) => '$ '.number_format((int) $n, 0, ',', '.');
    $fecha = fn ($f) => $f?->locale('es')->translatedFormat('D j M');
    $siguiente = [
        'por_empezar' => ['empezar', 'Empezar'],
        'en_produccion' => ['listo', 'Ya está listo'],
        'listo' => ['entregar', 'Entregado al cliente'],
    ];
@endphp
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
@if($trabajos->isEmpty())
    <div class="inventario-vacio">
        @if($filtrado)
            <p class="inventario-vacio-titulo">Ningún trabajo con esos filtros.</p>
        @else
            <p class="inventario-vacio-titulo">No hay trabajos en curso.</p>
            <p class="apagado">Cuando un cliente apruebe una cotización, el trabajo aparece aquí para llevarlo hasta la entrega.</p>
        @endif
    </div>
@else
    <ul class="filas cotizaciones trabajos">
        @foreach($trabajos as $t)
            @php
                $atraso = $t->diasAtraso();
                $diasFalta = $t->entrega_estimada && ! $atraso && $t->trabajo_estado !== 'entregado' ? (int) today()->diffInDays($t->entrega_estimada) : null;
                $prod = $t->producciones->first();
            @endphp
            <li @class(['cotizacion', 'trabajo', 'trabajo-atrasado' => $atraso > 0]) id="trabajo-{{ $t->id }}">
                <div class="cotizacion-datos">
                    <p class="cotizacion-titulo"><span class="cotizacion-codigo">{{ $t->codigo() }}</span> <strong>{{ $t->titulo }}</strong></p>
                    <p class="apagado">
                        {{ $t->cliente_nombre }}
                        @if($t->cliente_telefono) · <a class="enlace" href="tel:{{ $t->cliente_telefono }}">{{ $t->cliente_telefono }}</a>@endif
                        · {{ $plata($t->total) }}
                    </p>
                    @if($t->medidas)<p class="apagado">Medidas: {{ $t->medidas }}</p>@endif
                    @if($prod)
                        <p class="apagado">Producción: <a class="enlace" href="{{ route('negocio.inventario.produccion') }}">{{ $prod->nombre }}</a> · {{ $prod->estado === Produccion::POR_HACER ? 'por hacer' : 'terminada' }}</p>
                    @endif
                </div>
                <div class="cotizacion-cifras">
                    @if($t->trabajo_estado === 'entregado')
                        <strong class="trabajo-fecha">Entregado {{ $fecha($t->entregado_at) }}</strong>
                    @elseif($t->entrega_estimada)
                        <strong class="trabajo-fecha">Entrega {{ $fecha($t->entrega_estimada) }}</strong>
                        @if($atraso)
                            <span class="chip chip-peligro">Atrasado {{ $atraso }} {{ $atraso === 1 ? 'día' : 'días' }}</span>
                        @elseif($diasFalta === 0)
                            <span class="chip chip-peligro">Se entrega hoy</span>
                        @elseif($diasFalta === 1)
                            <span class="chip chip-acento">Se entrega mañana</span>
                        @elseif($diasFalta <= 7)
                            <span class="chip chip-acento">Faltan {{ $diasFalta }} días</span>
                        @endif
                    @else
                        <span class="apagado">Sin fecha de entrega</span>
                    @endif
                </div>
                <div class="cotizacion-acciones">
                    <span @class(['chip', $t->trabajoChip()])>{{ $t->trabajoTexto() }}</span>
                    @if($t->prioridad !== 'normal')<span @class(['chip', $t->prioridadChip()])>Prioridad {{ mb_strtolower(Cotizacion::PRIORIDADES[$t->prioridad]) }}</span>@endif
                    <a class="boton boton-claro boton-chico" href="{{ route('negocio.medida.imprimir', $t->id) }}" target="_blank" rel="noopener">Ver hoja</a>
                    @if($puedeLlevar)
                        @if(isset($siguiente[$t->trabajo_estado]))
                            <form method="POST" action="{{ route('negocio.medida.trabajos.mover', $t->id) }}">@csrf
                                <input type="hidden" name="accion" value="{{ $siguiente[$t->trabajo_estado][0] }}">
                                <button class="boton boton-oscuro boton-chico">{{ $siguiente[$t->trabajo_estado][1] }}</button>
                            </form>
                        @endif
                        @if($puedeProducir && in_array($t->trabajo_estado, ['por_empezar', 'en_produccion'], true) && ! ($prod && $prod->estado === Produccion::POR_HACER))
                            <details class="agenda-motivo">
                                <summary class="boton boton-claro boton-chico">Mandar a producción</summary>
                                <form method="POST" action="{{ route('negocio.medida.trabajos.produccion', $t->id) }}">@csrf
                                    <label class="campo-panel">Modelo <span class="ayuda">Con un modelo salen sus materiales</span>
                                        <select name="modelo_id">
                                            <option value="">Sin modelo: «{{ \Illuminate\Support\Str::limit($t->titulo, 40) }}»</option>
                                            @foreach($modelos as $m)<option value="{{ $m->id }}">{{ $m->nombre }}</option>@endforeach
                                        </select>
                                    </label>
                                    <label class="campo-panel">Cantidad<input name="cantidad" inputmode="decimal" value="1" required></label>
                                    <button class="boton boton-oscuro boton-chico">Anotar en producción</button>
                                </form>
                            </details>
                        @endif
                        @if($t->trabajo_estado !== 'entregado')
                            <details class="agenda-motivo">
                                <summary class="boton boton-claro boton-chico">Fecha y prioridad</summary>
                                <form method="POST" action="{{ route('negocio.medida.trabajos.planear', $t->id) }}">@csrf
                                    <label class="campo-panel">Entrega<input type="date" name="entrega_estimada" value="{{ $t->entrega_estimada?->format('Y-m-d') }}"></label>
                                    <label class="campo-panel">Prioridad
                                        <select name="prioridad">
                                            @foreach(Cotizacion::PRIORIDADES as $clave => $texto)<option value="{{ $clave }}" @selected($t->prioridad === $clave)>{{ $texto }}</option>@endforeach
                                        </select>
                                    </label>
                                    <button class="boton boton-oscuro boton-chico">Guardar</button>
                                </form>
                            </details>
                        @endif
                        @if($t->trabajo_estado !== 'por_empezar')
                            <form method="POST" action="{{ route('negocio.medida.trabajos.mover', $t->id) }}">@csrf
                                <input type="hidden" name="accion" value="volver">
                                <button class="enlace-boton">Volver un paso</button>
                            </form>
                        @endif
                    @endif
                </div>
            </li>
        @endforeach
    </ul>
    {{ $trabajos->links('negocio._paginas') }}
@endif
