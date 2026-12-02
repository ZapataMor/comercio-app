@extends('layouts.negocio')
@section('titulo', $h->codigo.' · Hoja de vida')
@section('contenido')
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
@endphp
<header class="panel-encabezado panel-encabezado-fila">
    <div>
        <span class="panel-ceja"><a class="enlace" href="{{ route('negocio.inventario', ['tipo' => 'herramienta']) }}">Herramientas</a> › {{ $a->nombre }}</span>
        <h1>{{ $h->codigo }} <span class="herr-titulo-nombre">{{ $a->nombre }}</span></h1>
        <p>Hoja de vida: todo lo que le ha pasado a esta herramienta, desde que llegó{{ $h->deBaja() ? ' hasta que salió del negocio' : '' }}.</p>
    </div>
    <div class="botonera herr-botones">
        <button type="button" class="boton boton-claro boton-chico" onclick="window.print()">Imprimir</button>
    </div>
</header>

@include('negocio._materiales_pestanas', ['seccion' => 'herramienta'])

@if($hermanas->count() > 1)
    <nav class="herr-hermanas" aria-label="Otras herramientas de {{ $a->nombre }}">
        @foreach($hermanas as $o)
            <a href="{{ route('negocio.inventario.herramienta', $o->id) }}" @class(['chip', 'chip-enlace', 'chip-acento' => $o->id === $h->id, 'herr-hermana-baja' => $o->estado === 'baja']) @if($o->id === $h->id) aria-current="page" @endif>{{ $o->codigo }}</a>
        @endforeach
    </nav>
@endif

<div class="indicadores herr-indicadores">
    <div class="indicador"><p>Estado</p><strong class="herr-indicador-texto">{{ $h->estadoTexto() }}</strong>
        @if($h->deBaja())<span class="indicador-nota">Desde el {{ $fecha($h->baja_at) }}</span>@endif
    </div>
    <div class="indicador"><p>La tiene</p><strong class="herr-indicador-texto">{{ $h->responsable?->name ?? 'Nadie' }}</strong>
        @if($h->sede && $sedes->count() > 1)<span class="indicador-nota">{{ $h->sede->nombre }}</span>@endif
    </div>
    <div @class(['indicador', 'indicador-alerta' => in_array($m, ['vencido', 'pronto'], true)])><p>Próximo mantenimiento</p>
        <strong class="herr-indicador-texto">{{ $h->proximo_mantenimiento && ! $h->deBaja() ? $fecha($h->proximo_mantenimiento) : '—' }}</strong>
        <span class="indicador-nota">{{ match (true) {
            $h->deBaja() => 'Está de baja',
            in_array($m, ['vencido', 'pronto'], true) => $h->mantenimientoTexto(),
            (bool) $h->cada_dias => 'Cada '.$h->cada_dias.' días',
            default => 'Ponle «cada cuántos días» en sus datos',
        } }}</span>
    </div>
    <div class="indicador"><p>Gastado en mantenimiento</p><strong class="indicador-dinero">{{ $pesos($gastoMantenimiento) }}</strong>
        <span class="indicador-nota">{{ $mantenimientos === 1 ? '1 mantenimiento' : $mantenimientos.' mantenimientos' }}{{ $ultimoMantenimiento ? ' · el último el '.$fecha($ultimoMantenimiento->fecha) : '' }}</span>
    </div>
</div>

