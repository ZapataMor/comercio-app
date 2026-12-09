document.addEventListener('submit',function(event){const form=event.target;if(form.dataset.confirm&&!window.confirm(form.dataset.confirm)){event.preventDefault();return;}if(form.method.toLowerCase()==='post'){form.querySelectorAll('button[type="submit"],button:not([type])').forEach(b=>{b.disabled=true;b.textContent='Guardando…';});}});
document.addEventListener('error', function(event) {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || !img.hasAttribute('data-foto-negocio')) return;
    const fallback = document.createElement('div');
    fallback.className = img.parentElement.className + ' foto-fallida';
    fallback.textContent = 'Imagen no disponible: ' + img.alt;
    img.parentElement.replaceWith(fallback);
}, true);

// Zoom de una foto sin salir de la página: se cierra con otro clic o con Esc.
document.addEventListener('click', function(event) {
    const boton = event.target.closest('[data-ampliar]');
    if (!boton) return;
    const foto = boton.querySelector('img');
    const visor = document.createElement('dialog');
    visor.className = 'visor-foto';
    visor.setAttribute('aria-label', foto.alt);
    const grande = document.createElement('img');
    grande.src = foto.currentSrc || foto.src;
    grande.alt = foto.alt;
    const texto = document.createElement('p');
    texto.textContent = boton.dataset.ampliar;
    visor.append(grande, texto);
    visor.addEventListener('click', () => visor.close());
    visor.addEventListener('close', () => visor.remove());
    document.body.append(visor);
    visor.showModal();
});
