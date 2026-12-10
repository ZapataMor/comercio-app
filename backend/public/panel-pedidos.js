// Pedidos del panel web: el calendario para ver un día. Se mueve por meses,
// marca los días con pedidos y al tocar un día filtra de una vez (sin recargar:
// el formulario lo envía panel-parcial.js). Los días futuros no se eligen.
//
// El día elegido vive en <input type="hidden" name="dia" data-parcial-campo>:
// panel-parcial.js lo trata como un filtro más (dirección, Atrás/Adelante,
// «Quitar filtros») y avisa con «parcial:sincronizado» cuando lo cambia; aquí
// solo se pinta lo que diga ese campo.
(() => {
    const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const dos = (n) => String(n).padStart(2, '0');

    document.querySelectorAll('[data-calendario]').forEach((caja) => {
        const boton = caja.querySelector('[data-calendario-boton]');
        const texto = caja.querySelector('[data-calendario-texto]');
        const panel = caja.querySelector('[data-calendario-panel]');
        const rejilla = caja.querySelector('[data-calendario-dias]');
        const quitar = caja.querySelector('[data-calendario-quitar]');
        const input = caja.querySelector('input[name=dia]');
        const hoy = caja.dataset.hoy;
        let anio = 0;
        let mes = 0;

        // Los días con pedidos llegan con cada lista (data-actualiza en el pedazo):
        // se leen al pintar para que un pedido nuevo también quede marcado.
        const dias = () => {
            try { return JSON.parse(caja.querySelector('[data-actualizado="dias-con-pedidos"]').textContent || '{}') || {}; } catch (_) { return {}; }
        };
        const elegido = () => input.value;

        // El botón dice el día elegido igual que el servidor: «2 dic. 2026».
        const actualizar = () => {
            const f = elegido();
            if (f) {
                const [a, m, d] = f.split('-').map(Number);
                texto.textContent = d + ' ' + MESES[m - 1].slice(0, 3) + '. ' + a;
            } else texto.textContent = 'Elegir día';
            boton.classList.toggle('activo', !!f);
            quitar.hidden = !f;
        };

        const pintar = () => {
            const marcados = dias();
            const sel = elegido();
            caja.querySelector('[data-calendario-titulo]').textContent = MESES[mes][0].toUpperCase() + MESES[mes].slice(1) + ' ' + anio;
            const primero = (new Date(anio, mes, 1).getDay() + 6) % 7; // lunes = 0
            const total = new Date(anio, mes + 1, 0).getDate();
            const celdas = [];
            for (let i = 0; i < primero; i++) celdas.push('<span></span>');
            for (let d = 1; d <= total; d++) {
                const f = anio + '-' + dos(mes + 1) + '-' + dos(d);
                const n = marcados[f] || 0;
                const clases = ['calendario-dia', f === hoy ? 'hoy' : '', f === sel ? 'elegido' : '', n ? 'con-pedidos' : ''].join(' ');
                const etiqueta = d + ' de ' + MESES[mes] + (n ? ', ' + n + (n === 1 ? ' pedido' : ' pedidos') : '');
                celdas.push('<button type="button" class="' + clases + '" data-fecha="' + f + '" aria-label="' + etiqueta + '"'
                    + (f > hoy ? ' disabled' : '') + (f === sel ? ' aria-current="date"' : '') + '>' + d + '</button>');
            }
            rejilla.innerHTML = celdas.join('');
            const [ha, hm] = hoy.split('-').map(Number);
            caja.querySelector('[data-mes="1"]').disabled = anio > ha || (anio === ha && mes >= hm - 1);
        };
        const abrir = () => {
            // Abre en el mes del día elegido (o el de hoy).
            const base = (elegido() || hoy).split('-').map(Number);
            anio = base[0];
            mes = base[1] - 1;
            pintar();
            panel.hidden = false;
            // Que no se salga de la pantalla (en celular el botón queda a la derecha).
            panel.style.left = '0px';
            const r = panel.getBoundingClientRect();
            const sobra = r.right - (document.documentElement.clientWidth - 16);
            if (sobra > 0) panel.style.left = Math.max(-sobra, 16 - r.left) + 'px';
            boton.setAttribute('aria-expanded', 'true');
            (rejilla.querySelector('.elegido') || rejilla.querySelector('.hoy') || rejilla.querySelector('button:not([disabled])'))?.focus();
        };
        const cerrar = (devolverFoco) => {
            panel.hidden = true;
            boton.setAttribute('aria-expanded', 'false');
            if (devolverFoco) boton.focus();
        };
        // requestSubmit pasa por el «submit» del formulario: con JS lo toma
        // panel-parcial.js (solo cambia la lista); sin él, se navega normal.
        const elegir = (fecha) => {
            if (fecha === elegido()) { cerrar(true); return; }
            input.value = fecha;
            actualizar();
            cerrar(true);
            input.form.requestSubmit();
        };

        boton.addEventListener('click', () => (panel.hidden ? abrir() : cerrar(false)));
        panel.addEventListener('click', (e) => {
            const flecha = e.target.closest('[data-mes]');
            if (flecha) {
                mes += Number(flecha.dataset.mes);
                if (mes < 0) { mes = 11; anio--; }
                if (mes > 11) { mes = 0; anio++; }
                pintar();
                return;
            }
            const dia = e.target.closest('[data-fecha]');
            if (dia && !dia.disabled) { elegir(dia.dataset.fecha); return; }
            if (e.target.closest('[data-calendario-hoy]')) { elegir(hoy); return; }
            if (e.target.closest('[data-calendario-quitar]')) { elegir(''); }
        });
        // Flechas del teclado para moverse entre días.
        rejilla.addEventListener('keydown', (e) => {
            const salto = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
            if (!salto || !e.target.dataset.fecha) return;
            e.preventDefault();
            const botones = [...rejilla.querySelectorAll('[data-fecha]')];
            const destino = botones[botones.indexOf(e.target) + salto];
            if (destino && !destino.disabled) destino.focus();
        });
        document.addEventListener('click', (e) => { if (!panel.hidden && !caja.contains(e.target)) cerrar(false); });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) cerrar(true); });

        // Atrás/Adelante o «Quitar filtros» cambiaron el día: el botón lo muestra.
        input.form.addEventListener('parcial:sincronizado', actualizar);
        // Llegó una lista nueva (con los días marcados al día): si está abierto, se repinta.
        document.addEventListener('parcial:cargado', () => { if (!panel.hidden) pintar(); });
    });
})();

// «Descargar Excel»: lleva los filtros que se ven en este momento (estado, día
// y búsqueda), aunque se hayan cambiado sin recargar la página.
document.addEventListener('click', (e) => {
    const enlace = e.target.closest && e.target.closest('a[data-exportar-pedidos]');
    const form = document.getElementById('filtros-pedidos');
    if (!enlace || !form) return;
    const url = new URL(enlace.href, location.href);
    url.search = '';
    new FormData(form).forEach((valor, campo) => {
        if (['estado', 'dia', 'buscar'].includes(campo) && String(valor).trim() !== '') url.searchParams.set(campo, valor);
    });
    enlace.href = url.toString();
});
