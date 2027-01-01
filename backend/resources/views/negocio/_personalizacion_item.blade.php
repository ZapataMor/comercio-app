{{-- Una característica: cómo se llama, cómo responde el cliente y sus opciones. $i es su puesto en el formulario. --}}
@php
    $tipo = $c['tipo'] ?? 'una';
    $opciones = array_values($c['opciones'] ?? []) ?: [['nombre' => '', 'precio' => '', 'disponible' => true], ['nombre' => '', 'precio' => '', 'disponible' => true]];
@endphp
<div class="caracteristica" data-caracteristica="{{ $i }}">
    <div class="caracteristica-cabeza">
        <input name="personalizacion[{{ $i }}][nombre]" maxlength="60" value="{{ $c['nombre'] ?? '' }}" placeholder="Ej: Color, Relleno, Tamaño" aria-label="Nombre de la característica">
        <select name="personalizacion[{{ $i }}][tipo]" data-caracteristica-tipo aria-label="Cómo responde el cliente">
            @foreach(['una' => 'Elige una', 'varias' => 'Elige varias', 'texto' => 'Escribe'] as $valor => $texto)
                <option value="{{ $valor }}" @selected($tipo === $valor)>{{ $texto }}</option>
            @endforeach
        </select>
        <button type="button" class="lista-item-quitar" data-caracteristica-quitar aria-label="Quitar la característica">✕</button>
    </div>
    <div class="caracteristica-reglas">
        <label class="casilla"><input type="checkbox" name="personalizacion[{{ $i }}][obligatoria]" value="1" @checked(! empty($c['obligatoria']))> Obligatoria</label>
        <label class="caracteristica-maximo" data-solo-varias @if($tipo !== 'varias') hidden @endif>Máximo <input type="number" name="personalizacion[{{ $i }}][maximo]" min="1" max="{{ \App\Support\Personalizacion::MAX_OPCIONES }}" value="{{ $c['maximo'] ?? '' }}" placeholder="Todas"></label>
    </div>
    <div class="caracteristica-opciones" data-con-opciones @if($tipo === 'texto') hidden @endif>
        <div data-opciones data-maximo="{{ \App\Support\Personalizacion::MAX_OPCIONES }}">
            @foreach($opciones as $j => $o)
                @include('negocio._personalizacion_opcion', ['i' => $i, 'j' => $j, 'o' => $o])
            @endforeach
        </div>
        <button type="button" class="enlace-boton" data-opcion-agregar>+ Otra opción</button>
    </div>
</div>
