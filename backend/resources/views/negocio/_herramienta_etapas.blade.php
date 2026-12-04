{{--
    Las etapas de la hoja de vida de una herramienta (pedazo «etapas» de
    HerramientasController@ver). Para no mostrar todo de golpe, cada una
    trae solo lo suyo y se elige con las pestañas de herramienta.blade.php:

      Ficha           qué es: serial, compra, garantía, sede, notas.
      Mantenimientos  cuándo le toca, cuánto se ha gastado y cada uno.
      Estado y uso    cómo está, quién la tiene y quién la ha tenido.
      Historial       todo junto, por mes, y las notas.

    $etapa es la que se ve al abrir (la de ?pestana= o la del formulario
    que volvió con errores).
--}}
@php
    use App\Models\Herramienta;
    use App\Models\HerramientaEvento;
    $pesos = fn (?int $v) => $v === null ? null : '$ '.number_format($v, 0, ',', '.');
    $fecha = fn ($f) => $f?->locale('es')->translatedFormat('j M Y');
    $a = $h->articulo;
    $rasgos = $a->listaCaracteristicas();
    $m = $h->mantenimiento();
    $garantia = $h->enGarantia();
    $form = old('_form');
    $anota = $puedeEditar && ! $h->deBaja();
@endphp

{{-- Los totales de las pestañas (están fuera de esta zona) se actualizan con cada refresco. --}}
<span hidden data-actualiza="herr-mantenimientos">{{ $listaMantenimientos->count() }}</span>
<span hidden data-actualiza="herr-uso">{{ $listaUso->count() }}</span>
<span hidden data-actualiza="herr-historial">{{ $h->eventos->count() }}</span>

{{-- ------------------------------------------------ Ficha --}}
<section role="tabpanel" id="etapa-ficha" aria-labelledby="pestana-ficha" class="bloque herr-etapa" @if($etapa !== 'ficha') hidden @endif>
    <div class="bloque-barra">
        <h2>Ficha</h2>
        @if($puedeEditar)<button type="button" class="boton boton-claro boton-chico" data-herr-abrir="herr-editar-datos">Editar datos</button>@endif
    </div>
    <dl class="detalle-datos herr-datos">
        <dt>Código</dt><dd><strong>{{ $h->codigo }}</strong></dd>
        <dt>Tipo</dt><dd>{{ $a->nombre }}{{ $a->categoria ? ' · '.$a->categoria : '' }}</dd>
        @foreach($rasgos as $r)<dt>{{ $r['nombre'] }}</dt><dd>{{ $r['valor'] }}</dd>@endforeach
        <dt>Serial</dt><dd>{{ $h->serial ?? '—' }}</dd>
        <dt>Comprada el</dt><dd>{{ $fecha($h->comprada_el) ?? '—' }}</dd>
        <dt>Costo</dt><dd>{{ $pesos($h->costo) ?? '—' }}</dd>
        <dt>Proveedor</dt><dd>{{ $a->proveedor ?? '—' }}</dd>
        <dt>Garantía</dt>
        <dd>
            @if($garantia === null) — @else
                Hasta el {{ $fecha($h->garantia_hasta) }} <span @class(['chip', 'chip-exito' => $garantia])>{{ $garantia ? 'Vigente' : 'Vencida' }}</span>
            @endif
        </dd>
        @if($sedes->count() > 1)<dt>Sede</dt><dd>{{ $h->sede?->nombre ?? 'Sin sede' }}</dd>@endif
        <dt>Notas</dt><dd>{!! $h->notas ? nl2br(e($h->notas)) : '<span class="apagado">Sin notas.</span>' !!}</dd>
    </dl>

    @if($puedeEditar)
        <details class="herr-accion" id="herr-editar-datos" @if($form === 'datos') open @endif>
            <summary>Editar sus datos</summary>
            <form method="POST" action="{{ route('negocio.inventario.herramienta.guardar', $h->id) }}" class="formulario">
                @csrf @method('PUT')
                <input type="hidden" name="_form" value="datos">
                <label class="campo-panel"><span>Serial <span class="ayuda">opcional</span></span>
                    <input name="serial" maxlength="80" value="{{ $form === 'datos' ? old('serial') : $h->serial }}" placeholder="N.º de serie de la placa">
                </label>
                <label class="campo-panel"><span>Comprada el <span class="ayuda">opcional</span></span>
                    <input name="comprada_el" type="date" max="{{ today()->toDateString() }}" value="{{ $form === 'datos' ? old('comprada_el') : $h->comprada_el?->toDateString() }}">
                </label>
                <label class="campo-panel"><span>Costo (pesos) <span class="ayuda">opcional</span></span>
                    <input name="costo" inputmode="numeric" autocomplete="off" value="{{ $form === 'datos' ? old('costo') : $h->costo }}" placeholder="289000">
                </label>
                <label class="campo-panel"><span>Garantía hasta <span class="ayuda">opcional</span></span>
                    <input name="garantia_hasta" type="date" value="{{ $form === 'datos' ? old('garantia_hasta') : $h->garantia_hasta?->toDateString() }}">
                </label>
                <label class="campo-panel"><span>Mantenimiento cada <span class="ayuda">días · opcional</span></span>
                    <input name="cada_dias" type="number" min="1" max="3650" value="{{ $form === 'datos' ? old('cada_dias') : $h->cada_dias }}" placeholder="90">
                </label>
                <label class="campo-panel"><span>Próximo mantenimiento <span class="ayuda">si lo dejas vacío sale de «cada cuántos días»</span></span>
                    <input name="proximo_mantenimiento" type="date" value="{{ $form === 'datos' ? old('proximo_mantenimiento') : $h->proximo_mantenimiento?->toDateString() }}">
                </label>
                @if($sedes->count() > 1)
                    <label class="campo-panel">Sede donde está
                        <select name="sede_id">
                            <option value="">Sin sede</option>
                            @foreach($sedes as $s)<option value="{{ $s->id }}" @selected((string) ($form === 'datos' ? old('sede_id') : $h->sede_id) === (string) $s->id)>{{ $s->nombre }}</option>@endforeach
                        </select>
                    </label>
                @endif
                <label class="campo-panel ancho"><span>Notas <span class="ayuda">opcional</span></span>
                    <textarea name="notas" rows="2" maxlength="3000" placeholder="Dónde se guarda, accesorios que trae, cuidados…">{{ $form === 'datos' ? old('notas') : $h->notas }}</textarea>
                </label>
                <div class="ancho botonera"><button class="boton boton-oscuro boton-chico">Guardar datos</button></div>
            </form>
        </details>
    @endif
