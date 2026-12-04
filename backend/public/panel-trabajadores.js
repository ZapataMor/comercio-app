// Trabajadores del panel web: verificar el código antes de invitar, días y
// horas (atajos, activar las horas del día marcado, copiar la hora), tarea
// libre o «atender un pedido» y «Asignarle una tarea» desde un trabajador.
// Los modales, pestañas y confirmaciones los maneja panel-catalogo.js.
(() => {
    const csrf = () => (document.querySelector('meta[name="csrf-token"]') || {}).content || '';

    // ------------------------------------------------ Código del trabajador
    const verificar = async (form) => {
        const input = form.querySelector('[data-codigo]');
        const caja = form.querySelector('[data-codigo-resultado]');
        const codigo = input.value.trim();
        if (!codigo) { input.focus(); return; }
        caja.hidden = false;
        caja.className = 'codigo-resultado';
        caja.textContent = 'Buscando…';
        try {
            const datos = new FormData();
            datos.append('codigo', codigo);
            const r = await fetch(input.dataset.codigoUrl, {
                method: 'POST', body: datos, credentials: 'same-origin',
                headers: { Accept: 'application/json', 'X-CSRF-TOKEN': csrf(), 'X-Requested-With': 'XMLHttpRequest' },
            });
            const json = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(json.message || 'No se pudo verificar el código.');
            caja.replaceChildren();
            const nombre = document.createElement('strong');
            nombre.textContent = json.nombre;
            const codigoTexto = document.createElement('span');
            codigoTexto.className = 'apagado';
            codigoTexto.textContent = ' #' + json.codigo;
            caja.append(nombre, codigoTexto);
            if (json.aviso) {
                caja.classList.add('con-aviso');
                const aviso = document.createElement('p');
                aviso.textContent = json.aviso;
                caja.append(aviso);
            } else {
                caja.classList.add('encontrado');
                const ok = document.createElement('p');
                ok.textContent = 'Es esta persona. Completa sus datos y envía la invitación.';
                caja.append(ok);
            }
        } catch (err) {
            caja.classList.add('con-aviso');
            caja.textContent = err.message || 'No se pudo verificar. Revisa tu conexión.';
        }
    };

    // ------------------------------------------------ Días y horas
    const ajustarDia = (fila) => {
        const marcado = fila.querySelector('[data-dia-casilla]').checked;
        fila.classList.toggle('activo', marcado);
        fila.querySelectorAll('select').forEach((s) => { s.disabled = !marcado; });
    };
    const iniciarHorarios = (raiz) => raiz.querySelectorAll('[data-dia]').forEach(ajustarDia);

    // ------------------------------------------------ Tarea o pedido
    const ajustarTipo = (form) => {
        const elegido = form.querySelector('[data-tarea-tipo]:checked');
        const tipo = elegido ? elegido.value : 'tarea';
        form.querySelectorAll('[data-solo-tipo]').forEach((el) => { el.hidden = el.dataset.soloTipo !== tipo; });
        const titulo = form.querySelector('[data-tarea-titulo]');
        if (titulo) {
            titulo.required = tipo === 'tarea';
            titulo.placeholder = tipo === 'tarea' ? titulo.dataset.placeholderTarea : titulo.dataset.placeholderPedido;
        }
        const pedido = form.querySelector('select[name=pedido_id]');
        if (pedido) pedido.required = tipo === 'pedido';
    };
    const iniciarTareas = (raiz) => raiz.querySelectorAll('[data-tarea-form]').forEach(ajustarTipo);

    document.addEventListener('click', (e) => {
        if (e.target.closest('[data-verificar-codigo]')) { verificar(e.target.closest('form')); return; }

        const atajo = e.target.closest('[data-atajo]');
        if (atajo) {
            const dias = atajo.dataset.atajo ? atajo.dataset.atajo.split(',') : [];
            atajo.closest('[data-horario]').querySelectorAll('[data-dia]').forEach((fila) => {
                const casilla = fila.querySelector('[data-dia-casilla]');
                casilla.checked = dias.includes(casilla.value);
                ajustarDia(fila);
            });
            return;
        }

        const copiar = e.target.closest('[data-copiar-horario]');
        if (copiar) {
            const filas = [...copiar.closest('[data-horario]').querySelectorAll('[data-dia]')]
                .filter((f) => f.querySelector('[data-dia-casilla]').checked);
            const modelo = filas.find((f) => f.querySelector('select').value);
            if (!modelo) { alert('Primero marca un día y ponle la hora de entrada y de salida.'); return; }
            const [entrada, salida] = [...modelo.querySelectorAll('select')].map((s) => s.value);
            filas.forEach((f) => { const [a, b] = f.querySelectorAll('select'); a.value = entrada; b.value = salida; });
            return;
        }

        // «Agregar» o «Corregir» una llegada: llena el formulario con el trabajador, el día y las horas.
        const corregir = e.target.closest('[data-corregir]');
        if (corregir) {
            const form = document.querySelector('[data-corregir-form]');
            if (form) {
                let datos = {};
                try { datos = JSON.parse(corregir.dataset.corregir); } catch { /* sin datos: formulario vacío */ }
                form.reset();
                form.querySelectorAll('.campo-error').forEach((el) => el.remove());
                if (datos.user_id) form.elements.user_id.value = String(datos.user_id);
                if (datos.fecha) form.elements.fecha.value = datos.fecha;
                form.elements.entrada.value = datos.entrada || '';
                form.elements.salida.value = datos.salida || '';
                form.elements.motivo.value = '';
                const titulo = document.querySelector('[data-corregir-titulo]');
                if (titulo) {
                    titulo.textContent = (datos.nuevo === false ? 'Corregir la llegada' : 'Agregar una llegada') + (datos.nombre ? ' de ' + datos.nombre : '');
                }
            }
        }

        // «Registrar novedad»: deja elegido el trabajador y los días.
        const novedad = e.target.closest('[data-novedad]');
        if (novedad) {
            const form = document.querySelector('[data-novedad-form]');
            if (form) {
                let datos = {};
                try { datos = JSON.parse(novedad.dataset.novedad); } catch { /* sin datos: formulario vacío */ }
                form.reset();
                if (datos.user_id) form.elements.user_id.value = String(datos.user_id);
                if (datos.desde) form.elements.desde.value = datos.desde;
                form.elements.hasta.value = datos.hasta && datos.hasta !== datos.desde ? datos.hasta : '';
                form.elements.nota.value = '';
            }
        }

        // «+ Asignarle una tarea» desde el modal de un trabajador: lo deja elegido.
        const para = e.target.closest('[data-para]');
        if (para) {
            const select = document.querySelector('#tarea-nueva [data-tarea-trabajador]');
            if (select) select.value = para.dataset.para;
        }
    });

    document.addEventListener('change', (e) => {
        if (e.target.matches('[data-dia-casilla]')) ajustarDia(e.target.closest('[data-dia]'));
        if (e.target.matches('[data-tarea-tipo]')) ajustarTipo(e.target.closest('form'));
        if (e.target.matches('[data-codigo]')) {
            const caja = e.target.closest('form').querySelector('[data-codigo-resultado]');
            if (caja) caja.hidden = true;
        }
    });

    // Enter en el código verifica en vez de enviar el formulario.
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-codigo]')) {
            e.preventDefault();
            verificar(e.target.closest('form'));
        }
    });

    // Las listas cambian sin recargar con panel-parcial.js: Trabajadores y
    // Tareas con sus filtros [data-parcial-filtros], y Llegadas y Días
    // trabajados con sus enlaces [data-parcial-nav] y su filtro de sede
    // [data-parcial-form]. Los indicadores son la zona «resumen».

    // ------------------------------------------------ Aviso cuando alguien no llega
    // Los chips de minutos se guardan al tocarlos, sin recargar.
    document.addEventListener('click', async (e) => {
        const opcion = e.target.closest('[data-aviso-form] button[name="minutos"]');
        if (!opcion) return;
        e.preventDefault();
        const form = opcion.closest('form');
        const estado = form.querySelector('[data-aviso-estado]');
        const datos = new FormData(form);
        datos.set('minutos', opcion.value);
        form.querySelectorAll('button[name="minutos"]').forEach((b) => b.setAttribute('aria-pressed', b === opcion ? 'true' : 'false'));
        try {
            const r = await fetch(form.action, {
                method: 'POST', body: datos, credentials: 'same-origin',
                headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
            });
            const json = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(json.message || 'No se pudo guardar.');
            if (estado) estado.textContent = json.message || 'Guardado.';
            // Lo precargado (otros días) ya no muestra el aviso nuevo.
            if (window.panelParcial) window.panelParcial.olvidar();
        } catch (err) {
            if (estado) estado.textContent = (err && err.message) || 'No se pudo guardar. Revisa tu conexión.';
        }
    });

    iniciarHorarios(document);
    iniciarTareas(document);
    // Las fichas y las tareas llegan sin recargar (panel-parcial.js): sus
    // formularios de edición se preparan igual que al abrir la página.
    document.addEventListener('parcial:cargado', (e) => { iniciarHorarios(e.target); iniciarTareas(e.target); });
})();
