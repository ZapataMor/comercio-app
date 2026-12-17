// Sitio público de Vitrina: menú móvil e índice de los documentos. Sin dependencias;
// sin este archivo el menú y el índice siguen a la vista y funcionando.
(() => {
    const barra = document.querySelector('.sitio-barra');
    const boton = barra && barra.querySelector('.menu-boton');
    const menu = document.getElementById('menu-sitio');

    if (barra && boton && menu) {
        const abierto = () => boton.getAttribute('aria-expanded') === 'true';
        const poner = (abrir, devolverFoco) => {
            barra.classList.toggle('abierta', abrir);
            boton.setAttribute('aria-expanded', String(abrir));
            if (abrir) menu.querySelector('a')?.focus({ preventScroll: true });
            else if (devolverFoco) boton.focus();
        };
        boton.addEventListener('click', () => poner(!abierto(), false));
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && abierto()) poner(false, true); });
        document.addEventListener('click', (e) => { if (abierto() && !barra.contains(e.target)) poner(false, false); });
        menu.addEventListener('focusout', (e) => { if (abierto() && e.relatedTarget && !barra.contains(e.relatedTarget)) poner(false, false); });
        matchMedia('(min-width: 761px)').addEventListener('change', (e) => { if (e.matches) poner(false, false); });
    }

    // Índice lateral de las páginas legales: cerrado en pantallas angostas y con la
    // sección que se está leyendo marcada.
    const indice = document.querySelector('details.doc-indice');
    if (indice) {
        if (matchMedia('(max-width: 1024px)').matches) indice.open = false;
        const enlaces = [...indice.querySelectorAll('a[href^="#"]')];
        const porId = new Map(enlaces.map((a) => [decodeURIComponent(a.hash.slice(1)), a]));
        if ('IntersectionObserver' in window) {
            const observador = new IntersectionObserver((entradas) => {
                entradas.forEach((entrada) => {
                    if (!entrada.isIntersecting) return;
                    enlaces.forEach((a) => a.removeAttribute('aria-current'));
                    porId.get(entrada.target.id)?.setAttribute('aria-current', 'true');
                });
            }, { rootMargin: '-15% 0px -75% 0px' });
            porId.forEach((_, id) => { const seccion = document.getElementById(id); if (seccion) observador.observe(seccion); });
        }
    }
})();
