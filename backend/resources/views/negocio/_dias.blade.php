{{--
    Pestaña Días trabajados de Trabajadores (módulo «personal»): a la izquierda
    la lista del mes (cada trabajador con «22 de 24 días»; solo las faltas
    llevan color) y a la derecha el calendario de quien se eligió, un cuadro
    por día. Al tocar un día se ven sus horas y, con permiso, se corrige la
    llegada o se registra una novedad. Viene de App\Gestion\DiasTrabajados.
    $diasMes, $diasDe, $quienDias, $mesDias, $sedes, $sedeFiltro, $variasSedes, $puedeCorregir
--}}
@php
    use App\Gestion\DiasTrabajados;
    $esMesActual = $mesDias->isSameMonth(now());
    $enlace = fn (array $extra = []) => route('negocio.equipo', array_filter([
        'pestana' => 'dias',
        'mes' => $mesDias->isSameMonth(now()) ? null : $mesDias->format('Y-m'),
        'quien' => $quienDias,
        'sede' => $sedeFiltro?->id,
        ...$extra,
    ], fn ($v) => $v !== null));
    $nombreMes = ucfirst($mesDias->copy()->locale('es')->translatedFormat('F Y'));
    // Mes anterior y siguiente (hacia adelante, hasta 12 meses: festivos y novedades programadas).
    $urlMes = fn ($m) => $enlace(['mes' => $m->isSameMonth(now()) ? null : $m->format('Y-m')]);
    $mesAnterior = $mesDias->copy()->subMonth();
    $mesSiguiente = $mesDias->copy()->addMonth();
    $haySiguiente = $mesSiguiente->lte(DiasTrabajados::mesMaximo());
    $esFuturo = $mesDias->gt(now()->startOfMonth());
    $sel = $diasMes->firstWhere('id', $quienDias);
    $textoResumen = function (array $r): string {
        $partes = [$r['debia'] ? "{$r['trabajo']} de {$r['debia']} días" : ($r['trabajo'] ? "{$r['trabajo']} días" : 'Sin días todavía')];
        if ($r['tarde']) $partes[] = $r['tarde'].' tarde';
        if ($r['faltas']) $partes[] = $r['faltas'].' '.($r['faltas'] === 1 ? 'falta' : 'faltas');
        if ($r['novedades']) $partes[] = $r['novedades'].' con novedad';
        if ($r['extra']) $partes[] = $r['extra'].' '.($r['extra'] === 1 ? 'día extra' : 'días extra');
        if ($r['horas']) $partes[] = rtrim(rtrim(number_format($r['horas'], 1, ',', '.'), '0'), ',').' h';

        return implode(' · ', $partes);
    };
@endphp

{{-- El mes se cambia con las flechas del calendario (un solo selector). --}}
<div class="llegadas-barra dias-barra">
    <div class="llegadas-acciones">
        @if($variasSedes)
            <form method="GET" class="catalogo-filtros" data-parcial-form>
                <input type="hidden" name="pestana" value="dias">
                @unless($esMesActual)<input type="hidden" name="mes" value="{{ $mesDias->format('Y-m') }}">@endunless
                <select name="sede" aria-label="Filtrar por sede" onchange="this.form.requestSubmit()">
                    <option value="">Todas las sedes</option>
                    @foreach($sedes as $s)<option value="{{ $s->id }}" @selected($sedeFiltro?->id === $s->id)>{{ $s->nombre }}</option>@endforeach
                </select>
                <noscript><button class="boton boton-claro boton-chico">Filtrar</button></noscript>
            </form>
        @endif
        <a class="boton boton-claro boton-chico" href="{{ route('negocio.equipo.dias.exportar', array_filter(['mes' => $mesDias->format('Y-m'), 'sede' => $sedeFiltro?->id])) }}"
           title="Excel con el resumen, el detalle día por día y las novedades">⬇ Descargar el mes</a>
        @if($puedeCorregir)
            <button type="button" class="boton boton-claro boton-chico" data-abrir="novedad-nueva"
                    data-novedad="{{ json_encode(['user_id' => $quienDias, 'desde' => today()->toDateString()]) }}">+ Registrar novedad</button>
        @endif
    </div>
</div>

@if($diasMes->isEmpty())
    <p class="apagado catalogo-vacio">{{ $sedeFiltro ? 'Nadie trabaja en esta sede todavía.' : 'Todavía no hay trabajadores.' }}</p>
