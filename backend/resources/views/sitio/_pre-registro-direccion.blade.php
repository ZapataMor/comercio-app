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
    <label class="pr-campo"><span>Barrio</span><input name="{{ $n('barrio') }}" list="pr-barrios" maxlength="120" autocomplete="off" required placeholder="Ej: Centro"></label>
</div>
