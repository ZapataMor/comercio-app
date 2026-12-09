{{--
    Una sola foto (opcional) de la fachada: el negocio o la casa vistos de frente.
    $nombre: nombre del campo; $clave: clave de errores; $que: «tu negocio» o «la propiedad».
--}}
<div class="pr-foto" data-foto>
    <span class="pr-etiqueta">Foto de la fachada <em>(opcional)</em></span>
    <label class="pr-foto-zona">
        <input type="file" name="{{ $nombre }}" accept="image/*" data-foto-entrada>
        <img alt="" data-foto-vista hidden>
        <span class="pr-foto-vacia" data-foto-vacia>
            <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h1.6l1.4-2h7l1.4 2h1.6A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><circle cx="12" cy="13" r="3.6"/></svg>
            Toca para tomar o elegir una foto
        </span>
    </label>
    <button type="button" class="pr-enlace" data-foto-quitar hidden>Quitar la foto</button>
    <div class="pr-nota-foto">
        <strong>Solo una foto, y que sea de {{ $que }} visto de frente.</strong>
        Tómala desde la calle, mostrando la fachada y la entrada, como la vería un cliente al llegar.
        <b>No subas</b> el logo, volantes, capturas de pantalla, fotos de productos ni de personas.
    </div>
    <p class="pr-error" data-error-for="{{ $clave }}"></p>
</div>
