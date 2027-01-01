@extends('layouts.negocio')
@section('titulo', 'Agenda')
@section('contenido')
<header class="panel-encabezado panel-encabezado-fila">
    <div>
        <span class="panel-ceja">Núcleo</span>
        <h1>Agenda</h1>
        <p>Confirma las solicitudes, registra la llegada de los clientes y agenda a quien pide cita en persona. Los cambios le llegan al cliente en la app.</p>
    </div>
    @if($puedeAtender && $servicios->isNotEmpty())
        <button type="button" class="boton boton-acento" data-abrir="cita-nueva">+ Agendar cita</button>
    @endif
</header>
@if($visitas->isNotEmpty())
    {{-- Pedidos a la medida: quién sale a medir y cuándo (no se cruzan con las citas). --}}
    <section class="bloque agenda-visitas">
        <div class="bloque-barra">
            <h2>Visitas para medir <span class="bloque-cuenta">{{ $visitas->count() }}</span></h2>
            <a class="enlace" href="{{ route('negocio.medida.visitas') }}">Ver todas</a>
        </div>
        <div class="tabla-scroll">
            <table class="tabla agenda-tabla">
                <thead><tr><th>Fecha</th><th>Qué se mide</th><th>Cliente</th><th>Quién va</th></tr></thead>
                <tbody>
                @foreach($visitas as $v)
                    <tr>
                        <td class="fuerte">{{ $v->inicio->format('d/m/Y') }}<br><span class="apagado">{{ $v->inicio->format('g:i a') }} – {{ $v->fin->format('g:i a') }}</span></td>
                        <td><a class="enlace" href="{{ route('negocio.medida.visitas', ['buscar' => $v->codigo()]) }}">{{ $v->codigo() }}</a> · {{ $v->titulo }}<br><span class="apagado">{{ $v->direccion }}</span></td>
                        <td>{{ $v->cliente_nombre }}@if($v->cliente_telefono)<br><a class="enlace" href="tel:{{ $v->cliente_telefono }}">{{ $v->cliente_telefono }}</a>@endif</td>
                        <td>{{ $v->trabajador ? trim($v->trabajador->name.' '.$v->trabajador->apellidos) : 'Sin asignar' }}</td>
                    </tr>
                @endforeach
                </tbody>
            </table>
        </div>
    </section>
@endif
<section class="bloque">
    <p class="resultados-cuenta" data-parcial-cuenta="resultados" aria-live="polite">{{ $cuentaTexto }}</p>
    {{-- Solo esta parte cambia al pasar de página o cuando se reserva, confirma o cancela una cita (panel-parcial.js). --}}
    <div data-parcial="resultados" data-parcial-vivo="citas">@include('negocio._agenda_resultados')</div>
</section>

@if($puedeAtender && $servicios->isNotEmpty())
    @php $cOld = old('_cita') === 'nueva'; @endphp
    <dialog class="modal modal-solo-edicion modal-mediano" id="cita-nueva" aria-labelledby="cita-nueva-titulo">
        <div class="modal-cabeza">
            <h2 id="cita-nueva-titulo">Agendar cita presencial</h2>
            <button type="button" class="modal-cerrar" data-cerrar aria-label="Cerrar">✕</button>
        </div>
        <div class="modal-edicion">
            <form method="POST" action="{{ route('negocio.citas.crear') }}" class="formulario producto-form">
                @csrf
                <input type="hidden" name="_cita" value="nueva">
                @if($cOld && ($errors->any() || session('error')))
                    <p class="ancho aviso aviso-error" role="alert">{{ session('error') ?? $errors->first() }}</p>
                @endif
                <p class="ancho apagado">Para quien la pide por teléfono o en el local. Queda confirmada de una vez.</p>
                <label class="campo-panel ancho">Servicio
                    <select name="servicio_id" required>
                        @foreach($servicios as $s)
                            <option value="{{ $s->id }}" @selected($cOld && (string) old('servicio_id') === (string) $s->id)>{{ $s->nombre }} ({{ \App\Support\TiempoServicio::texto($s->duracion_minutos) }}{{ $s->entrega_minutos ? ' · '.mb_strtolower(\App\Support\TiempoServicio::entrega($s->entrega_minutos)) : '' }})</option>
                        @endforeach
                    </select>
                </label>
                @if($administra)
                    <label class="campo-panel ancho">Profesional
                        <select name="profesional_id">
                            <option value="">Cualquiera que esté libre</option>
                            @foreach($profesionales as $p)
                                <option value="{{ $p->id }}" @selected($cOld && (string) old('profesional_id') === (string) $p->id)>{{ trim($p->name.' '.$p->apellidos) }}{{ $p->id === $yo->id ? ' (yo)' : '' }}</option>
                            @endforeach
                        </select>
                    </label>
                @endif
                <label class="campo-panel">Fecha<input type="date" name="fecha" required min="{{ now()->format('Y-m-d') }}" value="{{ $cOld ? old('fecha') : now()->format('Y-m-d') }}"></label>
                <label class="campo-panel">Hora <span class="ayuda">En punto, :15, :30 o :45.</span>
                    <input type="time" name="hora" required step="900" value="{{ $cOld ? old('hora') : '' }}">
                </label>
                <label class="campo-panel">Nombre del cliente<input name="cliente_nombre" required maxlength="150" value="{{ $cOld ? old('cliente_nombre') : '' }}"></label>
                <label class="campo-panel">Celular <span class="ayuda">Opcional</span><input name="cliente_telefono" inputmode="tel" maxlength="20" value="{{ $cOld ? old('cliente_telefono') : '' }}"></label>
                <label class="campo-panel ancho">Notas <span class="ayuda">Opcional</span><textarea name="notas" rows="2" maxlength="1000">{{ $cOld ? old('notas') : '' }}</textarea></label>
                <div class="ancho botonera producto-form-acciones">
                    <button class="boton boton-oscuro boton-chico">Agendar</button>
                    <button type="button" class="enlace-boton" data-cerrar>Cancelar</button>
                </div>
            </form>
        </div>
    </dialog>
@endif
@endsection

@push('pie')
<script src="{{ asset('panel-catalogo.js') }}?v={{ filemtime(public_path('panel-catalogo.js')) }}"></script>
@if(old('_cita') === 'nueva' && ($errors->any() || session('error')))
    <script>window.panelCatalogo && window.panelCatalogo.abrir('cita-nueva', true);</script>
@endif
@endpush
