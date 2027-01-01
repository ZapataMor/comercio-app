{{--
    Formulario de un servicio: nuevo ($s = null) o editar uno. Al volver con
    errores solo este formulario recupera lo escrito (_servicio dice cuál era).
--}}
@php
    $clave = $s ? (string) $s->id : 'nuevo';
    $sOld = old('_servicio') === $clave;
    $valor = fn (string $campo, $porDefecto = '') => $sOld ? old($campo, $porDefecto) : $porDefecto;
    $marcadas = array_map('intval', $sOld ? (array) old('secciones', []) : ($s ? $s->secciones->pluck('id')->all() : []));
    $entrega = $s?->entrega_minutos ? \App\Support\TiempoServicio::separar($s->entrega_minutos) : ['', 'dias'];
    // Los minutos solo salen si la app ya guardó una entrega así.
    $unidadesEntrega = [...($entrega[1] === 'minutos' ? ['minutos'] : []), ...\App\Support\TiempoServicio::UNIDADES_ENTREGA];
    $fotos = $s ? array_values(array_filter((array) ($s->galeria ?? []), 'is_string')) : [];
@endphp
<form method="POST" enctype="multipart/form-data" class="formulario producto-form"
      action="{{ $s ? route('negocio.servicios.guardar', $s->id) : route('negocio.servicios.crear') }}">
    @csrf
    @if($s) @method('PUT') @endif
    <input type="hidden" name="_servicio" value="{{ $clave }}">
    @if($sOld && $errors->any())
        <p class="ancho aviso aviso-error" role="alert">{{ $errors->first() }}</p>
    @endif
    <label class="campo-panel ancho">Nombre<input name="nombre" required maxlength="150" value="{{ $valor('nombre', $s?->nombre) }}" placeholder="Pintura de puerta"></label>
    <label class="campo-panel ancho">Descripción<textarea name="descripcion" rows="3" required maxlength="5000" placeholder="Qué incluye el servicio">{{ $valor('descripcion', $s?->descripcion) }}</textarea></label>
    <label class="campo-panel">Precio (pesos)<input name="precio" inputmode="numeric" value="{{ $valor('precio', $s && $s->precio !== null ? number_format($s->precio, 0, ',', '.') : '') }}" placeholder="Vacío = a convenir"></label>
    <label class="campo-panel">Duración de la cita (minutos)<input name="duracion_minutos" type="number" min="5" max="1435" step="5" required value="{{ $valor('duracion_minutos', $s?->duracion_minutos ?? 30) }}"></label>
    <div class="campo-panel ancho">
        <label for="entrega-{{ $clave }}">¿En cuánto entregas el trabajo? <span class="ayuda">Opcional, para encargos: un tejido, un arreglo, una confección. Pon los días, semanas o meses que necesites. Vacío: terminas en la misma cita.</span></label>
        <div class="campo-unidad">
            <input id="entrega-{{ $clave }}" name="entrega_cantidad" type="number" min="1" max="9999" step="1" inputmode="numeric" value="{{ $valor('entrega_cantidad', $entrega[0]) }}" placeholder="Ej. 3">
            <select name="entrega_unidad" aria-label="Unidad del tiempo de entrega">
                @foreach($unidadesEntrega as $u)
                    <option value="{{ $u }}" @selected($valor('entrega_unidad', $entrega[1]) === $u)>{{ ucfirst(\App\Support\TiempoServicio::UNIDADES[$u][2]) }}</option>
                @endforeach
            </select>
        </div>
    </div>
    @include('negocio._personalizacion', ['lista' => (array) $valor('personalizacion', $s?->personalizacion ?? [])])
    <fieldset class="ancho producto-categorias">
        <legend>¿En qué secciones de Vitrina sale? <span class="ayuda">Hasta {{ \App\Support\EditorServicio::MAX_SECCIONES }}. Los clientes lo encuentran al tocar esas secciones en Servicios.</span></legend>
        @foreach(\App\Models\ServicioGeneral::GRUPOS as $claveGrupo => $nombreGrupo)
            @php $delGrupo = $seccionesServicio->get($claveGrupo, collect())->filter(fn ($g) => $g->activo || in_array($g->id, $marcadas, true)); @endphp
            @if($delGrupo->isNotEmpty())
                <p class="ayuda">{{ $nombreGrupo }}</p>
                <div>
                    @foreach($delGrupo as $g)
                        <label class="chip-casilla"><input type="checkbox" name="secciones[]" value="{{ $g->id }}" @checked(in_array($g->id, $marcadas, true))><span>{{ $g->nombre }}</span></label>
                    @endforeach
                </div>
            @endif
        @endforeach
    </fieldset>
    @if($fotos)
        <fieldset class="ancho servicio-fotos-editar">
            <legend>Fotos actuales <span class="ayuda">Desmarca las que quieras quitar.</span></legend>
            @foreach($fotos as $i => $foto)
                <label class="servicio-foto-casilla">
                    <input type="checkbox" name="conservar_imagenes[]" value="{{ $foto }}" @checked(! $sOld || in_array($foto, (array) old('conservar_imagenes', []), true))>
                    <img src="{{ $foto }}" alt="Foto {{ $i + 1 }} de {{ $s->nombre }}" loading="lazy">
                </label>
            @endforeach
        </fieldset>
    @endif
    <label class="campo-panel ancho">{{ $fotos ? 'Añadir fotos' : 'Fotos' }} <span class="ayuda">Hasta {{ \App\Support\EditorServicio::MAX_FOTOS }} en total, JPG o PNG de hasta 4 MB cada una.</span>
        <input type="file" name="imagenes[]" accept="image/*" multiple>
    </label>
    <div class="ancho casillas-dos">
        <label class="casilla"><input type="checkbox" name="permite_citas" value="1" @checked($sOld ? old('permite_citas') : ($s?->permite_citas ?? true))> Los clientes pueden agendar cita</label>
        <label class="casilla"><input type="checkbox" name="disponible" value="1" @checked($sOld ? old('disponible') : ($s?->disponible ?? true))> Disponible</label>
    </div>
    <div class="ancho botonera producto-form-acciones">
        <button class="boton boton-oscuro boton-chico">{{ $s ? 'Guardar cambios' : 'Añadir servicio' }}</button>
        <button type="button" class="enlace-boton" data-cerrar>Cancelar</button>
    </div>
</form>
