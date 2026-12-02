@extends('layouts.negocio')
@section('titulo', 'Materiales y producción')
@section('contenido')
@php
    use App\Gestion\Herramientas;
    use App\Models\InventarioArticulo;
    use App\Models\InventarioMovimiento;
    $pesos = fn (?int $v) => $v === null ? null : '$ '.number_format($v, 0, ',', '.');
    $filtrado = $buscar !== '' || $categoria !== '' || $estado || $sedeFiltro;
    $esHerramienta = $tipo === 'herramienta';
    $nuevoTexto = $esHerramienta ? 'una herramienta' : 'un material';
    $plural = mb_strtolower(InventarioArticulo::TIPOS_PLURAL[$tipo]);
@endphp
<header class="panel-encabezado panel-encabezado-fila">
    <div>
        <span class="panel-ceja">Operación</span>
        <h1>Materiales y producción</h1>
        @if($esHerramienta)
            <p>Lo que se usa y no se gasta: pulidoras, taladros, soldadores, moldes… Cada una tiene su código y su hoja de vida: estado, quién la tiene y sus mantenimientos. Toca una tarjeta para ver las de ese tipo{{ $puedeEditar ? ' o añadir las que llegan' : '' }}.</p>
        @else
            <p>Con lo que se fabrica y lo que se gasta al trabajar: tubos, láminas, pintura, soldadura, harina… Toca una tarjeta para ver toda su información{{ $puedeEditar ? ', registrar entradas y salidas o editarla' : '' }}.</p>
        @endif
    </div>
    @if($puedeEditar)
        <button type="button" class="boton boton-acento" data-abrir="articulo-nuevo">+ Añadir {{ $nuevoTexto }}</button>
    @endif
</header>

@include('negocio._materiales_pestanas', ['seccion' => $tipo])

<div class="indicadores inventario-indicadores">
@if($esHerramienta)
    <div class="indicador"><p>Herramientas</p><strong>{{ number_format($herramientasActivas, 0, ',', '.') }}</strong>
        <span class="indicador-nota">De {{ $total }} {{ $total === 1 ? 'tipo' : 'tipos' }}</span>
    </div>
    <div @class(['indicador', 'indicador-alerta' => $herramientasFuera > 0])>
        <p>En mantenimiento o dañadas</p><strong>{{ $herramientasFuera }}</strong>
        @if($herramientasFuera)<a class="indicador-enlace" href="{{ route('negocio.inventario', ['tipo' => 'herramienta', 'estado' => 'fuera']) }}">Ver cuáles</a>@endif
    </div>
    <div @class(['indicador', 'indicador-alerta' => $herramientasMantenimiento > 0])>
        <p>Mantenimiento vencido o cerca</p><strong>{{ $herramientasMantenimiento }}</strong>
        @if($herramientasMantenimiento)<a class="indicador-enlace" href="{{ route('negocio.inventario', ['tipo' => 'herramienta', 'estado' => 'vencidos']) }}">Ver cuáles</a>@endif
    </div>
@else
    <div class="indicador"><p>{{ InventarioArticulo::TIPOS_PLURAL[$tipo] }}</p><strong>{{ number_format($total, 0, ',', '.') }}</strong></div>
    <div @class(['indicador', 'indicador-alerta' => $bajos > 0])>
        <p>Por acabarse o agotados</p><strong>{{ $bajos }}</strong>
        @if($bajos)<a class="indicador-enlace" href="{{ route('negocio.inventario', ['estado' => 'bajos']) }}">Ver cuáles</a>@endif
    </div>
@endif
    <div class="indicador"><p>Valor de lo que hay</p><strong class="indicador-dinero">{{ $conCosto ? $pesos($valorTotal) : '—' }}</strong>
        @if(! $conCosto && $total)<span class="indicador-nota">Ponle costo a los artículos para verlo.</span>@endif
    </div>
</div>

