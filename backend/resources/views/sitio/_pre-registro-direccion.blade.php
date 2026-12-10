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
    {{-- Un solo campo: se escribe o se elige de la lista. La búsqueda perdona
         tildes, mayúsculas, s/c/z, h, v/b, y/ll y letras de más o de menos
         (pre-registro.js). Si el barrio no está, queda como se escribió. --}}
    <div class="pr-barrio" data-barrio>
        <div class="pr-barrio-ancla">
            <label class="pr-campo">
                <span>Barrio</span>
                <span class="pr-combo">
                    <input name="{{ $n('barrio') }}" data-barrio-entrada maxlength="120" autocomplete="off" autocapitalize="words" spellcheck="false" required
                           role="combobox" aria-autocomplete="list" aria-expanded="false" placeholder="Escribe o elige tu barrio">
                    <button type="button" class="pr-combo-flecha" data-barrio-abrir tabindex="-1" aria-label="Ver todos los barrios">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
                    </button>
                </span>
            </label>
            <div class="pr-barrio-opciones" role="listbox" aria-label="Barrios" data-barrio-lista hidden></div>
        </div>
        <p class="pr-ayuda">Escribe tu barrio o elígelo de la lista. Si no aparece, déjalo como lo escribiste.</p>
    </div>
</div>