@else
    <div class="dias-layout">
        <ul class="llegadas-lista dias-lista" aria-label="Trabajadores del mes">
            @foreach($diasMes as $f)
                @php $r = $f['resumen']; @endphp
                <li>
                    <a @class(['llegada-fila', 'activa' => $f['id'] === $quienDias]) href="{{ $enlace(['quien' => $f['id']]) }}" data-parcial-nav @if($f['id'] === $quienDias) aria-current="true" @endif>
                        <span class="panel-inicial" aria-hidden="true">{{ $f['inicial'] }}</span>
                        <span class="llegada-quien">
                            <span class="llegada-nombre">{{ $f['nombre'] }}</span>
                            <span class="apagado">{{ $r['debia'] ? "{$r['trabajo']} de {$r['debia']} días" : ($r['trabajo'] ? "{$r['trabajo']} días" : 'Sin días todavía') }}</span>
                        </span>
                        @if($r['faltas'])<span class="chip chip-aviso">{{ $r['faltas'] }} {{ $r['faltas'] === 1 ? 'falta' : 'faltas' }}</span>@endif
                    </a>
                </li>
            @endforeach
        </ul>

        @if($diasDe && $sel)
            <section class="dias-detalle" aria-labelledby="dias-de-titulo">
                <div class="dias-detalle-cabeza">
                    <h2 id="dias-de-titulo">{{ $sel['nombre'] }}</h2>
                    {{-- Las mismas flechas de arriba, junto al calendario. --}}
                    <nav class="dias-mes-nav" aria-label="Cambiar de mes">
                        <a class="boton boton-claro boton-chico" href="{{ $urlMes($mesAnterior) }}" data-parcial-nav data-precargar aria-label="Mes anterior: {{ $mesAnterior->copy()->locale('es')->translatedFormat('F') }}">‹</a>
                        <span>{{ $nombreMes }}</span>
                        @if($haySiguiente)
                            <a class="boton boton-claro boton-chico" href="{{ $urlMes($mesSiguiente) }}" data-parcial-nav data-precargar aria-label="Mes siguiente: {{ $mesSiguiente->copy()->locale('es')->translatedFormat('F') }}">›</a>
                        @else
                            <span class="boton boton-claro boton-chico dias-mes-tope" aria-hidden="true">›</span>
                        @endif
                        @unless($esMesActual)
                            <a class="enlace" href="{{ $enlace(['mes' => null]) }}" data-parcial-nav data-precargar>Volver a este mes</a>
                        @endunless
                    </nav>
                </div>
                <p class="apagado">{{ $esFuturo ? 'Mes que viene: aquí ves sus días de trabajo, los festivos y las novedades ya programadas.' : $textoResumen($diasDe['resumen']) }}</p>

                <div class="calendario-mes" role="grid" aria-label="Días de {{ $nombreMes }}">
                    @foreach(\App\Gestion\Horario::INICIALES as $letra)<span class="dias-semana-letra" aria-hidden="true">{{ $letra }}</span>@endforeach
                    @for($i = 1; $i < $diasDe['dias'][0]['fecha']->isoWeekday(); $i++)<span aria-hidden="true"></span>@endfor
                    @foreach($diasDe['dias'] as $d)
                        @php $etiqueta = DiasTrabajados::ESTADOS[$d['estado']] ?: 'Todavía no llega'; @endphp
                        <button type="button" @class(['dia-celda', 'dia-'.$d['estado'], 'dia-extra' => $d['extra'], 'dia-hoy' => $d['fecha']->isToday()])
                                data-abrir="dia-{{ $d['fecha']->toDateString() }}" aria-haspopup="dialog"
                                aria-label="{{ $d['fecha']->day }}: {{ $etiqueta }}{{ $d['festivo'] ? ' ('.$d['festivo'].')' : '' }}"
                                title="{{ $etiqueta }}{{ $d['festivo'] ? ' · '.$d['festivo'] : '' }}{{ $d['llegada'] ? ' · '.$d['llegada'] : '' }}">{{ $d['fecha']->day }}</button>
                    @endforeach
                </div>

                <ul class="dias-leyenda" aria-label="Qué significa cada color">
                    <li><span class="dia-muestra dia-trabajo"></span> Trabajó</li>
                    <li><span class="dia-muestra dia-tarde"></span> Tarde</li>
                    <li><span class="dia-muestra dia-falta"></span> Falta</li>
                    <li><span class="dia-muestra dia-permiso"></span> Novedad</li>
                    <li><span class="dia-muestra dia-festivo"></span> Festivo</li>
                    <li><span class="dia-muestra dia-descanso"></span> Descanso</li>
                </ul>

                @if($diasDe['novedades']->isNotEmpty())
                    <h3 class="llegadas-titulo">Novedades del mes</h3>
                    <ul class="dias-novedades">
                        @foreach($diasDe['novedades'] as $n)
                            <li>
                                <span><strong>{{ $n->resumen() }}</strong>@if($n->nota) <span class="apagado">· {{ $n->nota }}</span>@endif</span>
                                @if($puedeCorregir)
                                    <form method="POST" action="{{ route('negocio.equipo.novedades.quitar', $n->id) }}" data-confirmar="¿Quitar {{ mb_strtolower($n->resumen()) }}? Esos días vuelven a contar como faltas si no vino.">@csrf @method('DELETE')
                                        <button class="enlace-boton">Quitar</button>
                                    </form>
                                @endif
                            </li>
                        @endforeach
                    </ul>
                @endif
            </section>
        @endif
    </div>

    {{-- Un cuadro por día: lo que pasó y qué se puede hacer. --}}
    @foreach($diasDe['dias'] ?? [] as $d)
        @php
            $fechaTexto = ucfirst($d['fecha']->copy()->locale('es')->translatedFormat('l j \d\e F'));
            $etiqueta = DiasTrabajados::ESTADOS[$d['estado']] ?: 'Todavía no llega';
            $l = $d['llegada_modelo'];
            $correccion = $l?->cambios->firstWhere('tipo', '!=', 'salida_olvidada');
        @endphp
        <dialog class="modal modal-mediano" id="dia-{{ $d['fecha']->toDateString() }}" aria-labelledby="dia-{{ $d['fecha']->toDateString() }}-titulo">
            <div class="modal-cabeza">
                <div class="pedido-modal-titulo">
                    <h2 id="dia-{{ $d['fecha']->toDateString() }}-titulo">{{ $fechaTexto }}</h2>
                    <span class="chip dia-chip dia-{{ $d['estado'] }}">{{ $etiqueta }}</span>
                </div>
                <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
            </div>
            <div class="modal-detalle pedido-detalle">
                <p class="apagado">{{ $sel['nombre'] ?? '' }}</p>
                <dl class="detalle-datos">
                    @if($d['festivo'])<dt>Festivo</dt><dd>{{ $d['festivo'] }}</dd>@endif
                    @if($d['novedad'])
                        <dt>Novedad</dt>
                        <dd>{{ $d['novedad']->resumen() }}@if($d['novedad']->nota) · {{ $d['novedad']->nota }}@endif<br><span class="apagado">La registró {{ $d['novedad']->creador?->name ?? 'alguien' }}</span></dd>
                    @endif
                    @if($d['esperada'])<dt>Debía entrar</dt><dd>{{ $d['esperada'] }}</dd>@endif
                    @if($d['llegada'])
                        <dt>Llegó</dt><dd>{{ $d['llegada'] }}@if($d['minutos_tarde'] > 0) <span class="chip">{{ \App\Gestion\Llegadas::textoTarde($d['minutos_tarde']) }}</span>@endif</dd>
                        <dt>Salió</dt><dd>{{ $d['salida'] ?? 'No marcó la salida' }}{{ $d['salida_la_puso'] ? ' · la dijo después' : '' }}</dd>
                        @if($d['horas'] !== null)<dt>Trabajó</dt><dd>{{ rtrim(rtrim(number_format($d['horas'], 1, ',', '.'), '0'), ',') }} horas @if($d['horas_desde'])<br><span class="apagado">Contadas desde las {{ $d['horas_desde'] }}, su hora de entrada</span>@endif</dd>@endif
                        @if($d['extra'])<dt>Ojo</dt><dd>Ese día no le tocaba: cuenta como día extra.</dd>@endif
                    @endif
                    @if($correccion)<dt>Corrección</dt><dd>{{ $correccion->autor?->name ?? 'Alguien' }}: {{ $correccion->motivo }}</dd>@endif
                </dl>
                @if($d['estado'] === 'falta')<p>Le tocaba trabajar y no marcó. Si vino y se le olvidó, agrega su llegada; si faltó con permiso, registra la novedad.</p>@endif

                @if($puedeCorregir && $d['fecha']->lte(today()))
                    <div class="detalle-acciones">
                        <button type="button" class="boton boton-oscuro boton-chico" data-abrir="corregir-llegada"
                                data-corregir="{{ json_encode(['user_id' => $quienDias, 'nombre' => $sel['nombre'] ?? null, 'fecha' => $d['fecha']->toDateString(), 'entrada' => $l?->entrada_at->format('H:i') ?? $d['esperada_valor'], 'salida' => $l?->salida_at?->format('H:i'), 'nuevo' => ! $l]) }}">{{ $l ? 'Corregir llegada' : 'Agregar llegada' }}</button>
                        @unless($d['novedad'])
                            <button type="button" class="boton boton-claro boton-chico" data-abrir="novedad-nueva"
                                    data-novedad="{{ json_encode(['user_id' => $quienDias, 'desde' => $d['fecha']->toDateString(), 'hasta' => $d['fecha']->toDateString()]) }}">Registrar novedad</button>
                        @endunless
                    </div>
                @elseif($puedeCorregir && ! $d['novedad'])
                    <div class="detalle-acciones">
                        <button type="button" class="boton boton-claro boton-chico" data-abrir="novedad-nueva"
                                data-novedad="{{ json_encode(['user_id' => $quienDias, 'desde' => $d['fecha']->toDateString(), 'hasta' => $d['fecha']->toDateString()]) }}">Registrar novedad</button>
                    </div>
                @endif
            </div>
        </dialog>
    @endforeach
@endif