</section>

{{-- ------------------------------------------------ Mantenimientos --}}
<section role="tabpanel" id="etapa-mantenimientos" aria-labelledby="pestana-mantenimientos" class="bloque herr-etapa" @if($etapa !== 'mantenimientos') hidden @endif>
    <div class="bloque-barra">
        <h2>Mantenimientos</h2>
        @if($anota)<button type="button" class="boton boton-oscuro boton-chico" data-herr-abrir="herr-anotar-mantenimiento">+ Anotar mantenimiento</button>@endif
    </div>

    <div class="herr-cifras">
        <div @class(['herr-cifra', 'herr-cifra-alerta' => in_array($m, ['vencido', 'pronto'], true)])>
            <small>Próximo</small>
            <strong>{{ $h->proximo_mantenimiento && ! $h->deBaja() ? $fecha($h->proximo_mantenimiento) : '—' }}</strong>
            <span>{{ match (true) {
                $h->deBaja() => 'Está de baja',
                in_array($m, ['vencido', 'pronto'], true) => $h->mantenimientoTexto(),
                (bool) $h->proximo_mantenimiento => 'Al día',
                default => 'Sin programar',
            } }}</span>
        </div>
        <div class="herr-cifra">
            <small>Frecuencia</small>
            <strong>{{ $h->cada_dias ? 'Cada '.$h->cada_dias.' días' : '—' }}</strong>
            <span>{{ $h->cada_dias ? 'Se calcula desde el último' : 'Ponla en «Editar datos» de la ficha' }}</span>
        </div>
        <div class="herr-cifra">
            <small>Gastado</small>
            <strong>{{ $pesos($gastoMantenimiento) }}</strong>
            <span>{{ $mantenimientos === 1 ? '1 mantenimiento' : $mantenimientos.' mantenimientos' }}{{ $ultimoMantenimiento ? ' · el último el '.$fecha($ultimoMantenimiento->fecha) : '' }}</span>
        </div>
    </div>

    @if($anota)
        <details class="herr-accion" id="herr-anotar-mantenimiento" @if($form === 'mantenimiento') open @endif>
            <summary>Anotar un mantenimiento</summary>
            <form method="POST" action="{{ route('negocio.inventario.herramienta.mantenimiento', $h->id) }}" class="formulario">
                @csrf
                <input type="hidden" name="_form" value="mantenimiento">
                <fieldset class="ancho">
                    <legend>¿Qué clase?</legend>
                    <div class="herr-clases">
                        @foreach(HerramientaEvento::CLASES as $c => $texto)
                            <label class="articulo-tipo-opcion">
                                <input type="radio" name="clase" value="{{ $c }}" @checked(($form === 'mantenimiento' ? old('clase') : 'preventivo') === $c) required>
                                <span><strong>{{ $texto }}</strong><small>{{ HerramientaEvento::CLASES_AYUDA[$c] }}</small></span>
                            </label>
                        @endforeach
                    </div>
                </fieldset>
                <label class="campo-panel">Fecha
                    <input name="fecha" type="date" required max="{{ today()->toDateString() }}" value="{{ $form === 'mantenimiento' ? old('fecha') : today()->toDateString() }}">
                </label>
                <label class="campo-panel"><span>Costo (pesos) <span class="ayuda">opcional</span></span>
                    <input name="costo" inputmode="numeric" autocomplete="off" value="{{ $form === 'mantenimiento' ? old('costo') : '' }}" placeholder="35000">
                </label>
                <label class="campo-panel ancho">¿Qué se le hizo?
                    <textarea name="descripcion" rows="2" required maxlength="2000" placeholder="Cambio de carbones y limpieza del motor…">{{ $form === 'mantenimiento' ? old('descripcion') : '' }}</textarea>
                </label>
                <label class="campo-panel ancho"><span>¿Quién lo hizo? <span class="ayuda">opcional · alguien del equipo, un técnico o un taller</span></span>
                    <input name="hecho_por" maxlength="120" list="herr-equipo" value="{{ $form === 'mantenimiento' ? old('hecho_por') : '' }}" placeholder="Taller Eléctrico La 15">
                </label>
                @if(in_array($h->estado, ['mantenimiento', 'danada'], true))
                    <label class="casilla ancho"><input type="checkbox" name="queda_lista" value="1" @checked($form !== 'mantenimiento' || old('queda_lista'))> Quedó lista: vuelve a «Disponible»</label>
                @endif
                <div class="ancho botonera"><button class="boton boton-oscuro boton-chico">Anotar mantenimiento</button></div>
            </form>
        </details>
    @endif

    @include('negocio._herramienta_linea', ['eventos' => $listaMantenimientos, 'vacio' => 'Todavía no tiene mantenimientos anotados.'])
