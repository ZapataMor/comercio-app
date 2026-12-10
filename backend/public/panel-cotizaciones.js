// Formulario de cotización (Pedidos a la medida): agregar y quitar líneas y
// sumar el total mientras se escribe. El total que vale es el que calcula el
// servidor (App\Gestion\Cotizaciones::total); este es solo para ver.
(() => {
    const plata = (n) => '$ ' + Math.round(n).toLocaleString('es-CO');
    const numero = (texto) => {
        const limpio = String(texto || '').trim().replace(/\s/g, '');
        if (!limpio) return 0;
        // 1,5 o 1.5 -> 1.5 (la cantidad); el precio llega con puntos de miles.
        return Number(limpio.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) || 0;
    };

    const sumar = (form) => {
        let total = 0;
        form.querySelectorAll('[data-linea]').forEach((fila) => {
            const cantidad = numero(fila.querySelector('[data-linea-cantidad]').value);
            const precio = Number(String(fila.querySelector('[data-linea-precio]').value).replace(/\D/g, '')) || 0;
            const subtotal = cantidad * precio;
            total += Math.round(subtotal);
            fila.querySelector('[data-linea-subtotal]').textContent = precio ? plata(subtotal) : '—';
        });
        const caja = form.querySelector('[data-cotizacion-total]');
        if (caja) caja.textContent = plata(total);
    };

    let siguiente = 1000;
    document.addEventListener('click', (e) => {
        const agregar = e.target.closest('[data-linea-agregar]');
        if (agregar) {
            const form = agregar.closest('[data-cotizacion-form]');
            const cuerpo = form.querySelector('[data-lineas]');
            if (cuerpo.querySelectorAll('[data-linea]').length >= Number(cuerpo.dataset.maximo || 30)) {
                alert('Llegaste al máximo de ' + cuerpo.dataset.maximo + ' líneas.');
                return;
            }
            const plantilla = document.getElementById('plantilla-linea');
            const html = plantilla.innerHTML.replace(/__i__/g, String(siguiente++));
            cuerpo.insertAdjacentHTML('beforeend', html);
            cuerpo.lastElementChild.querySelector('input').focus();
            sumar(form);
            return;
        }
        const quitar = e.target.closest('[data-linea-quitar]');
        if (quitar) {
            const form = quitar.closest('[data-cotizacion-form]');
            const filas = form.querySelectorAll('[data-linea]');
            if (filas.length > 1) quitar.closest('[data-linea]').remove();
            else quitar.closest('[data-linea]').querySelectorAll('input').forEach((i) => { i.value = i.matches('[data-linea-cantidad]') ? '1' : ''; });
            sumar(form);
        }
    });

    document.addEventListener('input', (e) => {
        const form = e.target.closest && e.target.closest('[data-cotizacion-form]');
        if (!form) return;
        // El precio se ve con puntos de miles mientras se escribe.
        if (e.target.matches('[data-linea-precio]')) {
            const digitos = e.target.value.replace(/\D/g, '');
            e.target.value = digitos ? Number(digitos).toLocaleString('es-CO') : '';
        }
        sumar(form);
    });

    // El menú «Más» de cada tarjeta: uno abierto a la vez y se cierra al tocar fuera o con Esc.
    document.addEventListener('click', (e) => {
        document.querySelectorAll('details.cot-mas[open]').forEach((d) => {
            // «Editar» abre el modal: el menú se cierra también.
            if (!d.contains(e.target) || e.target.closest('[data-abrir]')) d.open = false;
        });
    });
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const abierto = document.querySelector('details.cot-mas[open]');
        if (abierto) { abierto.open = false; abierto.querySelector('summary').focus(); }
    });

    // El menú «⋯» flota sobre la página: si abre hacia abajo y se pasa del
    // final, alarga el scroll más allá del marco y el menú lateral (sticky)
    // queda cortado. Si no cabe abajo dentro de la página, abre hacia arriba.
    const ubicarMenu = (detalles) => {
        const menu = detalles.querySelector('.cot-menu');
        const marco = document.querySelector('.panel-marco') || document.body;
        if (!menu) return;
        menu.classList.remove('cot-menu-arriba');
        const boton = detalles.querySelector('summary').getBoundingClientRect();
        const alto = menu.getBoundingClientRect().height;
        const finPagina = marco.getBoundingClientRect().bottom;
        const inicioPagina = marco.getBoundingClientRect().top;
        const cabeAbajo = boton.bottom + 6 + alto <= finPagina - 8;
        const cabeArriba = boton.top - 6 - alto >= inicioPagina + 8;
        if (!cabeAbajo && cabeArriba) {
            menu.classList.add('cot-menu-arriba');
        } else if (!cabeAbajo) {
            // No cabe en ningún lado (página corta): el marco crece mientras esté abierto.
            marco.style.minHeight = Math.ceil(boton.bottom + 6 + alto + 16 - inicioPagina) + 'px';
        }
    };
    // El clic abre el menú y lo ubica en el mismo paso, antes de que el
    // navegador pinte: así nunca se alcanza a ver hacia abajo y luego saltar.
    // (El evento «toggle» llega después de pintar y dejaba ese parpadeo.)
    document.addEventListener('click', (e) => {
        const resumen = e.target.closest && e.target.closest('details.cot-mas > summary');
        if (!resumen) return;
        e.preventDefault();
        const detalles = resumen.parentElement;
        if (detalles.open) { detalles.open = false; return; }
        document.querySelectorAll('details.cot-mas[open]').forEach((d) => { d.open = false; });
        detalles.open = true;
        ubicarMenu(detalles);
    }, true);
    // Al cerrarse el último menú, el marco vuelve a su alto normal.
    document.addEventListener('toggle', (e) => {
        if (e.target.matches && e.target.matches('details.cot-mas') && !e.target.open && !document.querySelector('details.cot-mas[open]')) {
            (document.querySelector('.panel-marco') || document.body).style.minHeight = '';
        }
    }, true);

    const todos = () => document.querySelectorAll('[data-cotizacion-form]').forEach(sumar);
    todos();
    // Al refrescarse la lista (filtros o en vivo) llegan formularios nuevos. Se
    // mira solo la caja (sin subtree): los subtotales que se escriben no la disparan.
    const lista = document.querySelector('[data-parcial="resultados"]');
    if (lista) new MutationObserver(todos).observe(lista, { childList: true });
})();
