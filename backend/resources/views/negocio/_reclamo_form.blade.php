{{--
    Registrar ($r = null) o cambiar un reclamo de garantía. Al volver con
    errores solo este formulario recupera lo escrito (_reclamo dice cuál era).
    $preseleccion: el trabajo elegido al venir desde Trabajos en curso.
--}}
@php
    $clave = $r ? (string) $r->id : 'nuevo';
    $rOld = old('_reclamo') === $clave;
    $valor = fn (string $campo, $porDefecto = '') => $rOld ? old($campo, $porDefecto) : $porDefecto;
    $fotos = $r?->fotos ?? [];
    $dia = fn ($f) => $f?->locale('es')->translatedFormat('j M Y');
@endphp
<form method="POST" enctype="multipart/form-data" class="formulario producto-form" action="{{ $r ? route('negocio.medida.garantias.guardar', $r->id) : route('negocio.medida.garantias.crear') }}">
    @csrf
    @if($r) @method('PUT') @endif
    <input type="hidden" name="_reclamo" value="{{ $clave }}">
    @if($rOld && $errors->any())
        <p class="ancho aviso aviso-error" role="alert">{{ $errors->first() }}</p>
    @endif

    @if($r)
        <p class="ancho apagado">{{ $r->trabajo->codigo() }} · {{ $r->trabajo->titulo }} · {{ $r->trabajo->cliente_nombre }}</p>
    @else
        <label class="campo-panel ancho">Trabajo entregado
            <select name="cotizacion_id" required>
                <option value="">Elige el trabajo…</option>
                @foreach($trabajosEntregados as $t)
                    <option value="{{ $t->id }}" @selected((string) $valor('cotizacion_id', $preseleccion ?? '') === (string) $t->id)>{{ $t->codigo() }} · {{ $t->titulo }} — {{ $t->cliente_nombre }} ({{ $t->enGarantia() ? 'garantía hasta '.$dia($t->garantia_hasta) : 'sin garantía vigente' }})</option>
                @endforeach
            </select>
        </label>
    @endif
    <label class="campo-panel ancho">Qué falla<input name="problema" required maxlength="150" value="{{ $valor('problema', $r?->problema) }}" placeholder="La rueda del portón se salió del riel"></label>
    <label class="campo-panel ancho">Detalle <span class="ayuda">Opcional: desde cuándo, qué dijo el cliente</span>
        <textarea name="detalle" rows="3" maxlength="2000">{{ $valor('detalle', $r?->detalle) }}</textarea>
    </label>
    <label class="campo-panel">Cuándo avisó<input type="date" name="reportado_el" required max="{{ today()->format('Y-m-d') }}" value="{{ $valor('reportado_el', $r?->reportado_el->format('Y-m-d') ?? today()->format('Y-m-d')) }}"></label>
    <label class="campo-panel">Quién lo atiende
        <select name="atiende_id">
            <option value="">Sin asignar</option>
            @foreach($equipo as $persona)
                <option value="{{ $persona->id }}" @selected((string) $valor('atiende_id', $r?->atiende_id) === (string) $persona->id)>{{ trim($persona->name.' '.$persona->apellidos) }}</option>
            @endforeach
        </select>
    </label>
    <label class="campo-panel">Día de la revisión <span class="ayuda">Opcional</span><input type="date" name="revision_fecha" value="{{ $valor('revision_fecha', $r?->revision_at?->format('Y-m-d')) }}"></label>
    <label class="campo-panel">Hora<input type="time" name="revision_hora" step="900" value="{{ $valor('revision_hora', $r?->revision_at?->format('H:i')) }}"></label>

    @if($fotos)
        <fieldset class="ancho servicio-fotos-editar">
            <legend>Fotos <span class="ayuda">Desmarca las que quieras quitar.</span></legend>
            @foreach($fotos as $i => $foto)
                <label class="servicio-foto-casilla">
                    <input type="checkbox" name="conservar_fotos[]" value="{{ $foto }}" @checked(! $rOld || in_array($foto, (array) old('conservar_fotos', []), true))>
                    <img src="{{ $foto }}" alt="Foto {{ $i + 1 }} de {{ $r->codigo() }}" loading="lazy" decoding="async">
                </label>
            @endforeach
        </fieldset>
    @endif
    <label class="campo-panel ancho">{{ $fotos ? 'Añadir fotos' : 'Fotos del daño' }} <span class="ayuda">Las que mandó el cliente o las de la revisión. Hasta {{ \App\Gestion\Garantias::MAX_FOTOS }}.</span>
        <input type="file" name="fotos[]" accept="image/*" multiple>
    </label>

    <div class="ancho botonera producto-form-acciones">
        <button class="boton boton-oscuro boton-chico">{{ $r ? 'Guardar cambios' : 'Registrar reclamo' }}</button>
        <button type="button" class="enlace-boton" data-cerrar>Cancelar</button>
    </div>
</form>