<div class="herr-cuerpo">
    <section class="bloque herr-ficha">
        <h2>Ficha</h2>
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
            <dt>Mantenimiento</dt><dd>{{ $h->cada_dias ? 'Cada '.$h->cada_dias.' días' : 'Sin frecuencia' }}</dd>
            @if($sedes->count() > 1)<dt>Sede</dt><dd>{{ $h->sede?->nombre ?? 'Sin sede' }}</dd>@endif
            <dt>Notas</dt><dd>{!! $h->notas ? nl2br(e($h->notas)) : '<span class="apagado">Sin notas.</span>' !!}</dd>
        </dl>

        @if($puedeEditar)
            <details class="herr-accion" @if($form === 'datos') open @endif>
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

    @if($puedeEditar && ! $h->deBaja())
        <section class="bloque herr-acciones">
            <h2>Anotar</h2>

            <details class="herr-accion" @if(in_array($form, [null, 'mantenimiento'], true)) open @endif>
                <summary>Un mantenimiento</summary>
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

            <details class="herr-accion" @if($form === 'estado') open @endif>
                <summary>Un cambio de estado <span class="chip {{ $h->estadoChip() }}">{{ $h->estadoTexto() }}</span></summary>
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
                <summary>Quién la tiene <span class="chip">{{ $h->responsable?->name ?? 'Nadie' }}</span></summary>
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

            <details class="herr-accion" @if($form === 'nota') open @endif>
                <summary>Una nota</summary>
                <form method="POST" action="{{ route('negocio.inventario.herramienta.nota', $h->id) }}" class="formulario">
                    @csrf
                    <input type="hidden" name="_form" value="nota">
                    <label class="campo-panel ancho">Nota
                        <textarea name="texto" rows="2" required maxlength="2000" placeholder="Hace un ruido raro al arrancar…">{{ $form === 'nota' ? old('texto') : '' }}</textarea>
                    </label>
                    <div class="ancho botonera"><button class="boton boton-oscuro boton-chico">Anotar</button></div>
                </form>
            </details>
            <datalist id="herr-equipo">@foreach($responsables as $r)<option value="{{ $r->name }}">@endforeach</datalist>
        </section>
    @endif
</div>

<section class="bloque herr-vida">
    <h2>Hoja de vida <span class="bloque-cuenta">{{ $h->eventos->count() }}</span></h2>
    @if($h->eventos->isEmpty())
        <p class="apagado">Todavía no tiene nada anotado.</p>
    @else
        <ol class="herr-linea">
            @foreach($h->eventos as $e)
                <li class="herr-evento herr-evento-{{ $e->tipo }}">
                    <span class="herr-evento-signo" aria-hidden="true">{{ $e->signo() }}</span>
                    <div class="herr-evento-cuerpo">
                        <p class="herr-evento-titulo">
                            <strong>{{ $e->titulo() }}</strong>
                            @if($e->costo !== null && $e->tipo === 'mantenimiento')<span class="chip">{{ $pesos($e->costo) }}</span>@endif
                            @if($e->tipo === 'mantenimiento' && $e->estado_despues)<span class="chip chip-exito">Quedó disponible</span>@endif
                        </p>
                        @if($e->descripcion)<p class="herr-evento-texto">{{ $e->descripcion }}</p>@endif
                        <p class="herr-evento-pie">
                            {{ $fecha($e->fecha) }}
                            {{ $e->hecho_por ? ' · Lo hizo '.$e->hecho_por : '' }}
                            {{ $e->usuario ? ' · Anotó '.$e->usuario->name : '' }}
                        </p>
                    </div>
                    @if($puedeEditar && in_array($e->tipo, ['mantenimiento', 'nota'], true))
                        <form method="POST" action="{{ route('negocio.inventario.herramienta.evento.borrar', [$h->id, $e->id]) }}" class="herr-evento-borrar" data-confirmar="¿Borrar este {{ $e->tipo === 'nota' ? 'apunte' : 'mantenimiento' }} de la hoja de vida?">
                            @csrf @method('DELETE')
                            <button class="enlace-boton" aria-label="Borrar">Borrar</button>
                        </form>
                    @endif
                </li>
            @endforeach
        </ol>
    @endif
</section>
@endsection

@push('pie')
<script src="{{ asset('panel-catalogo.js') }}?v={{ filemtime(public_path('panel-catalogo.js')) }}"></script>
<script>
    // Dar de baja no se deshace: se confirma antes de enviar.
    document.querySelectorAll('[data-confirmar-baja]').forEach((f) => f.addEventListener('submit', (e) => {
        const baja = f.querySelector('input[name="estado"][value="baja"]');
        if (baja && baja.checked && !confirm(f.dataset.confirmarBaja)) e.preventDefault();
    }));
</script>
@endpush
