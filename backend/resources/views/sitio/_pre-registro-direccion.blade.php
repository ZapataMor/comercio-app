{{--
    Dirección como la pide la app: Calle y/o Carrera, número de la casa y barrio.
    $prefijo: '' (persona), 'negocio' o 'propiedades[__i__]'.
    $clave: prefijo de los errores: '', 'negocio' o 'propiedades.__i__'.
--}}
@php
    $n = fn (string $campo) => $prefijo === '' ? $campo : $prefijo.'['.$campo.']';
    $k = fn (string $campo) => $clave === '' ? $campo : $clave.'.'.$campo;
@endphp
<div class="pr-direccion">
    <div class="pr-fila pr-fila-3">
        <label class="pr-campo"><span>Calle</span><input name="{{ $n('calle') }}" maxlength="40" autocomplete="off" placeholder="Ej: 15"></label>
        <label class="pr-campo"><span>Carrera</span><input name="{{ $n('carrera') }}" maxlength="40" autocomplete="off" placeholder="Ej: 12"></label>
        <label class="pr-campo"><span>Número</span><input name="{{ $n('numero') }}" maxlength="20" autocomplete="off" placeholder="Ej: 10-20" required></label>
    </div>
    <p class="pr-ayuda">Escribe la calle, la carrera o ambas, y el número de la casa.</p>
    <p class="pr-error" data-error-for="{{ $k('direccion') }}"></p>
    <div class="pr-barrio">
        <details class="pr-barrio-selector">
            <summary><span data-barrio-elegido>Seleccionar barrio de la lista</span><span aria-hidden="true">⌄</span></summary>
            <div class="pr-barrio-opciones" aria-label="Barrios disponibles">
                @foreach ($barrios as $barrio)
                    <button type="button" data-barrio-opcion="{{ $barrio }}">{{ $barrio }}</button>
                @endforeach
            </div>
        </details>
        <label class="pr-campo"><span>Barrio</span><input name="{{ $n('barrio') }}" data-barrio-entrada maxlength="120" autocomplete="off" required placeholder="Selecciona arriba o escribe tu barrio"></label>
        <p class="pr-ayuda">Puedes elegir de la lista o escribir el nombre. Si seleccionas uno, también puedes editarlo.</p>
    </div>
</div>