<section class="bloque">
    <div class="catalogo-barra inventario-barra">
        <form method="GET" class="catalogo-filtros" role="search">
            @if($esHerramienta)<input type="hidden" name="tipo" value="herramienta">@endif
            <input type="search" name="buscar" value="{{ $buscar }}" placeholder="Buscar por nombre, característica…" aria-label="Buscar en {{ $plural }}">
            @if($categorias->isNotEmpty())
                <select name="categoria" aria-label="Filtrar por categoría" onchange="this.form.submit()">
                    <option value="">Todas las categorías</option>
                    @foreach($categorias as $c)<option value="{{ $c }}" @selected($categoria === $c)>{{ $c }}</option>@endforeach
                </select>
            @endif
            <select name="estado" aria-label="Filtrar por estado" onchange="this.form.submit()">
                <option value="">{{ $esHerramienta ? 'Todas' : 'Todas las existencias' }}</option>
                @if($esHerramienta)
                    <option value="vencidos" @selected($estado === 'vencidos')>Mantenimiento vencido o cerca</option>
                    <option value="fuera" @selected($estado === 'fuera')>Alguna en mantenimiento o dañada</option>
                @endif
                <option value="bajos" @selected($estado === 'bajos')>Por acabarse o agotados</option>
                <option value="agotados" @selected($estado === 'agotados')>Solo agotados</option>
            </select>
            @if($sedes->count() > 1)
                <select name="sede" aria-label="Filtrar por sede" onchange="this.form.submit()">
                    <option value="">Todas las sedes</option>
                    @foreach($sedes as $s)<option value="{{ $s->id }}" @selected($sedeFiltro?->id === $s->id)>{{ $s->nombre }}</option>@endforeach
                </select>
            @endif
            <button class="boton boton-claro boton-chico">Buscar</button>
            @if($filtrado)<a class="enlace" href="{{ route('negocio.inventario', array_filter(['tipo' => $esHerramienta ? 'herramienta' : null])) }}">Quitar filtros</a>@endif
        </form>
    </div>

    @if($articulos->isEmpty())
        <div class="inventario-vacio">
            @if($total === 0)
                <p class="inventario-vacio-titulo">Todavía no hay {{ $plural }}.</p>
                @if($esHerramienta)
                    <p class="apagado">Anota las pulidoras, taladros, soldadores y moldes del negocio. Cada una recibe su código y su hoja de vida para saber dónde está, quién la tiene y cuándo le toca mantenimiento.</p>
                @else
                    <p class="apagado">Empieza por lo que más usas: tubos, láminas, pintura, soldadura… Cada material lleva las características que necesites (calibre, color, medida) y se cuenta en su unidad: unidades, kilos, metros, láminas o galones.</p>
                @endif
                @if($puedeEditar)<button type="button" class="boton boton-oscuro boton-chico" data-abrir="articulo-nuevo">+ Añadir el primero</button>@endif
            @else
                <p class="apagado">Ningún artículo coincide con la búsqueda.</p>
            @endif
        </div>
    @else
        <ul class="articulos">
            @foreach($articulos as $a)
                @php
                    $foto = \App\Support\EditorProducto::urlImagen($a->imagen);
                    $estadoA = $a->estado();
                @endphp
                <li @class(['articulo', 'articulo-'.$estadoA]) data-articulo="{{ $a->id }}">
                    <button type="button" class="articulo-abrir" data-abrir="articulo-{{ $a->id }}" aria-haspopup="dialog">
                        <span @class(['articulo-foto', 'sin-foto' => ! $foto, 'tipo-'.$a->tipo])>
                            @if($foto)
                                <img src="{{ $foto }}" alt="{{ $a->nombre }}" loading="lazy">
                            @else
                                <span class="articulo-inicial" aria-hidden="true">{{ mb_strtoupper(mb_substr($a->nombre, 0, 1)) }}</span>
                            @endif
                            {{-- Siempre montado: el «−» lo muestra u oculta sin recargar. --}}
                            <span @class(['chip', 'articulo-estado', 'chip-peligro' => $estadoA === 'agotado', 'chip-aviso' => $estadoA === 'bajo']) data-estado @if($estadoA === 'ok') hidden @endif>{{ $a->estadoTexto() }}</span>
                        </span>
                        <span class="articulo-cuerpo">
                            <span class="producto-categoria">{{ $a->categoria ?? 'Sin categoría' }}@if($a->referencia)<span class="articulo-ref"> · {{ $a->referencia }}</span>@endif</span>
                            <span class="articulo-nombre">{{ $a->nombre }}</span>
                        </span>
                    </button>
                    {{-- Fuera del botón de la tarjeta: el «−» no abre el modal. --}}
                    <div class="articulo-pie">
                        <span class="articulo-existencia">
                            <strong data-cantidad>{{ InventarioArticulo::numero($a->cantidad) }}</strong>
                            <span data-unidad>{{ InventarioArticulo::nombreUnidad($a->unidad, $a->cantidad) }}</span>
                            @if($sedes->count() > 1 && $a->sede)<span class="articulo-sede">{{ $a->sede->nombre }}</span>@endif
                        </span>
                        @if($a->esHerramienta())
                            @php
                                $activas = $a->herramientas->where('estado', '!=', 'baja');
                                $fuera = $activas->whereIn('estado', ['mantenimiento', 'danada'])->count();
                                $porMantener = $activas->filter(fn ($h) => $h->mantenimiento() === 'vencido')->count();
                            @endphp
                            <span class="articulo-herr-chips">
                                @if($porMantener)<span class="chip chip-peligro" title="Con el mantenimiento vencido">{{ $porMantener }} por mantener</span>@endif
                                @if($fuera)<span class="chip chip-aviso" title="En mantenimiento o dañadas">{{ $fuera }} fuera de uso</span>@endif
                            </span>
                        @elseif($puedeEditar)
                            <button type="button" class="articulo-usar" data-usar="{{ route('negocio.inventario.mover', $a->id) }}"
                                    aria-label="Se usó 1 {{ InventarioArticulo::nombreUnidad($a->unidad, 1) }} de {{ $a->nombre }}"
                                    title="Se usó 1 {{ InventarioArticulo::nombreUnidad($a->unidad, 1) }}" @disabled($a->cantidad < 1)>−</button>
                        @endif
                    </div>
                </li>
            @endforeach
        </ul>
        {{ $articulos->links('negocio._paginas') }}
    @endif
