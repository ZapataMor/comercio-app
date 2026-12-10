// Pre-registro (temporal) de /pre-registro: formulario por pasos.
// 1) Datos de la persona y su casa en el mapa; 2) elección del recorrido.
// 2) Qué ofrece el negocio  3) Datos del negocio con su propio mapa
// 4) Hasta 5 productos y 5 servicios  5) Propiedades, cada una con su mapa.
// Se envía todo junto al final (fetch + FormData); los errores del servidor
// llevan al paso donde está el campo.
(() => {
    const form = document.getElementById('pre-registro');
    if (!form) return;

    const MAICAO = [11.378, -72.24];
    const MAX_FOTO = 6 * 1024 * 1024;
    const MAX_ENVIO = 15 * 1024 * 1024;
    const $ = (sel, raiz = form) => raiz.querySelector(sel);
    const $$ = (sel, raiz = form) => [...raiz.querySelectorAll(sel)];

    const pasos = Object.fromEntries($$('[data-paso]').map((s) => [s.dataset.paso, s]));
    const btnSiguiente = $('[data-siguiente]');
    const btnAtras = $('[data-atras]');
    const acciones = $('[data-acciones]');
    const progreso = $('[data-progreso]');
    const errorGeneral = $('[data-error-general]');
    const estado = {tieneNegocio: false, tienePropiedad: false, oferta: '', actual: 'cliente', enviado: false, enviando: false, tocado: false};
    const fotos = new Map(); // input de archivo → foto reducida (Blob)

    // ---------- Recorrido y botones ----------

    const ofreceProductos = () => estado.oferta === 'productos' || estado.oferta === 'ambos';
    const ofreceServicios = () => estado.oferta === 'servicios' || estado.oferta === 'ambos';
    const nombreCatalogo = () => ({productos: 'Tus productos', servicios: 'Tus servicios'}[estado.oferta] || 'Productos y servicios');

    function recorrido() {
        const r = ['cliente', 'oferta'];
        if (estado.tieneNegocio) r.push('negocio', 'catalogo');
        if (estado.tienePropiedad) r.push('propiedades');
        return r;
    }

    const siguienteDe = (paso) => {
        const r = recorrido();
        return r[r.indexOf(paso) + 1];
    };

    function textoSiguiente() {
        const sig = siguienteDe(estado.actual);
        if (!sig) return 'Finalizar pre-registro';
        return {
            oferta: 'Continuar',
            negocio: 'Continuar',
            catalogo: 'Continúa con ' + nombreCatalogo().toLowerCase(),
            propiedades: 'Continúa con tu propiedad',
        }[sig];
    }

    function pintarAcciones() {
        const r = recorrido();
        const i = r.indexOf(estado.actual);
        acciones.hidden = estado.actual === 'listo';
        btnAtras.hidden = i <= 0;
        let visible = true;
        if (estado.actual === 'oferta') visible = estado.oferta !== '';
        btnSiguiente.hidden = !visible;
        btnSiguiente.textContent = textoSiguiente();
        btnSiguiente.classList.toggle('boton-acento', !siguienteDe(estado.actual));
        btnSiguiente.classList.toggle('boton-oscuro', !!siguienteDe(estado.actual));
    }

    function pintarProgreso() {
        const r = recorrido();
        progreso.hidden = estado.actual === 'listo' || r.length === 1;
        const nombres = {cliente: 'Tus datos', oferta: 'Qué ofreces', negocio: 'Tu negocio', catalogo: nombreCatalogo(), propiedades: 'Propiedades'};
        const actual = r.indexOf(estado.actual);
        progreso.innerHTML = '';
        r.forEach((p, i) => {
            const li = document.createElement('li');
            li.textContent = nombres[p];
            if (i < actual) li.className = 'hecho';
            if (i === actual) {
                li.className = 'actual';
                li.setAttribute('aria-current', 'step');
            }
            progreso.append(li);
        });
    }

    function mostrar(nombre, {desplazar = true} = {}) {
        estado.actual = nombre;
        for (const [k, s] of Object.entries(pasos)) s.hidden = k !== nombre;
        if (nombre === 'catalogo') prepararCatalogo();
        if (nombre === 'propiedades' && listas.propiedades.items.children.length === 0) agregar('propiedades');
        iniciarMapas(pasos[nombre]);
        pintarProgreso();
        pintarAcciones();
        errorGeneral.hidden = true;
        if (desplazar) window.scrollTo({top: Math.max(0, form.getBoundingClientRect().top + window.scrollY - 90), behavior: 'smooth'});
    }

    btnSiguiente.addEventListener('click', () => {
        if (!validarPaso(pasos[estado.actual])) return;
        const sig = siguienteDe(estado.actual);
        if (sig) mostrar(sig);
        else enviar();
    });
    btnAtras.addEventListener('click', () => {
        const r = recorrido();
        const ant = r[r.indexOf(estado.actual) - 1];
        if (ant) mostrar(ant);
    });
    form.addEventListener('submit', (e) => e.preventDefault());

    // La elección determina los pasos y los datos que se envían.
    for (const b of $$('[data-oferta]')) {
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', () => {
            if (estado.enviando || estado.enviado) return;
            estado.oferta = b.dataset.oferta;
            estado.tieneNegocio = ['productos', 'servicios', 'ambos'].includes(estado.oferta);
            estado.tienePropiedad = estado.oferta === 'propiedades';
            form.elements.tiene_negocio.value = estado.tieneNegocio ? '1' : '0';
            form.elements.tiene_propiedad.value = estado.tienePropiedad ? '1' : '0';
            form.elements.oferta.value = estado.tieneNegocio ? estado.oferta : '';
            // Productos: cómo los entrega. Servicios: dónde hace el trabajo.
            $('[data-solo-productos]', pasos.negocio).hidden = !ofreceProductos();
            $('[data-solo-servicios]', pasos.negocio).hidden = !ofreceServicios();
            estado.tocado = true;
            $$('[data-oferta]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
            if (estado.oferta === 'cliente') {
                pintarProgreso();
                pintarAcciones();
                enviar();
            } else mostrar(estado.tienePropiedad ? 'propiedades' : 'negocio');
        });
    }

    // ---------- Negocio ----------

    const tipoLista = $('[data-tipo-lista]');
    const tipoOtro = $('[data-tipo-otro]');
    const tipoOtroEntrada = $('[data-tipo-otro-entrada]');
    const tipoFinal = $('[data-tipo-final]');
    const fijarTipo = () => {
        const otro = tipoLista.value === '__otro';
        tipoOtro.hidden = !otro;
        tipoOtroEntrada.required = otro;
        tipoFinal.value = otro ? tipoOtroEntrada.value.trim() : tipoLista.value;
    };
    tipoLista.addEventListener('change', fijarTipo);
    tipoOtroEntrada.addEventListener('input', fijarTipo);

    const siempre = $('[data-siempre]');
    siempre.addEventListener('change', () => { $('[data-horario]').hidden = siempre.checked; });

    // «Mi negocio queda en mi casa»: copia la dirección y el punto.
    $('[data-misma-casa]').addEventListener('click', () => {
        for (const c of ['calle', 'carrera', 'numero', 'barrio']) {
            form.elements[`negocio[${c}]`].value = form.elements[c].value;
        }
        const bloque = $('[data-mapa]', pasos.negocio);
        const lat = form.elements.lat.value;
        const lng = form.elements.lng.value;
        if (lat && lng && bloque._api) bloque._api.fijar({lat: Number(lat), lng: Number(lng)}, true, 17);
        limpiarErrores($('.pr-direccion', pasos.negocio));
    });

    // ---------- Listas: productos, servicios y propiedades ----------

    const listas = {};
    for (const caja of $$('[data-lista]')) {
        const nombre = caja.dataset.lista;
        const sufijo = nombre[0].toUpperCase() + nombre.slice(1);
        listas[nombre] = {
            caja,
            items: $('[data-items]', caja),
            plantilla: document.getElementById('pr-tpl-' + nombre),
            max: Number(form.dataset['max' + sufijo]) || 5,
            boton: $('[data-anadir]', caja),
            contador: $('[data-contador]', caja),
        };
        listas[nombre].boton.addEventListener('click', () => {
            const item = agregar(nombre);
            item?.querySelector('input:not([type=hidden]):not([type=radio]), textarea')?.focus();
        });
    }

    const TITULOS = {productos: 'Producto', servicios: 'Servicio', propiedades: 'Propiedad'};

    function reindexar(nombre) {
        const l = listas[nombre];
        [...l.items.children].forEach((item, n) => {
            for (const el of $$('[name]', item)) {
                el.name = el.name.replace(new RegExp(`^${nombre}\\[(\\d+|__i__)\\]`), `${nombre}[${n}]`);
            }
            for (const el of $$('[data-error-for]', item)) {
                el.dataset.errorFor = el.dataset.errorFor.replace(new RegExp(`^${nombre}\\.(\\d+|__i__)`), `${nombre}.${n}`);
            }
            $('[data-item-titulo]', item).textContent = `${TITULOS[nombre]} ${n + 1}`;
        });
        pintarLista(nombre);
    }

    function pintarLista(nombre) {
        const l = listas[nombre];
        const n = l.items.children.length;
        l.contador.textContent = nombre === 'propiedades' ? `(${n} de ${l.max})` : `${n} de ${l.max}`;
        l.boton.hidden = n >= l.max;
        $$('[data-quitar]', l.items).forEach((b) => { b.hidden = n <= 1; });
    }

    function agregar(nombre) {
        const l = listas[nombre];
        if (l.items.children.length >= l.max) return null;
        const item = l.plantilla.content.firstElementChild.cloneNode(true);
        l.items.append(item);
        reindexar(nombre);
        $('[data-quitar]', item).addEventListener('click', () => {
            for (const f of $$('[data-foto-entrada]', item)) fotos.delete(f);
            item.remove();
            reindexar(nombre);
        });
        for (const f of $$('[data-foto]', item)) conectarFoto(f);
        if (nombre === 'propiedades') conectarPropiedad(item);
        iniciarMapas(item);
        estado.tocado = true;
        return item;
    }

    function prepararCatalogo() {
        listas.productos.caja.hidden = !ofreceProductos();
        listas.servicios.caja.hidden = !ofreceServicios();
        if (ofreceProductos() && !listas.productos.items.children.length) agregar('productos');
        if (ofreceServicios() && !listas.servicios.items.children.length) agregar('servicios');
        $('[data-titulo-catalogo]').textContent = nombreCatalogo();
    }

    const TEXTO_PROPIEDAD = {
        venta: {precio: 'Precio de venta', titulo: 'Ej: Casa de 3 habitaciones en el centro'},
        alquiler: {precio: 'Arriendo mensual', titulo: 'Ej: Casa de 2 habitaciones cerca al parque'},
        eventos: {precio: 'Precio por evento', titulo: 'Ej: Patio con kiosco para 100 personas'},
    };

    function conectarPropiedad(item) {
        for (const radio of $$('[data-tipo-propiedad]', item)) {
            radio.addEventListener('change', () => {
                const tipo = radio.value;
                const eventos = tipo === 'eventos';
                $('[data-cuerpo]', item).hidden = false;
                $$('[data-solo-casa]', item).forEach((el) => { el.hidden = eventos; });
                $$('[data-solo-eventos]', item).forEach((el) => { el.hidden = !eventos; });
                $('[data-precio-etiqueta]', item).textContent = TEXTO_PROPIEDAD[tipo].precio;
                $('[data-titulo-propiedad]', item).placeholder = TEXTO_PROPIEDAD[tipo].titulo;
                iniciarMapas(item);
            });
        }
    }

    // Precios con puntos de mil mientras se escriben («2.500»).
    form.addEventListener('input', (e) => {
        estado.tocado = true;
        const el = e.target;
        if (el.matches('[data-precio]')) {
            const d = el.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
            el.value = d ? Number(d).toLocaleString('es-CO') : '';
        }
        quitarError(el);
    });
    form.addEventListener('change', (e) => quitarError(e.target));

    // ---------- Barrio: un solo campo que se escribe o se elige ----------
    // Sirve también en las propiedades añadidas después (eventos delegados).
    // La búsqueda compara «por sonido» y perdona letras de más o de menos:
    // la gente escribe «san jose», «Sanjosé», «caño» o «vila ines».
    // «Primero de Mayo» y «1 de Mayo», «once de noviembre» y «11 de Noviembre».
    const NUMEROS = {
        uno: 1, primero: 1, primer: 1, dos: 2, segundo: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7,
        ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, veinte: 20,
        veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26,
        veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, treintaiuno: 31,
    };
    const BARRIOS = (() => {
        try { return JSON.parse(form.dataset.barrios || '[]'); } catch { return []; }
    })().map((nombre) => ({nombre, sonido: sonido(nombre)}));
    const MAX_SUGERENCIAS = 8;
    let idBarrio = 0;

    /** Clave por sonido: sin tildes ni mayúsculas; s/c/z, b/v, y/ll/i, j/g, k/c/qu iguales; sin h ni letras repetidas. */
    function sonido(texto) {
        return ` ${String(texto).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')} `
            .replace(/[^a-z0-9]+/g, ' ')
            .replace(/[a-z]+/g, (w) => NUMEROS[w] ?? w)
            .replace(/ (\d+)(?:ro|ero|o) /g, ' $1 ')
            .replace(/ urbanizacion | urb /g, ' urb ')
            .replace(/ch/g, 'C')
            .replace(/qu(?=[ei])/g, 'k').replace(/q/g, 'k')
            .replace(/gu(?=[ei])/g, 'G').replace(/g(?=[ei])/g, 'j')
            .replace(/c(?=[ei])/g, 's').replace(/c/g, 'k')
            .replace(/[zx]/g, 's')
            .replace(/h/g, '')
            .replace(/ll/g, 'y').replace(/y/g, 'i')
            .replace(/v/g, 'b').replace(/w/g, 'u')
            .replace(/n(?=[bp])/g, 'm')
            .replace(/([a-zCG])\1+/g, '$1')
            .replace(/\s+/g, ' ').trim();
    }

    /** Distancia de edición (cambiar, quitar, añadir o voltear dos letras). */
    function distancia(a, b) {
        const d = Array.from({length: a.length + 1}, (_, i) => [i]);
        for (let j = 1; j <= b.length; j++) d[0][j] = j;
        for (let i = 1; i <= a.length; i++) {
            for (let j = 1; j <= b.length; j++) {
                const costo = a[i - 1] === b[j - 1] ? 0 : 1;
                d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + costo);
                if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
            }
        }
        return d[a.length][b.length];
    }

    const erroresPermitidos = (n) => (n <= 3 ? 0 : n <= 5 ? 1 : n <= 8 ? 2 : 3);
    const RELLENO = new Set(['de', 'del', 'la', 'las', 'los', 'el']);

    /** Qué tan bien coincide lo escrito con un barrio (menor es mejor; Infinity: no coincide). */
    function puntaje(q, barrio) {
        const n = barrio.sonido;
        const qs = q.replace(/ /g, ''), ns = n.replace(/ /g, '');
        if (ns.startsWith(qs)) return 0;
        if (` ${n}`.includes(` ${q}`)) return 1;
        if (qs.length >= 4 && ns.includes(qs)) return 2;

        // Todo junto, comparado con el comienzo del nombre: «bilainez» → «villa inés».
        let mejor = Infinity;
        const inicio = distancia(qs, ns.slice(0, qs.length));
        if (inicio <= erroresPermitidos(qs.length)) mejor = 3 + inicio;

        // Palabra por palabra: cada palabra escrita debe parecerse a alguna del nombre.
        const palabras = q.split(' ').filter((p) => !RELLENO.has(p));
        const delNombre = n.split(' ');
        if (palabras.length) {
            let total = 0;
            for (const [i, p] of palabras.entries()) {
                const ultima = i === palabras.length - 1;
                const d = Math.min(...delNombre.map((w) => Math.min(
                    distancia(p, w),
                    ultima && w.length > p.length ? distancia(p, w.slice(0, p.length)) : Infinity,
                )));
                if (d > erroresPermitidos(p.length)) return mejor;
                total += d;
            }
            mejor = Math.min(mejor, 4 + total);
        }
        return mejor;
    }

    function sugerencias(texto) {
        const q = sonido(texto);
        if (!q) return BARRIOS.map((b) => b.nombre);
        const hallados = BARRIOS.map((b) => ({b, p: puntaje(q, b)})).filter((x) => x.p !== Infinity);
        // Sin ruido: nada mucho peor que la mejor coincidencia.
        const mejor = Math.min(...hallados.map((x) => x.p));
        return hallados.filter((x) => x.p <= mejor + 2)
            .sort((x, y) => x.p - y.p || x.b.nombre.localeCompare(y.b.nombre, 'es'))
            .slice(0, MAX_SUGERENCIAS)
            .map((x) => x.b.nombre);
    }

    const partesBarrio = (el) => {
        const caja = el.closest('[data-barrio]');
        return caja && {caja, entrada: $('[data-barrio-entrada]', caja), lista: $('[data-barrio-lista]', caja)};
    };

    function abrirBarrios({caja, entrada, lista}, todos = false) {
        if (!lista.id) {
            lista.id = `pr-barrios-${++idBarrio}`;
            entrada.setAttribute('aria-controls', lista.id);
        }
        const nombres = todos ? BARRIOS.map((b) => b.nombre) : sugerencias(entrada.value);
        lista.replaceChildren(...nombres.map((nombre, i) => {
            const op = document.createElement('div');
            op.setAttribute('role', 'option');
            op.id = `${lista.id}-${i}`;
            op.dataset.barrioOpcion = nombre;
            op.textContent = nombre;
            op.setAttribute('aria-selected', String(nombre === entrada.value));
            return op;
        }));
        if (!nombres.length) {
            const vacio = document.createElement('p');
            vacio.className = 'pr-barrio-vacio';
            vacio.textContent = 'No lo encontramos en la lista. Puedes dejarlo como lo escribiste.';
            lista.append(vacio);
        }
        lista.hidden = false;
        caja.classList.add('abierto');
        entrada.setAttribute('aria-expanded', 'true');
        marcarBarrio(lista, entrada, -1);
    }

    function cerrarBarrios({caja, entrada, lista}) {
        lista.hidden = true;
        caja.classList.remove('abierto');
        entrada.setAttribute('aria-expanded', 'false');
        entrada.removeAttribute('aria-activedescendant');
    }

    function marcarBarrio(lista, entrada, indice) {
        const ops = $$('[role="option"]', lista);
        ops.forEach((op, i) => op.classList.toggle('activa', i === indice));
        if (ops[indice]) {
            entrada.setAttribute('aria-activedescendant', ops[indice].id);
            ops[indice].scrollIntoView({block: 'nearest'});
        } else {
            entrada.removeAttribute('aria-activedescendant');
        }
    }

    function elegirBarrio(partes, nombre) {
        partes.entrada.value = nombre;
        partes.entrada.dispatchEvent(new Event('input', {bubbles: true}));
        cerrarBarrios(partes);
    }

    /** Si lo escrito suena exactamente como un barrio de la lista, queda con su nombre correcto. */
    function corregirBarrio(entrada) {
        const q = sonido(entrada.value).replace(/ /g, '');
        if (!q) return;
        const igual = BARRIOS.find((b) => b.sonido.replace(/ /g, '') === q);
        if (igual && igual.nombre !== entrada.value) entrada.value = igual.nombre;
    }

    form.addEventListener('input', (e) => {
        if (!e.isTrusted || !e.target.matches('[data-barrio-entrada]')) return;
        const partes = partesBarrio(e.target);
        if (e.target.value.trim()) abrirBarrios(partes); else abrirBarrios(partes, true);
    });
    form.addEventListener('focusin', (e) => {
        if (!e.target.matches('[data-barrio-entrada]')) return;
        const partes = partesBarrio(e.target);
        if (!e.target.value.trim()) abrirBarrios(partes, true);
    });
    form.addEventListener('focusout', (e) => {
        if (!e.target.matches('[data-barrio-entrada]')) return;
        const partes = partesBarrio(e.target);
        if (partes.caja.contains(e.relatedTarget)) return;
        cerrarBarrios(partes);
        corregirBarrio(e.target);
    });
    // mousedown: que la lista no le quite el foco al campo antes del clic.
    form.addEventListener('mousedown', (e) => {
        if (e.target.closest('[data-barrio-lista], [data-barrio-abrir]')) e.preventDefault();
    });
    form.addEventListener('click', (e) => {
        const opcion = e.target.closest('[data-barrio-opcion]');
        const flecha = e.target.closest('[data-barrio-abrir]');
        if (!opcion && !flecha) return;
        const partes = partesBarrio(e.target);
        if (opcion) return elegirBarrio(partes, opcion.dataset.barrioOpcion);
        e.preventDefault();
        if (partes.lista.hidden) abrirBarrios(partes, true); else cerrarBarrios(partes);
        partes.entrada.focus({preventScroll: true});
    });
    form.addEventListener('keydown', (e) => {
        if (!e.target.matches('[data-barrio-entrada]')) return;
        const partes = partesBarrio(e.target);
        const ops = $$('[role="option"]', partes.lista);
        const actual = ops.findIndex((op) => op.classList.contains('activa'));
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (partes.lista.hidden) return abrirBarrios(partes, !e.target.value.trim());
            if (!ops.length) return;
            const siguiente = e.key === 'ArrowDown' ? (actual + 1) % ops.length : (actual <= 0 ? ops.length : actual) - 1;
            marcarBarrio(partes.lista, e.target, siguiente);
        } else if (e.key === 'Enter' && !partes.lista.hidden) {
            // Enter elige la marcada (o la única que hay) y no envía el formulario.
            e.preventDefault();
            const op = ops[actual] || (ops.length === 1 ? ops[0] : null);
            if (op) elegirBarrio(partes, op.dataset.barrioOpcion); else cerrarBarrios(partes);
        } else if (e.key === 'Escape' && !partes.lista.hidden) {
            e.preventDefault();
            cerrarBarrios(partes);
        } else if (e.key === 'Tab' && !partes.lista.hidden && actual >= 0) {
            elegirBarrio(partes, ops[actual].dataset.barrioOpcion);
        }
    });

    // ---------- Mapas ----------

    function iniciarMapas(raiz) {
        for (const bloque of $$('[data-mapa]', raiz)) {
            if (bloque.closest('[hidden]')) continue;
            if (bloque._mapa) {
                setTimeout(() => bloque._mapa.invalidateSize(), 0);
                continue;
            }
            crearMapa(bloque);
        }
    }

    function crearMapa(bloque) {
        const lienzo = $('[data-lienzo]', bloque);
        const texto = $('[data-estado]', bloque);
        const lat = $('[data-lat]', bloque);
        const lng = $('[data-lng]', bloque);
        const guardar = (p) => {
            lat.value = Number(p.lat).toFixed(7);
            lng.value = Number(p.lng).toFixed(7);
            texto.textContent = 'Punto marcado. Si no quedó exacto, arrastra el pin o toca otro lugar.';
            texto.classList.add('ok');
            const caja = $('[data-error-for]', bloque);
            if (caja) caja.textContent = '';
            bloque.classList.remove('con-error');
            estado.tocado = true;
        };
        const api = {fijar: guardar};
        bloque._api = api;

        $('[data-mi-ubicacion]', bloque).addEventListener('click', () => {
            if (!navigator.geolocation || !window.isSecureContext) {
                texto.textContent = 'Este navegador no deja usar tu ubicación aquí. Marca el punto tocando el mapa.';
                return;
            }
            texto.textContent = 'Buscando tu ubicación…';
            navigator.geolocation.getCurrentPosition(
                (pos) => api.fijar({lat: pos.coords.latitude, lng: pos.coords.longitude}, true, 18),
                (err) => {
                    texto.textContent = err.code === 1
                        ? 'No diste permiso para ver tu ubicación. Marca el punto tocando el mapa.'
                        : 'No pudimos encontrar tu ubicación. Marca el punto tocando el mapa.';
                },
                {enableHighAccuracy: true, timeout: 15000, maximumAge: 0},
            );
        });

        if (!window.L) {
            lienzo.hidden = true;
            texto.textContent = 'No se pudo cargar el mapa. Estando en el lugar, toca «Usar mi ubicación».';
            bloque._mapa = {invalidateSize() {}};
            return;
        }

        const mapa = L.map(lienzo, {scrollWheelZoom: false}).setView(MAICAO, 14);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {attribution: '© OpenStreetMap', maxZoom: 19})
            .on('tileerror', () => { texto.textContent = 'No se pudo cargar parte del mapa. Revisa tu conexión.'; })
            .addTo(mapa);
        const icono = L.divIcon({className: 'pr-pin', html: '<span></span>', iconSize: [34, 44], iconAnchor: [17, 42]});
        let pin = null;
        api.fijar = (p, mover = false, zoom = null) => {
            guardar(p);
            if (!pin) {
                pin = L.marker(p, {draggable: true, icon: icono, keyboard: false}).addTo(mapa);
                pin.on('dragend', () => guardar(pin.getLatLng()));
            }
            pin.setLatLng(p);
            if (zoom) mapa.setView(p, zoom);
            else if (mover) mapa.panTo(p);
        };
        mapa.on('click', (e) => api.fijar(e.latlng));
        bloque._mapa = mapa;
        if (lat.value && lng.value) api.fijar({lat: Number(lat.value), lng: Number(lng.value)}, true, 17);
    }

    // ---------- Fotos ----------

    for (const f of $$('[data-foto]')) conectarFoto(f);

    function conectarFoto(caja) {
        const entrada = $('[data-foto-entrada]', caja);
        const vista = $('[data-foto-vista]', caja);
        const vacia = $('[data-foto-vacia]', caja);
        const quitar = $('[data-foto-quitar]', caja);
        const pintar = (url) => {
            if (vista.src.startsWith('blob:')) URL.revokeObjectURL(vista.src);
            vista.hidden = !url;
            vacia.hidden = !!url;
            quitar.hidden = !url;
            if (url) vista.src = url;
            else vista.removeAttribute('src');
        };
        vista.addEventListener('error', () => {
            // HEIC u otro formato que el navegador no muestra: igual se envía.
            if (!entrada.files[0]) return;
            vista.hidden = true;
            vacia.hidden = false;
            vacia.textContent = 'Foto lista: ' + entrada.files[0].name;
        });
        entrada.addEventListener('change', async () => {
            const archivo = entrada.files[0];
            fotos.delete(entrada);
            const error = $('[data-error-for]', caja);
            error.textContent = '';
            if (!archivo) return pintar(null);
            if (archivo.type && !archivo.type.startsWith('image/')) {
                entrada.value = '';
                error.textContent = 'Elige una foto (imagen).';
                return pintar(null);
            }
            const foto = await reducir(archivo).catch(() => archivo);
            if (foto.size > MAX_FOTO) {
                entrada.value = '';
                error.textContent = 'La foto pesa demasiado (máximo 6 MB). Elige otra.';
                return pintar(null);
            }
            fotos.set(entrada, foto);
            pintar(URL.createObjectURL(foto));
        });
        quitar.addEventListener('click', () => {
            entrada.value = '';
            fotos.delete(entrada);
            pintar(null);
        });
    }

    // La foto se achica (lado mayor de 1600 px, JPEG) antes de enviarla: así
    // sube rápido con datos del celular. Si el navegador no la puede leer, va tal cual.
    async function reducir(archivo) {
        const imagen = await createImageBitmap(archivo);
        const escala = Math.min(1, 1600 / Math.max(imagen.width, imagen.height));
        const lienzo = document.createElement('canvas');
        lienzo.width = Math.round(imagen.width * escala);
        lienzo.height = Math.round(imagen.height * escala);
        lienzo.getContext('2d').drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
        imagen.close?.();
        const blob = await new Promise((ok) => lienzo.toBlob(ok, 'image/jpeg', 0.82));
        return blob && blob.size < archivo.size ? blob : archivo;
    }

    // ---------- Validación en el navegador ----------

    const clave = (nombre) => nombre.replace(/\[\]$/, '').replace(/\]\[/g, '.').replace(/\[/g, '.').replace(/\]/g, '');
    const nombreDe = (k) => {
        const [primero, ...resto] = k.split('.');
        return primero + resto.map((p) => `[${p}]`).join('');
    };
    const celularValido = (v) => {
        let d = v.replace(/\D/g, '');
        if (d.length === 12 && d.startsWith('57')) d = d.slice(2);
        return /^3\d{9}$/.test(d);
    };

    function cajaError(el) {
        const k = el.name ? clave(el.name) : '';
        const propia = k && form.querySelector(`[data-error-for="${CSS.escape(k)}"]`);
        if (propia) return propia;
        const campo = el.closest('.pr-campo, .pr-check, .pr-pregunta') || el;
        let caja = campo.nextElementSibling;
        if (!caja || !caja.matches('.pr-error[data-auto]')) {
            caja = document.createElement('p');
            caja.className = 'pr-error';
            caja.dataset.auto = '';
            campo.after(caja);
        }
        return caja;
    }

    function mostrarError(el, mensaje) {
        const caja = el.matches?.('.pr-error') ? el : cajaError(el);
        caja.textContent = mensaje;
        (el.closest?.('.pr-campo, .pr-mapa-bloque, .pr-pregunta, .pr-check') || el).classList.add('con-error');
    }

    function quitarError(el) {
        if (!el.name && !el.closest) return;
        const campo = el.closest('.con-error');
        if (campo) {
            campo.classList.remove('con-error');
            if (campo.nextElementSibling?.matches('.pr-error[data-auto]')) campo.nextElementSibling.remove();
        }
        if (el.name) {
            const k = clave(el.name);
            const propia = form.querySelector(`[data-error-for="${CSS.escape(k)}"]`);
            if (propia) propia.textContent = '';
            // Escribir la calle o la carrera quita el error de la dirección.
            if (/(^|\.)(calle|carrera|numero)$/.test(k)) {
                const dir = form.querySelector(`[data-error-for="${CSS.escape(k.replace(/(calle|carrera|numero)$/, 'direccion'))}"]`);
                if (dir) dir.textContent = '';
            }
        }
    }

    function limpiarErrores(raiz) {
        if (!raiz) return;
        $$('.pr-error[data-auto]', raiz).forEach((p) => p.remove());
        $$('.pr-error', raiz).forEach((p) => { p.textContent = ''; });
        $$('.con-error', raiz).forEach((c) => c.classList.remove('con-error'));
    }

    function mensajeDe(el) {
        const v = el.validity;
        if (v.valueMissing) {
            if (el.name === 'acepta_terminos') return 'Debes aceptar los términos y la política de privacidad.';
            if (el.type === 'radio') return 'Elige una opción.';
            if (el.type === 'checkbox') return 'Marca esta casilla.';
            return el.tagName === 'SELECT' ? 'Elige una opción.' : 'Este campo es obligatorio.';
        }
        if (v.typeMismatch && el.type === 'email') return 'Escribe un correo válido.';
        if (v.patternMismatch && el.type === 'tel') return 'El celular debe tener 10 números y empezar por 3.';
        if (v.rangeUnderflow || v.rangeOverflow || v.badInput) return 'Revisa este número.';
        return el.validationMessage || 'Revisa este campo.';
    }

    function validarPaso(seccion) {
        limpiarErrores(seccion);
        errorGeneral.hidden = true;
        if (seccion === pasos.negocio) fijarTipo();
        let primero = null;
        const marcar = (el, mensaje, ancla = el) => {
            mostrarError(ancla, mensaje);
            primero ??= el;
        };
        const visibles = (sel) => $$(sel, seccion).filter((el) => !el.closest('[hidden]'));
        const grupos = new Set();

        for (const el of visibles('input, select, textarea')) {
            if (el.type === 'hidden' || el.type === 'file' || el.disabled) continue;
            if (el.type === 'radio') {
                if (grupos.has(el.name)) continue;
                grupos.add(el.name);
            }
            if (!el.checkValidity()) marcar(el, mensajeDe(el));
            else if (el.type === 'tel' && el.value.trim() && !celularValido(el.value)) marcar(el, 'El celular debe tener 10 números y empezar por 3.');
        }
        for (const dir of visibles('.pr-direccion')) {
            const [calle, carrera] = $$('input', dir);
            if (!calle.value.trim() && !carrera.value.trim()) marcar(calle, 'Escribe la calle, la carrera o ambas.', $('[data-error-for]', dir));
        }
        for (const bloque of visibles('[data-mapa]')) {
            if (!$('[data-lat]', bloque).value) {
                marcar(bloque, 'Toca el mapa para marcar la ubicación, o usa «Usar mi ubicación».', $('.pr-error', bloque));
                bloque.classList.add('con-error');
            }
        }
        if (seccion === pasos.negocio) {
            if (tipoLista.value === '__otro' && !tipoOtroEntrada.value.trim()) marcar(tipoOtroEntrada, 'Escribe qué tipo de negocio es.', $('[data-error-for="negocio.tipo"]'));
            if (!siempre.checked && !$$('input[name="negocio[dias][]"]:checked').length) marcar($('.pr-dias'), 'Elige los días que abre el negocio.', $('[data-error-for="negocio.dias"]'));
        }
        if (seccion === pasos.catalogo) {
            if (ofreceProductos() && !listas.productos.items.children.length) marcar(listas.productos.boton, 'Añade al menos un producto.', $('[data-error-for="productos"]'));
            if (ofreceServicios() && !listas.servicios.items.children.length) marcar(listas.servicios.boton, 'Añade al menos un servicio.', $('[data-error-for="servicios"]'));
        }
        if (seccion === pasos.propiedades && !listas.propiedades.items.children.length) {
            marcar(listas.propiedades.boton, 'Añade al menos una propiedad.', $('[data-error-for="propiedades"]'));
        }

        if (primero) {
            primero.scrollIntoView({block: 'center', behavior: 'smooth'});
            if (primero.focus && primero.matches('input, select, textarea, button')) primero.focus({preventScroll: true});
            return false;
        }
        return true;
    }

    // ---------- Envío ----------

    function datosParaEnviar() {
        fijarTipo();
        const fd = new FormData(form);
        const fuera = [];
        if (!estado.tieneNegocio) fuera.push('negocio[', 'productos[', 'servicios[', 'oferta');
        else {
            if (!ofreceProductos()) fuera.push('productos[', 'negocio[entrega]');
            if (!ofreceServicios()) fuera.push('servicios[', 'negocio[atencion]');
        }
        if (!estado.tienePropiedad) fuera.push('propiedades[');
        fd.delete('negocio[tipo_lista]');
        for (const k of [...fd.keys()]) {
            if (fuera.some((p) => k.startsWith(p))) fd.delete(k);
        }
        // Archivos: va la foto reducida, y nada si no eligieron foto.
        let peso = 0;
        for (const entrada of $$('[data-foto-entrada]')) {
            if (!fd.has(entrada.name)) continue;
            const foto = fotos.get(entrada);
            if (foto) {
                fd.set(entrada.name, foto, foto.type === 'image/jpeg' ? 'fachada.jpg' : (entrada.files[0]?.name || 'fachada'));
                peso += foto.size;
            } else fd.delete(entrada.name);
        }
        return {fd, peso};
    }

    async function renovarToken() {
        const r = await fetch(location.href, {credentials: 'same-origin', cache: 'no-store'});
        const html = await r.text();
        const m = html.match(/name="_token" value="([^"]+)"/);
        if (m) form.elements._token.value = m[1];
        return !!m;
    }

    function errorDeEnvio(mensaje) {
        errorGeneral.textContent = mensaje;
        errorGeneral.hidden = false;
        errorGeneral.scrollIntoView({block: 'center', behavior: 'smooth'});
    }

    async function enviar(reintento = false) {
        if (estado.enviando && !reintento) return;
        const {fd, peso} = datosParaEnviar();
        if (peso > MAX_ENVIO) return errorDeEnvio('Las fotos pesan demasiado juntas. Quita alguna e inténtalo de nuevo.');
        estado.enviando = true;
        $$('[data-oferta]').forEach((b) => { b.disabled = true; });
        btnSiguiente.disabled = true;
        btnAtras.disabled = true;
        btnSiguiente.textContent = 'Enviando…';
        try {
            const r = await fetch(form.action, {
                method: 'POST', body: fd, credentials: 'same-origin',
                headers: {Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest'},
            });
            if (r.ok) return terminar(await r.json().catch(() => ({})));
            if (r.status === 419 && !reintento && await renovarToken()) return enviar(true);
            if (r.status === 422) return erroresDelServidor((await r.json()).errors || {});
            if (r.status === 429) return errorDeEnvio('Se han enviado muchos pre-registros seguidos desde esta conexión. Espera un minuto e inténtalo de nuevo.');
            if (r.status === 413) return errorDeEnvio('Las fotos pesan demasiado. Quita alguna e inténtalo de nuevo.');
            errorDeEnvio('No pudimos guardar tu pre-registro. Inténtalo de nuevo en un momento.');
        } catch {
            errorDeEnvio('No hay conexión. Revisa tu internet e inténtalo de nuevo: tus datos siguen aquí.');
        } finally {
            estado.enviando = false;
            $$('[data-oferta]').forEach((b) => { b.disabled = false; });
            btnSiguiente.disabled = false;
            btnAtras.disabled = false;
            if (estado.actual !== 'listo') pintarAcciones();
        }
    }

    function erroresDelServidor(errores) {
        limpiarErrores(form);
        let primero = null;
        for (const [k, mensajes] of Object.entries(errores)) {
            const mensaje = mensajes[0];
            let el = form.querySelector(`[data-error-for="${CSS.escape(k)}"]`);
            if (el) {
                el.textContent = mensaje;
            } else {
                el = form.elements[nombreDe(k)] || form.elements[nombreDe(k) + '[]'];
                if (el instanceof RadioNodeList) el = el[0];
                if (!el) continue;
                mostrarError(el, mensaje);
            }
            primero ??= el;
        }
        const paso = primero?.closest('[data-paso]')?.dataset.paso;
        if (!primero || !recorrido().includes(paso)) {
            return errorDeEnvio(Object.values(errores)[0]?.[0] || 'Revisa los datos e inténtalo de nuevo.');
        }
        mostrar(paso, {desplazar: false});
        // Si el error está dentro de una propiedad sin abrir, se abre.
        primero.closest('[data-cuerpo]')?.removeAttribute('hidden');
        setTimeout(() => primero.scrollIntoView({block: 'center', behavior: 'smooth'}), 50);
    }

    const ROLES = {comerciante: 'comerciante', propietario: 'propietario', cliente: 'cliente'};

    function terminar(respuesta = {}) {
        estado.enviado = true;
        $('[data-listo-nombre]').textContent = form.elements.nombre.value.trim().split(' ')[0];
        const numero = $('[data-listo-numero]');
        if (ROLES[respuesta.rol] && Number.isInteger(respuesta.numero)) {
            numero.innerHTML = `Eres el ${ROLES[respuesta.rol]} <b>número ${respuesta.numero}</b>`;
            numero.hidden = false;
        }
        const d = form.elements.telefono.value.replace(/\D/g, '').slice(-10);
        $('[data-listo-celular]').textContent = `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`;
        mostrar('listo');
        pasos.listo.focus({preventScroll: true});
    }

    window.addEventListener('beforeunload', (e) => {
        if (estado.tocado && !estado.enviado) e.preventDefault();
    });

    const bienvenida = document.querySelector('[data-pr-bienvenida]');
    const contenido = document.querySelector('[data-pr-contenido]');
    const entrar = document.querySelector('[data-pr-entrar]');
    const marca = document.querySelector('[data-pr-marca]');
    let audio;
    let finIntro;
    const movimientoReducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function animarBienvenida() {
        clearTimeout(finIntro);
        entrar.hidden = true;
        marca.classList.remove('pr-animando');
        void marca.offsetWidth;
        marca.classList.add('pr-animando');
        finIntro = setTimeout(() => { entrar.hidden = false; }, movimientoReducido ? 900 : 3000);
    }

    async function tocarBienvenida(interaccion = false) {
        try {
            const Contexto = window.AudioContext || window.webkitAudioContext;
            if (!Contexto) return false;
            audio ||= new Contexto();
            if (interaccion) await audio.resume();
            if (audio.state !== 'running' || bienvenida.hidden) return false;
            const inicio = audio.currentTime;
            // Tres notas suaves acompañan el toldo, la V y el encendido del foco.
            [523.25, 659.25, 783.99].forEach((frecuencia, i) => {
                const oscilador = audio.createOscillator();
                const volumen = audio.createGain();
                const t = inicio + [.1, .5, 1.2][i];
                oscilador.frequency.value = frecuencia;
                volumen.gain.setValueAtTime(0, t);
                volumen.gain.linearRampToValueAtTime(.07, t + .025);
                volumen.gain.exponentialRampToValueAtTime(.001, t + .65);
                oscilador.connect(volumen);
                volumen.connect(audio.destination);
                oscilador.start(t);
                oscilador.stop(t + .7);
                oscilador.onended = () => { oscilador.disconnect(); volumen.disconnect(); };
            });
            return true;
        } catch { return false; }
    }

    entrar.addEventListener('click', () => {
        bienvenida.hidden = true;
        contenido.hidden = false;
        audio?.close().catch(() => {});
        mostrar('cliente', {desplazar: false});
        const titulo = document.getElementById('pr-t-cliente');
        titulo.tabIndex = -1;
        titulo.focus({preventScroll: true});
        window.scrollTo(0, 0);
    });
    animarBienvenida();
    // Los navegadores pueden suspender el audio hasta un gesto del usuario.
    tocarBienvenida();
})();
