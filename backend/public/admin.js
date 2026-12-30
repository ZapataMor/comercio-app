document.addEventListener('submit',function(event){const form=event.target;if(form.dataset.confirm&&!window.confirm(form.dataset.confirm)){event.preventDefault();return;}if(form.method.toLowerCase()==='post'){form.querySelectorAll('button[type="submit"],button:not([type])').forEach(b=>{b.disabled=true;if(!b.classList.contains('admin-salir'))b.textContent='Guardando…';});}});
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

// En el celular cada fila de una tabla se ve como una ficha (admin.css, .apilada):
// cada celda necesita el título de su columna. Corre al entrar y cuando una zona se vuelve a pedir.
(() => {
    const preparar = () => {
        document.querySelectorAll('.table-wrap > table:not(.apilada)').forEach((tabla) => {
            const titulos = [...tabla.querySelectorAll('thead th')].map((th) => th.textContent.trim());
            tabla.querySelectorAll('tbody tr').forEach((fila) => {
                [...fila.children].forEach((celda, i) => { celda.dataset.titulo = titulos[i] || ''; });
            });
            // Con display:block la tabla pierde sus papeles para el lector de pantalla: se dicen aquí.
            tabla.setAttribute('role', 'table');
            tabla.querySelectorAll('thead, tbody').forEach((el) => el.setAttribute('role', 'rowgroup'));
            tabla.querySelectorAll('tr').forEach((el) => el.setAttribute('role', 'row'));
            tabla.querySelectorAll('th').forEach((el) => el.setAttribute('role', 'columnheader'));
            tabla.querySelectorAll('td').forEach((el) => el.setAttribute('role', 'cell'));
            tabla.classList.add('apilada');
        });
    };
    // Pestañas que no caben: se deja al centro la marcada.
    const centrar = () => document.querySelectorAll('.admin-pestanas, .negocio-tabs').forEach((caja) => {
        const activa = caja.querySelector('.selected');
        if (!activa || caja.scrollWidth <= caja.clientWidth) return;
        const a = activa.getBoundingClientRect(), c = caja.getBoundingClientRect();
        caja.scrollLeft += a.left + a.width / 2 - c.left - c.width / 2;
    });
    preparar();
    centrar();
    if (document.fonts) document.fonts.ready.then(centrar); // con las letras puestas cambian los anchos
    document.addEventListener('parcial:cargado', () => { preparar(); centrar(); });
})();
