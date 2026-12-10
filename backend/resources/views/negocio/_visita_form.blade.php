{{--
    Agendar ($v = null) o cambiar una visita para medir. Al volver con errores
    solo este formulario recupera lo escrito (_visita dice cuál era).
--}}
@php
    $clave = $v ? (string) $v->id : 'nueva';
    $vOld = old('_visita') === $clave;
    $valor = fn (string $campo, $porDefecto = '') => $vOld ? old($campo, $porDefecto) : $porDefecto;
@endphp
<form method="POST" class="formulario producto-form" action="{{ $v ? route('negocio.medida.visitas.guardar', $v->id) : route('negocio.medida.visitas.crear') }}">
    @csrf
    @if($v) @method('PUT') @endif
    <input type="hidden" name="_visita" value="{{ $clave }}">
    @if($vOld && $errors->any())
        <p class="ancho aviso aviso-error" role="alert">{{ $errors->first() }}</p>
    @endif
    @if($v?->estado === 'cancelada')
        <p class="ancho apagado">Al guardar, la visita vuelve a quedar pendiente con la nueva fecha.</p>
    @endif

    <label class="campo-panel">Cliente<input name="cliente_nombre" required maxlength="150" value="{{ $valor('cliente_nombre', $v?->cliente_nombre) }}" placeholder="Nombre de quien encarga"></label>
    <label class="campo-panel">Celular <span class="ayuda">Opcional</span><input name="cliente_telefono" inputmode="tel" maxlength="20" value="{{ $valor('cliente_telefono', $v?->cliente_telefono) }}" placeholder="3001234567"></label>
    <label class="campo-panel ancho">Dirección<input name="direccion" required maxlength="255" value="{{ $valor('direccion', $v?->direccion) }}" placeholder="Calle 15 # 8-32, barrio San José"></label>
    <label class="campo-panel ancho">Qué hay que medir<input name="titulo" required maxlength="150" value="{{ $valor('titulo', $v?->titulo) }}" placeholder="Portón del garaje y 2 ventanas"></label>
    <label class="campo-panel">Día<input type="date" name="fecha" required value="{{ $valor('fecha', $v?->inicio->format('Y-m-d') ?? today()->addDay()->format('Y-m-d')) }}"></label>
    <label class="campo-panel">Hora<input type="time" name="hora" required step="900" value="{{ $valor('hora', $v?->inicio->format('H:i') ?? '09:00') }}"></label>
    <label class="campo-panel">Cuánto tarda
        <select name="duracion_minutos">
            @foreach(\App\Models\VisitaMedida::DURACIONES as $min => $texto)
                <option value="{{ $min }}" @selected((int) $valor('duracion_minutos', $v?->duracion_minutos ?? 60) === $min)>{{ $texto }}</option>
            @endforeach
        </select>
    </label>
    <label class="campo-panel">Quién va <span class="ayuda">No se le cruza con sus citas</span>
        <select name="trabajador_id">
            <option value="">Sin asignar</option>
            @foreach($equipo as $persona)
                <option value="{{ $persona->id }}" @selected((string) $valor('trabajador_id', $v?->trabajador_id) === (string) $persona->id)>{{ trim($persona->name.' '.$persona->apellidos) }}</option>
            @endforeach
        </select>
    </label>

    <div class="ancho botonera producto-form-acciones">
        <button class="boton boton-oscuro boton-chico">{{ $v ? ($v->estado === 'cancelada' ? 'Reagendar' : 'Guardar cambios') : 'Agendar visita' }}</button>
        <button type="button" class="enlace-boton" data-cerrar>Cancelar</button>
    </div>
</form>
