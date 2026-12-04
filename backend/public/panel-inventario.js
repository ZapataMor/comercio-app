// Inventario del panel web: filas de características (agregar, quitar,
// atajos y valores sugeridos según el nombre), unidad que se ve junto a las
// cantidades y el formulario de entrada / salida / conteo.
// Los modales, la vista previa de la foto y las confirmaciones los maneja
// panel-catalogo.js.
(() => {
    // Se leen cada vez: al cambiar de pestaña sin recargar llega otra lista.
    const listas = () => {
        try { return JSON.parse((document.getElementById('inv-listas-valores') || {}).textContent || '{}'); } catch (_) { return {}; }
    };

    // ------------------------------------------------ Características
    // Los nombres de los campos se rehacen en orden antes de enviar, así las
    // filas nuevas o quitadas no dejan huecos.
    const renumerar = (caja) => {
        const campo = caja.dataset.campo || 'caracteristicas';
        caja.querySelectorAll('.caracteristica-fila').forEach((fila, i) => {
            fila.querySelector('[data-car-nombre]').name = `${campo}[${i}][nombre]`;
            fila.querySelector('[data-car-valor]').name = `${campo}[${i}][valor]`;
        });
    };
    const sugerirValores = (nombreInput) => {
        const valor = nombreInput.closest('.caracteristica-fila').querySelector('[data-car-valor]');
        const lista = listas()[nombreInput.value.trim().toLowerCase()];
        if (lista) valor.setAttribute('list', lista); else valor.removeAttribute('list');
    };
    const agregar = (caja, nombre) => {
        const filas = [...caja.querySelectorAll('.caracteristica-fila')];
        if (nombre) {
            // Si ya está, solo se lleva al valor.
            const ya = filas.find((f) => f.querySelector('[data-car-nombre]').value.trim().toLowerCase() === nombre.toLowerCase());
            if (ya) { ya.querySelector('[data-car-valor]').focus(); return; }
        }
        let fila = filas.find((f) => !f.querySelector('[data-car-nombre]').value.trim() && !f.querySelector('[data-car-valor]').value.trim());
        if (!fila) {
            if (filas.length >= 20) { alert('Llegaste al máximo de 20 características.'); return; }
            fila = document.getElementById('plantilla-caracteristica').content.firstElementChild.cloneNode(true);
            caja.querySelector('[data-car-filas]').appendChild(fila);
            renumerar(caja);
        }
        const nombreInput = fila.querySelector('[data-car-nombre]');
        if (nombre) {
            nombreInput.value = nombre;
            sugerirValores(nombreInput);
            fila.querySelector('[data-car-valor]').focus();
        } else {
            nombreInput.focus();
        }
    };

    document.addEventListener('click', (e) => {
        const boton = e.target.closest('[data-car-agregar]');
        if (boton) { agregar(boton.closest('[data-caracteristicas]'), boton.dataset.carAgregar); return; }
        const quitar = e.target.closest('[data-car-quitar]');
        if (quitar) {
            const caja = quitar.closest('[data-caracteristicas]');
            const fila = quitar.closest('.caracteristica-fila');
            // La última fila se vacía en vez de desaparecer.
            if (caja.querySelectorAll('.caracteristica-fila').length > 1) fila.remove();
            else fila.querySelectorAll('input').forEach((i) => { i.value = ''; });
            renumerar(caja);
        }
    });
    document.addEventListener('input', (e) => {
        if (e.target.matches('[data-car-nombre]')) sugerirValores(e.target);
    });
    // Enter en una característica pasa al valor o abre otra fila (no envía).
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || !e.target.matches || !e.target.matches('[data-car-nombre],[data-car-valor]')) return;
        e.preventDefault();
        const fila = e.target.closest('.caracteristica-fila');
        if (e.target.matches('[data-car-nombre]')) fila.querySelector('[data-car-valor]').focus();
        else agregar(fila.closest('[data-caracteristicas]'), '');
    });
    document.addEventListener('submit', (e) => {
        const caja = e.target.querySelector && e.target.querySelector('[data-caracteristicas]');
        if (caja) renumerar(caja);
    }, true);

    // Hoja de vida: dar de baja no se deshace, así que se confirma antes de enviar.
    document.addEventListener('submit', (e) => {
        const form = e.target;
        if (!form.matches || !form.matches('[data-confirmar-baja]')) return;
        const baja = form.querySelector('input[name="estado"][value="baja"]');
        if (baja && baja.checked && !confirm(form.dataset.confirmarBaja)) e.preventDefault();
    });

    // Hoja de vida: el botón de arriba de una etapa («+ Anotar mantenimiento»,
    // «Editar datos») abre su formulario (y cierra el otro de la misma etapa)
    // y lleva el foco al primer campo; «Cancelar» lo cierra. Así la etapa se
    // lee tranquila y no hay dos botones para lo mismo.
    document.addEventListener('click', (e) => {
        const cerrar = e.target.closest && e.target.closest('[data-herr-cerrar]');
        if (cerrar) {
            const caja = cerrar.closest('details');
            if (caja) { caja.querySelector('form').reset(); caja.open = false; }
            return;
        }
        const boton = e.target.closest && e.target.closest('[data-herr-abrir]');
        if (!boton) return;
        const caja = document.getElementById(boton.dataset.herrAbrir);
        if (!caja) return;
        if (caja.open) { caja.open = false; return; }
        const etapa = caja.closest('.herr-etapa');
        if (etapa) etapa.querySelectorAll('details.herr-accion[open]').forEach((d) => { d.open = false; });
        caja.open = true;
        caja.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        const campo = caja.querySelector('textarea, input:not([type="hidden"]):not([type="radio"]), select');
        if (campo) campo.focus({ preventScroll: true });
    });

    // ------------------------------------------------ Hoja de vida en su modal
    // Al tocar PUL-01 en el modal de la Pulidora, su hoja de vida se abre
    // encima, del mismo tamaño (el de la Pulidora queda abierto pero no se ve).
    // «‹ Pulidora» vuelve a él; ✕, Esc o tocar afuera cierran los dos. La
    // dirección lleva ?herramienta= mientras está abierta: se puede recargar o
    // compartir, y los formularios vuelven a ella.
    const hoja = () => document.getElementById('herramienta-hoja');
    const dirHoja = (id) => {
        const u = new URL(location.href);
        u.searchParams.delete('pestana');
        if (id) u.searchParams.set('herramienta', id); else u.searchParams.delete('herramienta');
        return u;
    };
    const abrirHoja = (id, debajo) => {
        const d = hoja();
        if (!d || !window.panelParcial) return false;
        const zona = d.querySelector('[data-parcial="hoja"]');
        // Si era otra herramienta, no se ve la anterior mientras llega esta.
        if (zona.dataset.herramienta !== String(id)) zona.innerHTML = '<div class="hoja-cargando" aria-hidden="true"></div>';
        zona.dataset.herramienta = String(id);
        if (debajo && debajo.open) { debajo.classList.add('modal-tapado'); d.classList.add('modal-encima'); d.dataset.debajo = debajo.id; }
        if (!d.open) d.showModal();
        d.scrollTop = 0;
        const url = dirHoja(id);
        history.replaceState(history.state, '', url);
        window.panelParcial.mostrar('hoja', url.toString());
        return true;
    };
    document.addEventListener('click', (e) => {
        const a = e.target.closest && e.target.closest('a[data-hoja]');
        if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
        if (abrirHoja(a.dataset.hoja, a.closest('dialog'))) e.preventDefault();
    });
    // Se pide antes de tocarla: al pasar el mouse ya está lista.
    const precargarHoja = (e) => {
        const a = e.target.closest && e.target.closest('a[data-hoja]');
        if (a && window.panelParcial && window.panelParcial.precargar) window.panelParcial.precargar('hoja', dirHoja(a.dataset.hoja).toString());
    };
    document.addEventListener('mouseover', precargarHoja);
    document.addEventListener('focusin', precargarHoja);
    // Deja la hoja cerrada y la dirección sin ?herramienta=. Con «volver» el
    // modal del tipo se vuelve a ver; si no (✕, Esc, afuera), se cierra también.
    const soltarHoja = (d, volver) => {
        const debajo = d.dataset.debajo && document.getElementById(d.dataset.debajo);
        d.classList.remove('modal-encima');
        delete d.dataset.debajo;
        if (debajo) {
            debajo.classList.remove('modal-tapado');
            if (!volver && debajo.open) debajo.close();
        }
        history.replaceState(history.state, '', dirHoja(null));
    };
    document.addEventListener('click', (e) => {
        const volver = e.target.closest && e.target.closest('[data-hoja-volver]');
        if (!volver) return;
        const d = hoja();
        const tipo = document.getElementById(volver.dataset.hojaVolver);
        soltarHoja(d, true);
        d.close();
        // Si se llegó directo (recargando), el modal del tipo no estaba abierto: se abre.
        if (tipo && !tipo.open && window.panelCatalogo) window.panelCatalogo.abrir(tipo.id);
    });
    // «close» llega un momento después de cerrar: si ya se abrió otra, no se toca nada.
    document.addEventListener('close', (e) => {
        const d = e.target;
        if (d && d.id === 'herramienta-hoja' && !d.open) soltarHoja(d, false);
    }, true);
    // Llegó con ?herramienta= (recargó o volvió de un formulario): se abre sobre el modal de su tipo.
    const abrirAlCargar = () => {
        const d = hoja();
        if (!d || d.open || !d.hasAttribute('data-hoja-abierta')) return;
        d.removeAttribute('data-hoja-abierta');
        const volver = d.querySelector('[data-hoja-volver]');
        const tipo = volver && document.getElementById(volver.dataset.hojaVolver);
        if (tipo && window.panelCatalogo) window.panelCatalogo.abrir(tipo.id);
        const zona = d.querySelector('[data-parcial="hoja"]');
        const id = new URL(location.href).searchParams.get('herramienta');
        if (id) zona.dataset.herramienta = id;
        if (tipo && tipo.open) { tipo.classList.add('modal-tapado'); d.classList.add('modal-encima'); d.dataset.debajo = tipo.id; }
        d.showModal();
        const pestana = d.querySelector('.herr-pestanas [aria-selected="true"]');
        if (pestana) verPestana(pestana);
        const abierto = d.querySelector('details.herr-accion[open]');
        if (abierto) abierto.scrollIntoView({ block: 'nearest' });
    };

    // ------------------------------------------------ Unidad junto a las cantidades
    const ajustarUnidad = (select) => {
        const plural = (select.selectedOptions[0] || {}).dataset?.plural || '';
        select.closest('form').querySelectorAll('[data-unidad-texto]').forEach((t) => { t.textContent = plural; });
    };

    // ------------------------------------------------ Entrada / salida / conteo
    const TEXTOS = {
        entrada: ['¿Cuánto entró?', 'Se suma a lo que hay.', 'Registrar entrada', 'Compra al proveedor, devolución…'],
        salida: ['¿Cuánto salió?', 'Se resta de lo que hay.', 'Registrar salida', 'Trabajo de la puerta, venta, daño…'],
        ajuste: ['¿Cuánto hay contado?', 'La existencia pasa a ser lo que contaste.', 'Guardar conteo', 'Conteo del sábado…'],
    };
    const ajustarMovimiento = (form) => {
        const tipo = (form.querySelector('input[name=tipo]:checked') || {}).value || 'entrada';
        const [etiqueta, ayuda, boton, nota] = TEXTOS[tipo];
        form.dataset.tipo = tipo;
        form.querySelector('[data-movimiento-etiqueta]').textContent = etiqueta;
        form.querySelector('[data-movimiento-ayuda]').textContent = ayuda;
        form.querySelector('[data-movimiento-boton]').textContent = boton;
        form.querySelector('[data-movimiento-nota]').placeholder = nota;
    };

    document.addEventListener('change', (e) => {
        if (e.target.matches('select[data-unidad]')) ajustarUnidad(e.target);
        if (e.target.matches('[data-movimiento] input[name=tipo]')) ajustarMovimiento(e.target.closest('form'));
    });

    // ------------------------------------------------ «−» en la tarjeta: se usó uno
    const csrf = () => (document.querySelector('meta[name="csrf-token"]') || {}).content || '';
    const usar = async (boton) => {
        const tarjeta = boton.closest('[data-articulo]');
        boton.disabled = true;
        try {
            const datos = new FormData();
            datos.append('tipo', 'salida');
            datos.append('cantidad', '1');
            datos.append('nota', 'Se usó (desde la tarjeta)');
            const r = await fetch(boton.dataset.usar, {
                method: 'POST', body: datos, credentials: 'same-origin',
                headers: { Accept: 'application/json', 'X-CSRF-TOKEN': csrf(), 'X-Requested-With': 'XMLHttpRequest' },
            });
            const json = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(json.message || 'No se pudo descontar.');
            tarjeta.querySelector('[data-cantidad]').textContent = json.numero;
            tarjeta.querySelector('[data-unidad]').textContent = json.unidad;
            tarjeta.classList.remove('articulo-ok', 'articulo-bajo', 'articulo-agotado');
            tarjeta.classList.add('articulo-' + json.estado);
            const chip = tarjeta.querySelector('[data-estado]');
            chip.hidden = json.estado === 'ok';
            chip.textContent = json.estado_texto;
            chip.classList.toggle('chip-peligro', json.estado === 'agotado');
            chip.classList.toggle('chip-aviso', json.estado === 'bajo');
            const modal = document.querySelector('[data-existencia-modal="' + tarjeta.dataset.articulo + '"]');
            if (modal) {
                modal.querySelector('strong').textContent = json.numero;
                modal.querySelector('span').textContent = json.unidad;
            }
            boton.disabled = json.cantidad < 1;
            tarjeta.classList.remove('recien-usado');
            void tarjeta.offsetWidth; // reinicia la animación
            tarjeta.classList.add('recien-usado');
        } catch (err) {
            boton.disabled = false;
            alert(err.message || 'No se pudo descontar. Revisa tu conexión.');
        }
    };
    document.addEventListener('click', (e) => {
        const boton = e.target.closest('[data-usar]');
        if (boton) usar(boton);
    });

    // Al entrar y cada vez que la lista llega de nuevo (filtros, páginas o en
    // vivo con panel-parcial.js): los modales nuevos quedan listos.
    // (Solo los <select>: las tarjetas también tienen un <span data-unidad>.)
    // Hoja de vida en el celular: las etapas no caben, así que la elegida
    // (al entrar con ?pestana= o al tocarla medio tapada) se trae a la vista.
    const verPestana = (tab) => {
        const fila = tab && tab.closest('.herr-pestanas');
        if (!fila || fila.scrollWidth <= fila.clientWidth) return;
        const izquierda = tab.offsetLeft - fila.offsetLeft;
        if (izquierda < fila.scrollLeft || izquierda + tab.offsetWidth > fila.scrollLeft + fila.clientWidth) {
            fila.scrollLeft = izquierda - (fila.clientWidth - tab.offsetWidth) / 2;
        }
    };
    document.addEventListener('click', (e) => {
        const tab = e.target.closest && e.target.closest('.herr-pestanas [role="tab"]');
        if (tab) verPestana(tab);
    });
    abrirAlCargar();

    const iniciar = (raiz) => {
        raiz.querySelectorAll('select[data-unidad]').forEach(ajustarUnidad);
        raiz.querySelectorAll('[data-movimiento]').forEach(ajustarMovimiento);
        raiz.querySelectorAll('[data-car-nombre]').forEach(sugerirValores);
    };
    iniciar(document);
    document.addEventListener('parcial:cargado', (e) => iniciar(e.target));
})();
