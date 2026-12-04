@extends('layouts.negocio')
@section('titulo', 'Trabajadores')
@section('contenido')
@php
    use App\Gestion\Modulos;
    // Lo que tendrá cada pestaña de Personal y Pagos mientras se construye.
    $proximamente = [
        'pagos' => [
            'Los pagos al personal se van a definir con un contador. Por ahora este espacio queda reservado.',
            ['Partirá de los días trabajados de esta misma página', 'Pagos y adelantos de cada trabajador', 'Historial por trabajador y archivo para el contador'],
        ],
    ];
@endphp

<header class="panel-encabezado panel-encabezado-fila">
    <div>
        <span class="panel-ceja">Núcleo</span>
        <h1>Trabajadores</h1>
        <p>Las personas del negocio. {{ $administra ? 'Se asocian con el código que cada una tiene en su app; toca a alguien para ver su sede, sus días, sus permisos y sus tareas, o para cambiarlos.' : 'Toca a alguien para ver su sede, sus días y sus tareas.' }}</p>
    </div>
    <div class="encabezado-acciones">
        @if($administra)
            <button type="button" class="boton boton-acento" data-abrir="asociar" data-solo-pestana="trabajadores" @if($pestana !== 'trabajadores') hidden @endif>+ Asociar trabajador</button>
        @endif
        @if($puedeAsignar)
            <button type="button" class="boton boton-acento" data-abrir="tarea-nueva" data-solo-pestana="tareas" @if($pestana !== 'tareas') hidden @endif>+ Asignar tarea</button>
        @endif
    </div>
</header>

<div data-parcial="resumen" data-parcial-vivo="equipo tareas">@include('negocio._trabajadores_resumen')</div>

<section class="bloque">
    <div class="catalogo-barra">
        <div class="pestanas" role="tablist" aria-label="Trabajadores">
            <button type="button" role="tab" class="pestana" id="pestana-trabajadores" aria-controls="panel-trabajadores" data-pestana="trabajadores" aria-selected="{{ $pestana === 'trabajadores' ? 'true' : 'false' }}" @if($pestana !== 'trabajadores') tabindex="-1" @endif>
                Trabajadores <span class="bloque-cuenta" data-actualizado="total-trabajadores">{{ $totalTrabajadores }}</span>
            </button>
            <button type="button" role="tab" class="pestana" id="pestana-tareas" aria-controls="panel-tareas" data-pestana="tareas" aria-selected="{{ $pestana === 'tareas' ? 'true' : 'false' }}" @if($pestana !== 'tareas') tabindex="-1" @endif>
                Tareas <span class="bloque-cuenta" data-actualizado="total-pendientes">{{ $totalPendientes }}</span>
            </button>
            @foreach($pestanasModulos as $clave => $p)
                <button type="button" role="tab" class="pestana" id="pestana-{{ $clave }}" aria-controls="panel-{{ $clave }}" data-pestana="{{ $clave }}" aria-selected="{{ $pestana === $clave ? 'true' : 'false' }}" @if($pestana !== $clave) tabindex="-1" @endif>
                    {{ $p['texto'] }} @if($p['pronto'])<span class="pestana-pronto">pronto</span>@endif
                </button>
            @endforeach
        </div>
        @if($variasSedes)
            <form method="GET" action="{{ route('negocio.equipo') }}" class="catalogo-filtros" data-solo-pestana="trabajadores" data-parcial-filtros="trabajadores" @if($pestana !== 'trabajadores') hidden @endif>
                <select name="sede" aria-label="Filtrar por sede">
                    <option value="">Todas las sedes</option>
                    @foreach($sedes as $s)<option value="{{ $s->id }}" @selected($sedeFiltro?->id === $s->id)>{{ $s->nombre }}</option>@endforeach
                </select>
                <button class="boton boton-claro boton-chico sin-js">Filtrar</button>
            </form>
        @endif
        <form method="GET" action="{{ route('negocio.equipo') }}" class="catalogo-filtros" data-solo-pestana="tareas" data-parcial-filtros="tareas" @if($pestana !== 'tareas') hidden @endif>
            <input type="hidden" name="pestana" value="tareas">
            <select name="estado" aria-label="Filtrar por estado">
                <option value="pendientes" @selected($estado === 'pendientes')>Por hacer</option>
                <option value="hechas" @selected($estado === 'hechas')>Hechas</option>
                <option value="todas" @selected($estado === 'todas')>Todas</option>
            </select>
            <select name="trabajador" aria-label="Filtrar por trabajador">
                <option value="">Todos los trabajadores</option>
                @foreach($todos as $p)<option value="{{ $p->id }}" @selected($trabajadorFiltro === $p->id)>{{ $p->name }}</option>@endforeach
            </select>
            <button class="boton boton-claro boton-chico sin-js">Filtrar</button>
            <a class="enlace" href="{{ route('negocio.equipo', ['pestana' => 'tareas']) }}" data-parcial-nav="tareas" data-quitar-filtros @unless($filtradoTareas) hidden @endunless>Quitar filtros</a>
        </form>
    </div>
    @if($variasSedes)
        <p class="resultados-cuenta" data-parcial-cuenta="trabajadores" aria-live="polite" data-solo-pestana="trabajadores" @if($pestana !== 'trabajadores') hidden @endif>{{ $cuentaTrabajadores }}</p>
    @endif
    <p class="resultados-cuenta" data-parcial-cuenta="tareas" aria-live="polite" data-solo-pestana="tareas" @if($pestana !== 'tareas') hidden @endif>{{ $cuentaTareas }}</p>

    {{-- ----------------------------------------------------- Trabajadores --}}
    <div role="tabpanel" id="panel-trabajadores" aria-labelledby="pestana-trabajadores" @if($pestana !== 'trabajadores') hidden @endif>
        {{-- Solo esta parte cambia al filtrar por sede o cuando el equipo cambia (panel-parcial.js). --}}
        <div data-parcial="trabajadores" data-parcial-vivo="equipo tareas">@include('negocio._trabajadores_lista')</div>
    </div>

    {{-- ----------------------------------------------------------- Tareas --}}
    <div role="tabpanel" id="panel-tareas" aria-labelledby="pestana-tareas" @if($pestana !== 'tareas') hidden @endif>
        {{-- Solo esta parte cambia al filtrar las tareas o cuando cambian (panel-parcial.js). --}}
        <div data-parcial="tareas" data-parcial-vivo="tareas equipo">@include('negocio._trabajadores_tareas')</div>
    </div>

    {{-- -------------------------- Personal y Pagos (módulos dentro de Trabajadores) --}}
    @foreach($pestanasModulos as $clave => $p)
        <div role="tabpanel" id="panel-{{ $clave }}" aria-labelledby="pestana-{{ $clave }}" @if($pestana !== $clave) hidden @endif>
            @if($clave === 'llegadas' && $llegadas)
                <div data-parcial="llegadas" data-parcial-vivo="equipo">@include('negocio._llegadas')</div>
            @elseif($clave === 'dias' && $diasMes !== null)
                {{-- panel-parcial.js cambia este contenido sin recargar (mes, trabajador o sede). --}}
                <div data-parcial="dias" data-parcial-vivo="equipo">@include('negocio._dias')</div>
            @else
                @php [$texto, $puntos] = $proximamente[$clave] ?? [Modulos::get($p['modulo'])['descripcion'], []]; @endphp
                <div class="trabajadores-pronto">
                    <div class="aviso aviso-info">{{ $p['pronto'] ? 'Próximamente. ' : '' }}{{ $texto }}</div>
                    @if($puntos)
                        <p class="trabajador-modulos-titulo">Lo que va a tener</p>
                        <ul class="puntos">@foreach($puntos as $punto)<li>{{ $punto }}</li>@endforeach</ul>
                    @endif
                </div>
            @endif
        </div>
    @endforeach
