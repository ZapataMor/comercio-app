{{--
    Formulario de una cotización: nueva ($c = null) o cambiar una que el cliente
    no ha respondido. Al volver con errores solo este formulario recupera lo
    escrito (_cotizacion dice cuál era). Las líneas suman solas (panel-cotizaciones.js).
--}}
@php
    $clave = $c ? (string) $c->id : 'nueva';
    $cOld = old('_cotizacion') === $clave;
    $valor = fn (string $campo, $porDefecto = '') => $cOld ? old($campo, $porDefecto) : $porDefecto;
    $lineas = $cOld ? array_values((array) old('lineas', [])) : ($c ? $c->lineas : []);
    if (! $lineas) {
        $lineas = [['descripcion' => '', 'cantidad' => 1, 'precio' => '']];
    }
    $fotos = $c?->fotos ?? [];
    $fecha = fn ($f) => $f?->format('Y-m-d');
@endphp
<form method="POST" enctype="multipart/form-data" class="formulario producto-form cot-form" data-cotizacion-form
      action="{{ $c ? route('negocio.medida.guardar', $c->id) : route('negocio.medida.crear') }}">
    @csrf
    @if($c) @method('PUT') @endif
    <input type="hidden" name="_cotizacion" value="{{ $clave }}">
    @if($cOld && $errors->any())
        <p class="ancho aviso aviso-error" role="alert">{{ $errors->first() }}</p>
    @endif

    <label class="campo-panel">Cliente<input name="cliente_nombre" required maxlength="150" value="{{ $valor('cliente_nombre', $c?->cliente_nombre) }}" placeholder="Nombre de quien encarga"></label>
    <label class="campo-panel">Celular <span class="ayuda">Opcional</span><input name="cliente_telefono" inputmode="tel" maxlength="20" value="{{ $valor('cliente_telefono', $c?->cliente_telefono) }}" placeholder="3001234567"></label>
    <label class="campo-panel ancho">Qué se cotiza<input name="titulo" required maxlength="150" value="{{ $valor('titulo', $c?->titulo) }}" placeholder="Portón corredizo para garaje"></label>
    <label class="campo-panel ancho">Descripción <span class="ayuda">Lo que se acordó: material, calibre, color, apertura…</span>
        <textarea name="descripcion" rows="3" maxlength="3000">{{ $valor('descripcion', $c?->descripcion) }}</textarea>
    </label>
    <label class="campo-panel ancho">Medidas <span class="ayuda">Opcional</span><input name="medidas" maxlength="500" value="{{ $valor('medidas', $c?->medidas) }}" placeholder="3 m de ancho × 2,20 m de alto"></label>

    <fieldset class="ancho cot-lineas">
        <legend>Lo que se cobra <span class="ayuda">El total se calcula solo.</span></legend>
        <table class="tabla cot-tabla">
            <thead><tr><th>Descripción</th><th>Cant.</th><th>Precio c/u</th><th>Subtotal</th><th><span class="visualmente-oculto">Quitar</span></th></tr></thead>
            <tbody data-lineas data-maximo="{{ \App\Gestion\Cotizaciones::MAX_LINEAS }}">
                @foreach($lineas as $i => $linea)
                    @include('negocio._cotizacion_linea', ['i' => $i, 'linea' => $linea])
                @endforeach
            </tbody>
            <tfoot><tr><th colspan="3">Total</th><th class="cot-total" data-cotizacion-total>$ {{ number_format($c?->total ?? 0, 0, ',', '.') }}</th><th></th></tr></tfoot>
        </table>
        <button type="button" class="boton boton-claro boton-chico" data-linea-agregar>+ Agregar línea</button>
    </fieldset>

    <label class="campo-panel">Entrega estimada <span class="ayuda">Opcional</span><input type="date" name="entrega_estimada" value="{{ $valor('entrega_estimada', $fecha($c?->entrega_estimada)) }}"></label>
    <label class="campo-panel">Precio válido hasta <span class="ayuda">Después sale «vencida»</span><input type="date" name="valida_hasta" value="{{ $valor('valida_hasta', $fecha($c?->valida_hasta) ?? ($c ? '' : now()->addDays(15)->format('Y-m-d'))) }}"></label>
    <label class="campo-panel">Garantía <span class="ayuda">Meses desde la entrega; 0 = sin garantía</span><input type="number" name="garantia_meses" min="0" max="{{ \App\Models\Cotizacion::MAX_GARANTIA_MESES }}" required value="{{ $valor('garantia_meses', $c?->garantia_meses ?? 12) }}"></label>
    <label class="campo-panel ancho">Notas para el cliente <span class="ayuda">Salen en la hoja impresa (forma de pago, garantía, qué no incluye…)</span>
        <textarea name="notas" rows="2" maxlength="2000">{{ $valor('notas', $c?->notas) }}</textarea>
    </label>

    @if($fotos)
        <fieldset class="ancho servicio-fotos-editar">
            <legend>Fotos actuales <span class="ayuda">Desmarca las que quieras quitar.</span></legend>
            @foreach($fotos as $i => $foto)
                <label class="servicio-foto-casilla">
                    <input type="checkbox" name="conservar_fotos[]" value="{{ $foto }}" @checked(! $cOld || in_array($foto, (array) old('conservar_fotos', []), true))>
                    <img src="{{ $foto }}" alt="Foto {{ $i + 1 }} de {{ $c->titulo }}" loading="lazy">
                </label>
            @endforeach
        </fieldset>
    @endif
    <label class="campo-panel ancho">{{ $fotos ? 'Añadir fotos' : 'Fotos o boceto' }} <span class="ayuda">La foto que trajo el cliente o un dibujo. Hasta {{ \App\Gestion\Cotizaciones::MAX_FOTOS }}, de 4 MB cada una.</span>
        <input type="file" name="fotos[]" accept="image/*" multiple>
    </label>

    <div class="ancho botonera producto-form-acciones">
        <button class="boton boton-oscuro boton-chico">{{ $c ? 'Guardar cambios' : 'Guardar como borrador' }}</button>
        <button type="button" class="enlace-boton" data-cerrar>Cancelar</button>
    </div>
</form>