</section>

{{-- ------------------------------------------------ Estado y uso --}}
<section role="tabpanel" id="etapa-uso" aria-labelledby="pestana-uso" class="bloque herr-etapa" @if($etapa !== 'uso') hidden @endif>
    <div class="bloque-barra"><h2>Estado y uso</h2></div>

    <div class="herr-cifras">
        <div class="herr-cifra">
            <small>Estado</small>
            <strong><span class="chip {{ $h->estadoChip() }}">{{ $h->estadoTexto() }}</span></strong>
            <span>{{ Herramienta::ESTADOS_AYUDA[$h->estado] ?? '' }}</span>
        </div>
        <div class="herr-cifra">
            <small>La tiene</small>
            <strong>{{ $h->responsable?->name ?? 'Nadie' }}</strong>
            <span>{{ $h->responsable ? 'La tiene a cargo' : 'Está guardada' }}{{ $h->sede && $sedes->count() > 1 ? ' · '.$h->sede->nombre : '' }}</span>
        </div>
    </div>

    @if($anota)
        <div class="herr-acciones-fila">
            <details class="herr-accion" @if($form === 'estado') open @endif>
                <summary>Cambiar el estado</summary>
                <form method="POST" action="{{ route('negocio.inventario.herramienta.estado', $h->id) }}" class="formulario"
                      data-confirmar-baja="¿Dar de baja {{ $h->codigo }}? Sale de la existencia y no se puede deshacer.">
                    @csrf
                    <input type="hidden" name="_form" value="estado">
                    <fieldset class="ancho">
                        <legend>Pasa a</legend>
                        <div class="herr-estados">
                            @foreach(Herramienta::ESTADOS as $e => $texto)
                                @continue($e === $h->estado)
                                <label class="articulo-tipo-opcion">
                                    <input type="radio" name="estado" value="{{ $e }}" @checked($form === 'estado' && old('estado') === $e) required>
                                    <span><strong>{{ $texto }}</strong><small>{{ Herramienta::ESTADOS_AYUDA[$e] }}</small></span>
                                </label>
                            @endforeach
                        </div>
                    </fieldset>
                    <label class="campo-panel ancho"><span>¿Qué pasó? <span class="ayuda">obligatorio si se dañó o sale de baja</span></span>
                        <input name="nota" maxlength="500" value="{{ $form === 'estado' ? old('nota') : '' }}" placeholder="Se le partió el cable, se llevó al taller, se perdió en la obra…">
                    </label>
                    <div class="ancho botonera"><button class="boton boton-oscuro boton-chico">Cambiar estado</button></div>
                </form>
            </details>

            <details class="herr-accion" @if($form === 'responsable') open @endif>
                <summary>Cambiar quién la tiene</summary>
                <form method="POST" action="{{ route('negocio.inventario.herramienta.asignar', $h->id) }}" class="formulario">
                    @csrf
                    <input type="hidden" name="_form" value="responsable">
                    <label class="campo-panel">Ahora la tiene
                        <select name="user_id">
                            <option value="">Nadie (guardada)</option>
                            @foreach($responsables as $r)<option value="{{ $r->id }}" @selected((int) ($form === 'responsable' ? old('user_id') : $h->user_id) === $r->id)>{{ $r->name }}</option>@endforeach
                        </select>
                    </label>
                    <label class="campo-panel"><span>Nota <span class="ayuda">opcional</span></span>
                        <input name="nota" maxlength="500" value="{{ $form === 'responsable' ? old('nota') : '' }}" placeholder="Para la obra de la Calle 12…">
                    </label>
                    <div class="ancho botonera"><button class="boton boton-oscuro boton-chico">Guardar</button></div>
                </form>
            </details>
        </div>
    @endif

    <h3 class="herr-subtitulo">Quién la ha tenido y cómo ha estado</h3>
    @include('negocio._herramienta_linea', ['eventos' => $listaUso, 'vacio' => 'Todavía no ha cambiado de estado ni de manos.'])