</section>

{{-- Un modal por artículo: toda la información, los movimientos y, para quien puede, la edición. --}}
@foreach($articulos as $a)
    @php
        $foto = \App\Support\EditorProducto::urlImagen($a->imagen);
        $rasgos = $a->listaCaracteristicas();
        $estadoA = $a->estado();
        $mOld = old('_movimiento') === (string) $a->id;
    @endphp
    <dialog class="modal" id="articulo-{{ $a->id }}" aria-labelledby="articulo-{{ $a->id }}-titulo">
        <div class="modal-cabeza">
            <p class="producto-categoria">{{ $a->tipoTexto() }}{{ $a->categoria ? ' · '.$a->categoria : '' }}</p>
            <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
        </div>

        <div class="modal-detalle">
            <div class="detalle-portada articulo-portada">
                <div @class(['detalle-foto', 'articulo-foto-grande', 'tipo-'.$a->tipo])>
                    @if($foto)<img src="{{ $foto }}" alt="{{ $a->nombre }}" loading="lazy">@else<span class="articulo-inicial">{{ mb_strtoupper(mb_substr($a->nombre, 0, 1)) }}</span>@endif
                </div>
                <div class="detalle-principal">
                    <h2 id="articulo-{{ $a->id }}-titulo">{{ $a->nombre }}</h2>
                    <p class="articulo-existencia-grande" data-existencia-modal="{{ $a->id }}"><strong>{{ InventarioArticulo::numero($a->cantidad) }}</strong> <span>{{ InventarioArticulo::nombreUnidad($a->unidad, $a->cantidad) }}</span></p>
                    <div class="detalle-chips">
                        <span @class(['chip', 'chip-exito' => $estadoA === 'ok', 'chip-aviso' => $estadoA === 'bajo', 'chip-peligro' => $estadoA === 'agotado'])>{{ $a->estadoTexto() }}</span>
                        <span class="chip">{{ $a->tipoTexto() }}</span>
                        @if($a->minimo !== null)<span class="chip">Mínimo {{ $a->cantidadTexto($a->minimo) }}</span>@endif
                        @if($sedes->count() > 1 && $a->sede)<span class="chip chip-acento">{{ $a->sede->nombre }}</span>@endif
                    </div>
                    @if($a->descripcion)<p class="detalle-descripcion">{{ $a->descripcion }}</p>@endif

                    @if($puedeEditar && $a->esHerramienta())
                        @php $hOld = old('_herramientas') === (string) $a->id; @endphp
                        <form method="POST" action="{{ route('negocio.inventario.herramientas.agregar', $a->id) }}" class="movimiento-form herr-agregar">
                            @csrf
                            <input type="hidden" name="_herramientas" value="{{ $a->id }}">
                            <h3>Llegaron más</h3>
                            <div class="movimiento-campos">
                                <label class="campo-panel">¿Cuántas?
                                    <input name="cantidad" type="number" min="1" max="{{ Herramientas::MAXIMO_POR_VEZ }}" required value="{{ $hOld ? old('cantidad') : 1 }}">
                                </label>
                                <label class="campo-panel"><span>Compradas el <span class="ayuda">opcional</span></span>
                                    <input name="comprada_el" type="date" max="{{ today()->toDateString() }}" value="{{ $hOld ? old('comprada_el') : today()->toDateString() }}">
                                </label>
                                <label class="campo-panel"><span>Costo de cada una <span class="ayuda">opcional</span></span>
                                    <input name="costo" inputmode="numeric" autocomplete="off" value="{{ $hOld ? old('costo') : $a->costo }}" placeholder="289000">
                                </label>
                                <label class="campo-panel"><span>Mantenimiento cada <span class="ayuda">días · opcional</span></span>
                                    <input name="cada_dias" type="number" min="1" max="3650" value="{{ $hOld ? old('cada_dias') : $a->herramientas->whereNotNull('cada_dias')->last()?->cada_dias }}" placeholder="90">
                                </label>
                            </div>
                            @if($hOld && $errors->any())<p class="campo-error" role="alert">{{ $errors->first() }}</p>@endif
                            <p class="ayuda">Cada una recibe su código ({{ Herramientas::prefijo($a->nombre) }}-…) y su hoja de vida, y se suman a la existencia.</p>
                            <button class="boton boton-oscuro boton-chico">Añadir</button>
                        </form>

                        <div class="detalle-acciones">
                            <button type="button" class="boton boton-claro boton-chico" data-editar>Editar</button>
                            <form method="POST" action="{{ route('negocio.inventario.eliminar', $a->id) }}" data-confirmar="¿Eliminar «{{ $a->nombre }}»? También se borran sus {{ $a->herramientas->count() }} herramientas con su hoja de vida. Si una ya no está, mejor dala de baja desde su hoja de vida.">@csrf @method('DELETE')
                                <button class="boton boton-chico boton-peligro">Eliminar</button>
                            </form>
                        </div>
                    @elseif($puedeEditar)
                        <form method="POST" action="{{ route('negocio.inventario.mover', $a->id) }}" class="movimiento-form" data-movimiento>
                            @csrf
                            <input type="hidden" name="_movimiento" value="{{ $a->id }}">
                            <h3>Registrar un movimiento</h3>
                            <div class="movimiento-tipos" role="radiogroup" aria-label="Tipo de movimiento">
                                @foreach(InventarioMovimiento::TIPOS as $clave => $texto)
                                    <label class="movimiento-tipo"><input type="radio" name="tipo" value="{{ $clave }}" @checked(($mOld ? old('tipo') : 'entrada') === $clave)><span>{{ $clave === 'ajuste' ? 'Conteo' : $texto }}</span></label>
                                @endforeach
                            </div>
                            <div class="movimiento-campos">
                                <label class="campo-panel"><span data-movimiento-etiqueta>¿Cuánto entró?</span>
                                    <span class="campo-unidad"><input name="cantidad" inputmode="decimal" required autocomplete="off" value="{{ $mOld ? old('cantidad') : '' }}" placeholder="0"><span>{{ InventarioArticulo::UNIDADES[$a->unidad][2] ?? $a->unidad }}</span></span>
                                </label>
                                <label class="campo-panel"><span>Nota <span class="ayuda">opcional</span></span>
                                    <input name="nota" maxlength="255" value="{{ $mOld ? old('nota') : '' }}" placeholder="Compra al proveedor, trabajo de la puerta…" data-movimiento-nota>
                                </label>
                            </div>
                            @if($mOld && $errors->any())<p class="campo-error" role="alert">{{ $errors->first() }}</p>@endif
                            <p class="ayuda" data-movimiento-ayuda>Se suma a lo que hay.</p>
                            <button class="boton boton-oscuro boton-chico" data-movimiento-boton>Registrar entrada</button>
                        </form>

                        <div class="detalle-acciones">
                            <button type="button" class="boton boton-claro boton-chico" data-editar>Editar</button>
                            <form method="POST" action="{{ route('negocio.inventario.eliminar', $a->id) }}" data-confirmar="¿Eliminar «{{ $a->nombre }}»? También se borra su historial de movimientos{{ $a->modelos->isNotEmpty() ? ' y sale de '.$a->modelos->count().' '.($a->modelos->count() === 1 ? 'modelo' : 'modelos') : '' }}.">@csrf @method('DELETE')
                                <button class="boton boton-chico boton-peligro">Eliminar</button>
                            </form>
                        </div>
                    @endif
                </div>
            </div>

            @if($a->esHerramienta())
                <div class="articulo-movimientos herr-lista">
                    <h3>Cada una con su hoja de vida</h3>
                    @if($a->herramientas->isEmpty())
                        <p class="apagado">Todavía no hay ninguna.{{ $puedeEditar ? ' Añade las que tiene el negocio en «Llegaron más».' : '' }}</p>
                    @else
                        <ul>
                            @foreach($a->herramientas->sortBy(fn ($h) => ($h->deBaja() ? '1' : '0').$h->codigo) as $h)
                                @php $m = $h->mantenimiento(); @endphp
                                <li @class(['herr-fila', 'herr-baja' => $h->deBaja()])>
                                    <a class="herr-enlace" href="{{ route('negocio.inventario.herramienta', $h->id) }}">
                                        <span class="herr-codigo">{{ $h->codigo }}</span>
                                        <span class="mov-texto">
                                            <strong>{{ $h->deBaja() ? 'De baja' : ($h->responsable?->name ?? 'Sin responsable') }}</strong>
                                            <small>{{ collect([$h->serial ? 'Serial '.$h->serial : null, $h->mantenimientoTexto()])->filter()->join(' · ') ?: 'Sin mantenimiento programado' }}</small>
                                        </span>
                                        @if($m === 'vencido')<span class="chip chip-peligro">Por mantener</span>@elseif($m === 'pronto')<span class="chip chip-aviso">Mantenimiento pronto</span>@endif
                                        @unless($h->deBaja())<span class="chip {{ $h->estadoChip() }}">{{ $h->estadoTexto() }}</span>@endunless
                                        <span class="herr-flecha" aria-hidden="true">›</span>
                                    </a>
                                </li>
                            @endforeach
                        </ul>
                    @endif
                </div>
            @endif

            <dl class="detalle-datos">
                @if($rasgos)
                    @foreach($rasgos as $r)<dt>{{ $r['nombre'] }}</dt><dd class="dato-rasgo">{{ $r['valor'] }}</dd>@endforeach
                @else
                    <dt>Características</dt><dd><span class="apagado">Sin características.</span></dd>
                @endif
                <dt>Se cuenta en</dt><dd>{{ mb_strtolower(InventarioArticulo::UNIDADES[$a->unidad][0] ?? $a->unidad) }}</dd>
                <dt>Costo por {{ InventarioArticulo::UNIDADES[$a->unidad][1] ?? $a->unidad }}</dt><dd>{{ $pesos($a->costo) ?? '—' }}</dd>
                @if($a->valor() !== null)<dt>Valor de lo que hay</dt><dd>{{ $pesos($a->valor()) }}</dd>@endif
                @unless($a->esHerramienta())
                    <dt>Se usa en</dt>
                    <dd>@forelse($a->modelos as $mod)<a class="chip chip-enlace" href="{{ route('negocio.inventario.modelos', ['abrir' => $mod->id]) }}">{{ $mod->nombre }} · {{ $a->cantidadTexto((float) $mod->pivot->cantidad) }}</a>@empty<span class="apagado">Ningún modelo todavía.</span>@endforelse</dd>
                @endunless
                <dt>Proveedor</dt><dd>{{ $a->proveedor ?? '—' }}</dd>
                <dt>Referencia o código</dt><dd>{{ $a->referencia ?? '—' }}</dd>
                @if($sedes->count() > 1)<dt>Sede</dt><dd>{{ $a->sede?->nombre ?? 'Sin sede' }}</dd>@endif
                <dt>Creado</dt><dd>{{ $a->created_at?->format('d/m/Y H:i') }}</dd>
                <dt>Última edición</dt><dd>{{ $a->updated_at?->format('d/m/Y H:i') }}</dd>
            </dl>

            <div class="articulo-movimientos">
                <h3>Últimos movimientos</h3>
                @if($a->movimientos->isEmpty())
                    <p class="apagado">Sin movimientos todavía.</p>
                @else
                    <ul>
                        @foreach($a->movimientos as $m)
                            <li class="mov-{{ $m->tipo }}">
                                <span class="mov-signo" aria-hidden="true">{{ ['entrada' => '+', 'salida' => '−', 'ajuste' => '='][$m->tipo] ?? '·' }}</span>
                                <span class="mov-texto">
                                    <strong>{{ $m->tipoTexto() }}: {{ $a->cantidadTexto($m->cantidad) }}</strong>
                                    <small>{{ $m->created_at?->locale('es')->translatedFormat('j M Y, g:i a') }}{{ $m->usuario ? ' · '.$m->usuario->name : '' }}{{ $m->nota ? ' · '.$m->nota : '' }}</small>
                                </span>
                                <span class="mov-saldo">Quedó en {{ InventarioArticulo::numero($m->saldo) }}</span>
                            </li>
                        @endforeach
                    </ul>
                @endif
            </div>
        </div>

        @if($puedeEditar)
            <div class="modal-edicion">
                <h2>Editar «{{ $a->nombre }}»</h2>
                @include('negocio._articulo_form', ['a' => $a])
            </div>
        @endif
    </dialog>