</section>

@if($administra)
    <dialog class="modal modal-solo-edicion modal-mediano" id="asociar" aria-labelledby="asociar-titulo">
        <div class="modal-cabeza">
            <h2 id="asociar-titulo">Asociar un trabajador</h2>
            <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
        </div>
        <div class="modal-edicion">@include('negocio._trabajador_form', ['m' => null])</div>
    </dialog>
@endif

@if($puedeAsignar)
    <dialog class="modal modal-solo-edicion modal-mediano" id="tarea-nueva" aria-labelledby="tarea-nueva-titulo">
        <div class="modal-cabeza">
            <h2 id="tarea-nueva-titulo">Asignar una tarea</h2>
            <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
        </div>
        <div class="modal-edicion">@include('negocio._tarea_form', ['t' => null])</div>
    </dialog>
@endif

@if($puedeCorregir)
    {{-- Agregar o corregir una llegada. Lo llena panel-trabajadores.js con data-corregir. --}}
    @php $usarOld = old('_formulario') === 'corregir-llegada'; $ov = fn ($campo) => $usarOld ? old($campo) : null; @endphp
    <dialog class="modal modal-solo-edicion modal-mediano" id="corregir-llegada" aria-labelledby="corregir-llegada-titulo">
        <div class="modal-cabeza">
            <h2 id="corregir-llegada-titulo" data-corregir-titulo>Agregar una llegada</h2>
            <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
        </div>
        <div class="modal-edicion">
            <form method="POST" class="formulario" action="{{ route('negocio.equipo.llegadas.corregir') }}" data-corregir-form>
                @csrf
                <input type="hidden" name="_formulario" value="corregir-llegada">
                <label class="campo-panel ancho">Trabajador
                    <select name="user_id" required>
                        <option value="">Elige a quién</option>
                        @foreach($todos as $p)<option value="{{ $p->id }}" @selected((string) $ov('user_id') === (string) $p->id)>{{ $p->name }} {{ $p->apellidos }}{{ $p->pivot->cargo ? ' · '.$p->pivot->cargo : '' }}</option>@endforeach
                    </select>
                </label>
                <label class="campo-panel">Día
                    <input type="date" name="fecha" required max="{{ today()->toDateString() }}" value="{{ $ov('fecha') ?? $diaLlegadas->toDateString() }}">
                </label>
                <span class="campo-panel" aria-hidden="true"></span>
                <label class="campo-panel">Llegó a las
                    <input type="time" name="entrada" required value="{{ $ov('entrada') }}">
                </label>
                {{-- La ayuda va debajo del campo: así «Llegó» y «Salió» quedan a la misma altura. --}}
                <label class="campo-panel">Salió a las
                    <input type="time" name="salida" value="{{ $ov('salida') }}">
                    <span class="ayuda">Vacío si todavía no sale</span>
                </label>
                <label class="campo-panel ancho">Motivo <span class="ayuda">Queda en el historial con tu nombre</span>
                    <input name="motivo" required maxlength="200" value="{{ $ov('motivo') }}" placeholder="Se le descargó el celular y no pudo marcar">
                </label>
                <div class="ancho botonera producto-form-acciones">
                    <button class="boton boton-oscuro boton-chico">Guardar</button>
                    <button type="button" class="enlace-boton" data-cerrar>Cancelar</button>
                </div>
            </form>
        </div>
    </dialog>

    {{-- Registrar una novedad (permiso, incapacidad o vacaciones). Lo llena panel-trabajadores.js con data-novedad. --}}
    @php $usarOldN = old('_formulario') === 'novedad-nueva'; $on = fn ($campo) => $usarOldN ? old($campo) : null; @endphp
    <dialog class="modal modal-solo-edicion modal-mediano" id="novedad-nueva" aria-labelledby="novedad-nueva-titulo">
        <div class="modal-cabeza">
            <h2 id="novedad-nueva-titulo">Registrar una novedad</h2>
            <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
        </div>
        <div class="modal-edicion">
            <form method="POST" class="formulario" action="{{ route('negocio.equipo.novedades.crear') }}" data-novedad-form>
                @csrf
                <input type="hidden" name="_formulario" value="novedad-nueva">
                <label class="campo-panel ancho">Trabajador
                    <select name="user_id" required>
                        <option value="">Elige a quién</option>
                        @foreach($todos as $p)<option value="{{ $p->id }}" @selected((string) $on('user_id') === (string) $p->id)>{{ $p->name }} {{ $p->apellidos }}{{ $p->pivot->cargo ? ' · '.$p->pivot->cargo : '' }}</option>@endforeach
                    </select>
                </label>
                <fieldset class="ancho">
                    <legend>¿Qué es?</legend>
                    <div class="tarea-tipos">
                        @foreach(\App\Models\NovedadPersonal::TIPOS as $valor => $texto)
                            <label class="chip-casilla"><input type="radio" name="tipo" value="{{ $valor }}" required @checked(($on('tipo') ?? 'permiso') === $valor)><span>{{ $texto }}</span></label>
                        @endforeach
                    </div>
                </fieldset>
                <label class="campo-panel">Desde
                    <input type="date" name="desde" required value="{{ $on('desde') ?? today()->toDateString() }}">
                </label>
                <label class="campo-panel">Hasta
                    <input type="date" name="hasta" value="{{ $on('hasta') }}">
                    <span class="ayuda">Vacío si es un solo día</span>
                </label>
                <label class="campo-panel ancho">Nota <span class="ayuda">Opcional</span>
                    <input name="nota" maxlength="200" value="{{ $on('nota') }}" placeholder="Cita médica, viaje familiar…">
                </label>
                <div class="ancho botonera producto-form-acciones">
                    <button class="boton boton-oscuro boton-chico">Guardar</button>
                    <button type="button" class="enlace-boton" data-cerrar>Cancelar</button>
                </div>
            </form>
        </div>
    </dialog>
@endif
@endsection

@push('pie')
<script src="{{ asset('panel-catalogo.js') }}?v={{ filemtime(public_path('panel-catalogo.js')) }}"></script>
<script src="{{ asset('panel-trabajadores.js') }}?v={{ filemtime(public_path('panel-trabajadores.js')) }}"></script>
@php $formulario = preg_replace('/[^0-9a-z-]/', '', (string) old('_formulario')); @endphp
@if(($errors->any() || session('error')) && $formulario)
    <script>window.panelCatalogo && window.panelCatalogo.abrir('{{ $formulario }}', true);</script>
@endif
@endpush