</section>

{{-- ------------------------------------------------ Historial --}}
<section role="tabpanel" id="etapa-historial" aria-labelledby="pestana-historial" class="bloque herr-etapa" @if($etapa !== 'historial') hidden @endif>
    <div class="bloque-barra">
        <h2>Historial</h2>
        @if($anota)<button type="button" class="boton boton-claro boton-chico" data-herr-abrir="herr-anotar-nota">+ Anotar una nota</button>@endif
    </div>
    <p class="bloque-texto">Todo lo que le ha pasado, desde que llegó{{ $h->deBaja() ? ' hasta que salió del negocio' : '' }}.</p>

    @if($anota)
        <details class="herr-accion" id="herr-anotar-nota" @if($form === 'nota') open @endif>
            <summary>Anotar una nota</summary>
            <form method="POST" action="{{ route('negocio.inventario.herramienta.nota', $h->id) }}" class="formulario">
                @csrf
                <input type="hidden" name="_form" value="nota">
                <label class="campo-panel ancho">Nota
                    <textarea name="texto" rows="2" required maxlength="2000" placeholder="Hace un ruido raro al arrancar…">{{ $form === 'nota' ? old('texto') : '' }}</textarea>
                </label>
                <div class="ancho botonera"><button class="boton boton-oscuro boton-chico">Anotar</button></div>
            </form>
        </details>
    @endif

    @include('negocio._herramienta_linea', ['eventos' => $h->eventos, 'vacio' => 'Todavía no tiene nada anotado.'])
</section>

@if($anota)<datalist id="herr-equipo">@foreach($responsables as $r)<option value="{{ $r->name }}">@endforeach</datalist>@endif