@endforeach

@if($puedeEditar)
    <dialog class="modal modal-solo-edicion" id="articulo-nuevo" aria-labelledby="articulo-nuevo-titulo">
        <div class="modal-cabeza">
            <h2 id="articulo-nuevo-titulo">Añadir {{ $nuevoTexto }}</h2>
            <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
        </div>
        <div class="modal-edicion">@include('negocio._articulo_form', ['a' => null])</div>
    </dialog>

    {{-- Sugerencias para las características: nombres y, por cada nombre, los valores que ya usó el negocio. --}}
    <datalist id="inv-nombres">@foreach($sugerencias['nombres'] as $n)<option value="{{ $n }}">@endforeach</datalist>
    <datalist id="inv-categorias">@foreach($categorias as $c)<option value="{{ $c }}">@endforeach</datalist>
    <datalist id="inv-proveedores">@foreach($proveedores as $p)<option value="{{ $p }}">@endforeach</datalist>
    @php $listas = []; @endphp
    @foreach($sugerencias['valores'] as $nombre => $valores)
        @php $listas[mb_strtolower($nombre)] = 'inv-valores-'.$loop->index; @endphp
        <datalist id="inv-valores-{{ $loop->index }}">@foreach($valores as $v)<option value="{{ $v }}">@endforeach</datalist>
    @endforeach
    <script type="application/json" id="inv-listas-valores">{!! json_encode((object) $listas, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG) !!}</script>

    <template id="plantilla-caracteristica">
        <li class="caracteristica-fila">
            <input data-car-nombre list="inv-nombres" maxlength="40" placeholder="Ej.: Calibre" aria-label="Característica">
            <input data-car-valor maxlength="80" placeholder="Ej.: 18" aria-label="Valor">
            <button type="button" class="lista-item-quitar" data-car-quitar aria-label="Quitar característica">✕</button>
        </li>
    </template>
@endif
@endsection

@push('pie')
<script src="{{ asset('panel-catalogo.js') }}?v={{ filemtime(public_path('panel-catalogo.js')) }}"></script>
<script src="{{ asset('panel-inventario.js') }}?v={{ filemtime(public_path('panel-inventario.js')) }}"></script>
@if($errors->any() && old('_articulo'))
    {{-- Volvió con errores: reabrir el formulario de ese artículo. --}}
    <script>window.panelCatalogo && window.panelCatalogo.abrir('articulo-{{ preg_replace('/[^0-9a-z]/', '', old('_articulo')) }}', true);</script>
@elseif($errors->any() && old('_herramientas'))
    <script>window.panelCatalogo && window.panelCatalogo.abrir('articulo-{{ (int) old('_herramientas') }}');</script>
@elseif($errors->any() && old('_movimiento'))
    <script>window.panelCatalogo && window.panelCatalogo.abrir('articulo-{{ (int) old('_movimiento') }}');</script>
@endif
@endpush
