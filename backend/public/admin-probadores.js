// Probadores (/admin/probadores): un clic en un día lo marca, sin recargar la página.
(() => {
    const tabla = document.getElementById('prob-tabla');
    if (!tabla) return;
    const caja = tabla.parentElement;
    const error = document.getElementById('prob-error');
    caja.scrollLeft = caja.scrollWidth; // los días más recientes quedan a la vista

    tabla.addEventListener('click', async (event) => {
        const boton = event.target.closest('button.prob-dia');
        if (!boton || boton.getAttribute('aria-busy') === 'true') return;
        boton.setAttribute('aria-busy', 'true');
        error.hidden = true;
        const { usuario, fecha, marca } = boton.dataset;
        try {
            const respuesta = await fetch(tabla.dataset.url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]').content,
                },
                body: JSON.stringify({ usuario, fecha, marca, desde: tabla.dataset.desde, hasta: tabla.dataset.hasta }),
            });
            // En la web, la sesión cerrada llega como una redirección al acceso.
            if (respuesta.redirected || respuesta.status === 419) throw new Error('sesion');
            if (!respuesta.ok) throw new Error('servidor');
            const datos = await respuesta.json();
            const celda = boton.closest('td');
            const enfocado = document.activeElement === boton;
            celda.innerHTML = datos.celda;
            if (enfocado) celda.querySelector('button')?.focus();
            tabla.querySelector(`[data-total="${usuario}"]`).textContent = datos.total;
            tabla.querySelector(`[data-dia="${fecha}"]`).textContent = datos.delDia;
        } catch (e) {
            boton.removeAttribute('aria-busy');
            error.textContent = e.message === 'sesion'
                ? 'No se guardó: tu sesión se cerró. Recarga la página y vuelve a entrar.'
                : 'No se guardó la marca. Revisa tu conexión y vuelve a tocar el día.';
            error.hidden = false;
        }
    });
})();
