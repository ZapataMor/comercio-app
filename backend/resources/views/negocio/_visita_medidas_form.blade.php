{{--
    Lo que se midió en la visita: medidas, notas y fotos. Al guardar, la
    visita queda hecha (o se corrige lo anotado si ya lo estaba).
--}}
@php
    $vOld = old('_medidas') === (string) $v->id;
    $fotos = $v->fotos ?? [];
@endphp
<form method="POST" enctype="multipart/form-data" class="formulario producto-form" action="{{ route('negocio.medida.visitas.anotar', $v->id) }}">
    @csrf
    <input type="hidden" name="_medidas" value="{{ $v->id }}">
    @if($vOld && $errors->any())
        <p class="ancho aviso aviso-error" role="alert">{{ $errors->first() }}</p>
    @endif
    <p class="ancho apagado">{{ $v->titulo }} · {{ $v->direccion }}</p>

    <label class="campo-panel ancho">Medidas <span class="ayuda">Salen en la cotización</span>
        <textarea name="medidas" rows="3" maxlength="500" placeholder="Hueco de 3,20 m de ancho × 2,30 m de alto; piso con desnivel de 4 cm">{{ $vOld ? old('medidas') : $v->medidas }}</textarea>
    </label>
    <label class="campo-panel ancho">Notas <span class="ayuda">Lo que pidió el cliente: material, color, apertura, qué hay que quitar…</span>
        <textarea name="notas" rows="3" maxlength="2000">{{ $vOld ? old('notas') : $v->notas }}</textarea>
    </label>

    @if($fotos)
        <fieldset class="ancho servicio-fotos-editar">
            <legend>Fotos <span class="ayuda">Desmarca las que quieras quitar.</span></legend>
            @foreach($fotos as $i => $foto)
                <label class="servicio-foto-casilla">
                    <input type="checkbox" name="conservar_fotos[]" value="{{ $foto }}" @checked(! $vOld || in_array($foto, (array) old('conservar_fotos', []), true))>
                    <img src="{{ $foto }}" alt="Foto {{ $i + 1 }} de {{ $v->codigo() }}" loading="lazy" decoding="async">
                </label>
            @endforeach
        </fieldset>
    @endif
    <label class="campo-panel ancho">{{ $fotos ? 'Añadir fotos' : 'Fotos del sitio' }} <span class="ayuda">Del hueco, la fachada o lo que haya que cambiar. Hasta {{ \App\Gestion\Visitas::MAX_FOTOS }}; se guardan livianas.</span>
        <input type="file" name="fotos[]" accept="image/*" multiple>
    </label>

    <div class="ancho botonera producto-form-acciones">
        <button class="boton boton-oscuro boton-chico">{{ $v->estado === 'hecha' ? 'Guardar' : 'Guardar y marcar hecha' }}</button>
        <button type="button" class="enlace-boton" data-cerrar>Cancelar</button>
    </div>
</form>
