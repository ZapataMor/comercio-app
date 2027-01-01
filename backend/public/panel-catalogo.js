// Catálogo del panel web: modales de producto (detalle y edición), switch de
// disponible/agotado, pestañas Productos/Servicios y listas que se llenan uno
// por uno. Los filtros y los cambios en vivo los hace panel-parcial.js.
// Mi tienda también lo usa para sus modales.
(() => {
    const csrf = () => (document.querySelector('meta[name="csrf-token"]') || {}).content || '';

    const abrir = (id, editando = false) => {
        const modal = document.getElementById(id);
        if (!modal) return;
        modal.classList.toggle('editando', editando || modal.classList.contains('modal-solo-edicion'));
        if (!modal.open) modal.showModal();
        modal.scrollTop = 0;
    };
    window.panelCatalogo = { abrir, elegirPestana: (...a) => elegirPestana(...a) };

    document.addEventListener('click', (e) => {
        const abre = e.target.closest('[data-abrir]');
        if (abre) { abrir(abre.dataset.abrir); return; }
        const pestana = e.target.closest('[data-pestana]');
        if (pestana) { elegirPestana(pestana.dataset.pestana); return; }
        const agregar = e.target.closest('[data-lista-agregar]');
        if (agregar) { agregarALista(agregar.closest('[data-lista]')); return; }
        const quitar = e.target.closest('[data-lista-quitar]');
        if (quitar) { const lista = quitar.closest('[data-lista]'); quitar.closest('li').remove(); revisarVacia(lista); return; }
        if (tocarCaracteristicas(e.target)) return;
        const modal = e.target.closest('dialog.modal');
        if (!modal) return;
        if (e.target === modal || e.target.closest('[data-cerrar]')) { modal.close(); return; }
        if (e.target.closest('[data-editar]')) { modal.classList.add('editando'); modal.scrollTop = 0; return; }
        if (e.target.closest('[data-cancelar-edicion]')) {
            if (modal.classList.contains('modal-solo-edicion')) modal.close();
            else { modal.classList.remove('editando'); modal.scrollTop = 0; }
        }
    });

    // Confirmar antes de eliminar.
    document.addEventListener('submit', (e) => {
        const mensaje = e.target.dataset.confirmar;
        if (mensaje && !confirm(mensaje)) e.preventDefault();
    });

    document.addEventListener('change', (e) => {
        // Vista previa de la imagen elegida.
        if (e.target.matches('[data-elegir-foto]')) {
            const archivo = e.target.files && e.target.files[0];
            const vista = e.target.closest('form').querySelector('[data-vista-foto]');
            if (archivo && vista) {
                const img = document.createElement('img');
                img.alt = '';
                img.src = URL.createObjectURL(archivo);
                vista.replaceChildren(img);
            }
        }
        if (e.target.matches('[data-tipo-producto]')) ajustarTipo(e.target);
        // Sabores: lo que se llena solo si el cliente los elige, y la lista nueva solo si se escoge.
        if (e.target.matches('[data-elige-sabores]')) e.target.form.querySelectorAll('[data-con-sabores]').forEach((el) => { el.hidden = !e.target.checked; });
        if (e.target.matches('[data-lista-sabores]')) e.target.form.querySelector('[data-lista-nueva]').hidden = e.target.value !== 'nueva';
        if (e.target.matches('[data-disponible]')) cambiarDisponible(e.target);
        if (e.target.matches('[data-caracteristica-tipo]')) ajustarCaracteristica(e.target);
    });

    // ------------------------------------------------ Disponible / agotado
    const pintarEstado = (tarjeta, disponible) => {
        tarjeta.classList.toggle('agotado', !disponible);
        tarjeta.querySelectorAll('[data-estado-texto]').forEach((t) => { t.textContent = disponible ? 'Disponible' : 'Agotado'; });
        const chip = tarjeta.querySelector('.producto-estado');
        if (chip) chip.classList.toggle('chip-exito', disponible);
    };
    const cambiarDisponible = async (input) => {
        const tarjeta = input.closest('[data-producto]');
        const disponible = input.checked;
        pintarEstado(tarjeta, disponible);
        input.disabled = true;
        try {
            const datos = new FormData();
            datos.append('_method', 'PATCH');
            datos.append('disponible', disponible ? '1' : '0');
            const r = await fetch(input.dataset.disponible, {
                method: 'POST', body: datos, credentials: 'same-origin',
                headers: { Accept: 'application/json', 'X-CSRF-TOKEN': csrf(), 'X-Requested-With': 'XMLHttpRequest' },
            });
            if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || 'No se pudo cambiar.');
            const json = await r.json();
            input.checked = json.disponible;
            pintarEstado(tarjeta, json.disponible);
        } catch (err) {
            input.checked = !disponible;
            pintarEstado(tarjeta, !disponible);
            alert(err.message || 'No se pudo cambiar. Revisa tu conexión.');
        } finally {
            input.disabled = false;
            // El modal del producto también debe mostrar el estado nuevo (aunque no haya conexión en vivo).
            if (window.panelParcial) window.panelParcial.refrescar('resultados');
        }
    };

    // ------------------------------------------------ Pestañas
    // nombre vacío o desconocido = la primera pestaña. Con sinHistorial (Atrás o
    // Adelante, panel-parcial.js) no se toca la dirección.
    const elegirPestana = (nombre, { sinHistorial = false } = {}) => {
        const botones = [...document.querySelectorAll('[role="tab"][data-pestana]')];
        if (!botones.length) return;
        const primera = botones[0].dataset.pestana;
        if (!botones.some((b) => b.dataset.pestana === nombre)) nombre = primera;
        botones.forEach((b) => {
            const activa = b.dataset.pestana === nombre;
            b.setAttribute('aria-selected', activa ? 'true' : 'false');
            b.tabIndex = activa ? 0 : -1;
            const panel = document.getElementById(b.getAttribute('aria-controls'));
            if (panel) panel.hidden = !activa;
        });
        document.querySelectorAll('[data-solo-pestana]').forEach((el) => { el.hidden = el.dataset.soloPestana !== nombre; });
        if (sinHistorial) return;
        const url = new URL(location.href);
        // La primera pestaña es la de siempre; las demás quedan en la dirección.
        if (nombre !== primera) url.searchParams.set('pestana', nombre); else url.searchParams.delete('pestana');
        // Se conserva el estado de la entrada (lo usa panel-parcial.js para Atrás).
        history.replaceState(history.state, '', url);
    };
    document.addEventListener('keydown', (e) => {
        const actual = e.target.closest && e.target.closest('[role="tab"]');
        if (!actual || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
        const tabs = [...actual.parentElement.querySelectorAll('[role="tab"]')];
        const siguiente = tabs[(tabs.indexOf(actual) + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
        elegirPestana(siguiente.dataset.pestana);
        siguiente.focus();
    });

    // ------------------------------------------------ Listas uno por uno
    const revisarVacia = (lista) => {
        const vacia = lista.querySelector('[data-lista-vacia]');
        if (vacia) vacia.hidden = lista.querySelectorAll('[data-lista-filas] li').length > 0;
    };
    const agregarALista = (lista) => {
        const entrada = lista.querySelector('[data-lista-entrada]');
        const texto = entrada.value.trim().replace(/\s+/g, ' ');
        if (!texto) { entrada.focus(); return; }
        const filas = lista.querySelector('[data-lista-filas]');
        const existentes = [...filas.querySelectorAll('input[type=hidden]')].map((i) => i.value.toLowerCase());
        if (existentes.includes(texto.toLowerCase())) { entrada.select(); return; }
        if (existentes.length >= Number(lista.dataset.maximo || 30)) { alert('Llegaste al máximo de ' + lista.dataset.maximo + '.'); return; }
        const fila = document.getElementById('plantilla-lista-item').content.firstElementChild.cloneNode(true);
        fila.querySelector('.lista-item-texto').textContent = texto;
        const oculto = fila.querySelector('input[type=hidden]');
        oculto.name = lista.dataset.campo + '[]';
        oculto.value = texto;
        fila.querySelector('[data-lista-quitar]').setAttribute('aria-label', 'Quitar ' + texto);
        const obligatorio = fila.querySelector('.lista-item-obligatorio');
        if (lista.hasAttribute('data-con-fijos')) {
            const casilla = obligatorio.querySelector('input');
            casilla.value = texto;
            casilla.disabled = lista.closest('form').dataset.tipo !== 'comida';
        } else {
            obligatorio.remove();
        }
        const hay = fila.querySelector('.lista-item-hay');
        if (lista.hasAttribute('data-con-hay')) hay.querySelector('input').value = texto;
        else hay.remove();
        filas.appendChild(fila);
        entrada.value = '';
        entrada.focus();
        revisarVacia(lista);
    };
    // Enter en la casilla agrega a la lista (no envía el formulario).
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-lista-entrada]')) {
            e.preventDefault();
            agregarALista(e.target.closest('[data-lista]'));
        }
    });
    // Lo escrito sin presionar «Agregar» también se guarda.
    document.addEventListener('submit', (e) => {
        if (e.defaultPrevented) return;
        e.target.querySelectorAll('[data-lista]').forEach((lista) => {
            if (lista.querySelector('[data-lista-entrada]').value.trim()) agregarALista(lista);
        });
    }, true);

    // ------------------------------------------------ Características que elige el cliente
    // Cada fila nueva lleva un número que no se repite: el servidor las ordena.
    let siguienteFila = 1000;
    const clonar = (plantilla, cambios) => {
        const caja = document.createElement('div');
        caja.innerHTML = Object.entries(cambios).reduce((html, [de, a]) => html.replaceAll(de, a), document.getElementById(plantilla).innerHTML);
        return caja.firstElementChild;
    };
    const agregarOpcion = (caracteristica) => {
        const opciones = caracteristica.querySelector('[data-opciones]');
        if (opciones.children.length >= Number(opciones.dataset.maximo)) { alert('Llegaste al máximo de ' + opciones.dataset.maximo + ' opciones.'); return; }
        const fila = clonar('plantilla-opcion', { __C__: caracteristica.dataset.caracteristica, __O__: siguienteFila++ });
        opciones.appendChild(fila);
        fila.querySelector('[data-opcion-nombre]').focus();
    };
    const tocarCaracteristicas = (tocado) => {
        const nueva = tocado.closest('[data-caracteristica-agregar]');
        if (nueva) {
            const grupo = nueva.closest('[data-caracteristicas]');
            const filas = grupo.querySelector('[data-caracteristicas-filas]');
            if (filas.children.length >= Number(grupo.dataset.maximo)) { alert('Puedes poner hasta ' + grupo.dataset.maximo + ' características.'); return true; }
            const fila = clonar('plantilla-caracteristica', { __C__: siguienteFila++ });
            filas.appendChild(fila);
            fila.querySelector('input').focus();
            return true;
        }
        const caracteristica = tocado.closest('[data-caracteristica]');
        if (!caracteristica) return false;
        if (tocado.closest('[data-caracteristica-quitar]')) { caracteristica.remove(); return true; }
        if (tocado.closest('[data-opcion-agregar]')) { agregarOpcion(caracteristica); return true; }
        const quitar = tocado.closest('[data-opcion-quitar]');
        if (quitar) { quitar.closest('[data-opcion]').remove(); return true; }
        return false;
    };
    const ajustarCaracteristica = (select) => {
        const caracteristica = select.closest('[data-caracteristica]');
        caracteristica.querySelector('[data-solo-varias]').hidden = select.value !== 'varias';
        caracteristica.querySelector('[data-con-opciones]').hidden = select.value === 'texto';
    };
    // Enter en una opción abre la siguiente (no envía el formulario).
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || !e.target.matches || !e.target.matches('[data-opcion-nombre]')) return;
        e.preventDefault();
        if (e.target.value.trim()) agregarOpcion(e.target.closest('[data-caracteristica]'));
    });

    // Los campos de comida (extras, obligatorios) y de ropa (colores) solo se
    // muestran para ese tipo, y la etiqueta de las características cambia con
    // el tipo («Ingredientes», «Tallas disponibles»...).
    const ajustarTipo = (select) => {
        const opcion = select.selectedOptions[0];
        const slug = opcion ? opcion.dataset.slug || '' : '';
        const form = select.closest('form');
        form.dataset.tipo = slug;
        form.querySelectorAll('[data-solo]').forEach((campo) => { campo.hidden = campo.dataset.solo !== slug; });
        form.querySelectorAll('.lista-item-obligatorio input').forEach((c) => { c.disabled = slug !== 'comida'; });
        const etiqueta = form.querySelector('[data-etiqueta-atributos]');
        if (etiqueta) etiqueta.textContent = (opcion && opcion.dataset.etiqueta) || 'Características';
        // Comida: lo que tarda en prepararse; lo demás: en empacarse.
        const cocina = slug === '' || slug === 'comida';
        const tiempo = form.querySelector('[data-etiqueta-tiempo]');
        if (tiempo) tiempo.textContent = cocina ? 'Tiempo de preparación' : 'Tiempo de empaque';
        const ayudaTiempo = form.querySelector('[data-ayuda-tiempo]');
        if (ayudaTiempo) ayudaTiempo.textContent = cocina ? 'Lo que tardas normalmente en prepararlo.' : 'Lo que tardas normalmente en empacarlo.';
    };
    const iniciar = (raiz) => raiz.querySelectorAll('[data-tipo-producto]').forEach(ajustarTipo);
    iniciar(document);
    document.addEventListener('parcial:cargado', (e) => iniciar(e.target));
})();
