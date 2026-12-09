{{--
    Mapa para marcar un punto: se toca el mapa o se arrastra el pin, o se usa
    la ubicación del teléfono. Cada ubicación tiene su propio mapa.
    $titulo, $ayuda, $prefijo ('' | 'negocio' | 'propiedades[__i__]'), $clave (prefijo de errores).
--}}
@php
    $n = fn (string $campo) => $prefijo === '' ? $campo : $prefijo.'['.$campo.']';
    $k = fn (string $campo) => $clave === '' ? $campo : $clave.'.'.$campo;
@endphp
<div class="pr-mapa-bloque" data-mapa>
    <div class="pr-mapa-cabeza">
        <div>
            <strong>{{ $titulo }}</strong>
            <p class="pr-ayuda">{{ $ayuda }}</p>
        </div>
        <button type="button" class="boton boton-claro boton-chico" data-mi-ubicacion>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="8"/></svg>
            Usar mi ubicación
        </button>
    </div>
    <div class="pr-mapa" data-lienzo role="application" aria-label="{{ $titulo }}"></div>
    <p class="pr-mapa-estado" data-estado role="status">Toca el mapa en el punto exacto o arrastra el pin.</p>
    <input type="hidden" name="{{ $n('lat') }}" data-lat>
    <input type="hidden" name="{{ $n('lng') }}" data-lng>
    <p class="pr-error" data-error-for="{{ $k('lat') }}"></p>
</div>
