// Carga parcial del panel web: filtros, búsqueda, paginación y pestañas sin
// recargar la página. Sin frameworks: solo marcas en el HTML.
//
// En la vista:
//   <form data-parcial-filtros="resultados">…</form>     filtros (fuera de la zona)
//   <p data-parcial-cuenta="resultados" aria-live="polite">12 herramientas</p>
//   <div data-parcial="resultados" data-parcial-vivo="inventario">…</div>
//   - Dentro de la zona: <a data-parcial-nav> (paginación, «Quitar filtros»…)
//     y <form data-parcial-form> (un filtro que viaja con su pedazo).
//   - Fuera de la zona: <a data-parcial-nav="resultados"> la cambia también.
//   - [data-precargar]: se pide antes de que lo toquen (página vecina).
//   - [data-quitar-filtros] dentro del formulario: se ve solo si hay filtros.
//   - [data-cuenta="12 herramientas"] dentro de la zona: el contador.
//   - [data-actualiza="clave"] dentro de la zona: su texto pasa a los
//     [data-actualizado="clave"] de afuera (p. ej. el total en una pestaña).
//   - .sin-js: el botón «Buscar» para quien no tiene JS (con JS se oculta).
//   - <input type="hidden" data-parcial-campo>: un oculto que es filtro (lo
//     llena un control propio, como el calendario de Pedidos). Cuando Atrás o
//     «Quitar filtros» lo cambian, el formulario recibe «parcial:sincronizado».
//   - Un oculto sin esa marca (p. ej. el rol de la pestaña de Usuarios) no
//     cuenta como filtro, pero sigue a la dirección cuando ella lo trae.
//   - <details id="…"> abierto dentro de la zona: sigue abierto tras un
//     refresco en vivo.
//   - Zona «pagina» (la pone el layout si la vista tiene @section('raiz')):
//     toda la página; sus pestañas llevan data-parcial-nav="pagina". Adentro,
//     [data-parcial-raiz] dice qué página es y [data-parcial-titulo] su título.
//     Cada entrada del historial recuerda su página: Atrás cambia la página
//     entera si era otra, o solo la lista si era la misma.
//
// En el servidor: la misma URL con ?parcial=<nombre> devuelve solo el pedazo
// (el mismo partial Blade de la página completa) con la cabecera X-Parcial.
// Si no llega esa cabecera (sesión vencida, error), se navega normal.
//
// Reglas:
// - Solo se reemplaza la zona, nunca el formulario: no se pierde lo escrito.
// - Cada zona tiene un turno: una respuesta vieja nunca pisa a una nueva, y la
//   petición anterior se cancela (AbortController).
// - La dirección refleja los filtros: replaceState mientras se escribe,
//   pushState en los cambios puntuales. «parcial» nunca queda en la barra.
// - Al filtrar se vuelve a la página 1 (la página no viaja en el formulario).
// - Primero se atenúa; si tarda más de 300 ms, esqueleto del mismo tamaño.
// - En vivo (panel-envivo.js): si llega un aviso de un tema de la zona, se
//   refresca en silencio sin mover el scroll; no mientras se escribe en el
//   buscador ni con un modal abierto (queda pendiente para después; la zona
//   que está dentro del modal abierto sí se refresca), ni
//   mientras la zona tenga un campo a medio llenar (un motivo, una
//   resolución): se perdería lo escrito.
(() => {
    const ESPERA_TEXTO = 300;     // ms sin teclear antes de buscar
    const ESPERA_ESQUELETO = 300; // ms antes de cambiar el atenuado por el esqueleto
    const VIDA_CACHE = 30000;     // una precarga sirve 30 s
    const ESCRIBIENDO = 1500;     // ms después de la última tecla en que no se refresca en vivo
    const RESPALDO = 60000;       // sin conexión en vivo, refresco cada minuto

    const raiz = document.documentElement;
    raiz.classList.add('con-js');

    const zona = (nombre) => document.querySelector(`[data-parcial="${CSS.escape(nombre)}"]`);
    const zonas = () => [...document.querySelectorAll('[data-parcial]')];
    const visible = (caja) => !caja.closest('[hidden]');
    const formulariosDe = (nombre) => [...document.querySelectorAll(`form[data-parcial-filtros="${CSS.escape(nombre)}"]`)];
    const sinHash = (href) => { const u = new URL(href, location.href); u.hash = ''; return u.toString(); };
    const limpia = (href) => { const u = new URL(href, location.href); u.searchParams.delete('parcial'); u.hash = ''; return u; };
    const reducido = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ------------------------------------------------ Pedir pedazos (con caché)
    const cache = new Map();
    const pedir = (href, nombre, { fresco = false, senal } = {}) => {
        const u = limpia(href);
        u.searchParams.set('parcial', nombre);
        const url = u.toString();
        const guardado = cache.get(url);
        if (!fresco && guardado && Date.now() - guardado.hora < VIDA_CACHE) return guardado.pedido;
        const pedido = fetch(url, {
            credentials: 'same-origin', signal: senal,
            headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'text/html' },
        }).then((r) => {
            // Solo el pedazo pedido: si llega otra cosa (p. ej. el login), no sirve.
            if (!r.ok || r.headers.get('X-Parcial') !== nombre) throw new Error('sin ' + nombre);
            return r.text();
        });
        cache.set(url, { pedido, hora: Date.now() });
        pedido.catch(() => { if (cache.get(url)?.pedido === pedido) cache.delete(url); });
        return pedido;
    };
    // Cada enlace se precarga para su propia zona (puede haber zonas dentro de zonas).
    const precargar = (caja) => caja.querySelectorAll('a[data-precargar]').forEach((a) => {
        const destino = destinoEnlace(a);
        if (destino) pedir(a.href, destino.dataset.parcial).catch(() => {});
    });

    // ------------------------------------------------ Contador y «Quitar filtros»
    const anunciar = (caja) => {
        const cuenta = caja.querySelector('[data-cuenta]');
        const region = document.querySelector(`[data-parcial-cuenta="${CSS.escape(caja.dataset.parcial)}"]`);
        if (cuenta && region && region.textContent !== cuenta.dataset.cuenta) region.textContent = cuenta.dataset.cuenta;
    };
    // Los campos que son filtros: los que se ven y los ocultos marcados con
    // data-parcial-campo (p. ej. el día que elige un calendario propio).
    const camposVisibles = (form) => [...form.elements].filter((c) => c.name && !c.disabled && c.type !== 'submit' && c.type !== 'button'
        && (c.type !== 'hidden' || c.hasAttribute('data-parcial-campo')));
    const porDefecto = (campo, limpio) => {
        if (limpio.has(campo.name)) return limpio.getAll(campo.name);
        if (campo.tagName === 'SELECT') return campo.options.length ? [campo.options[0].value] : [''];
        return [];
    };
    const valorDe = (campo) => {
        if (campo.type === 'checkbox' || campo.type === 'radio') return campo.checked ? [campo.value] : [];
        return campo.value.trim() === '' ? [] : [campo.value.trim()];
    };
    // El enlace «Quitar filtros» lleva a la dirección limpia; se ve si algo se aparta de ella.
    const revisarQuitar = (form) => form.querySelectorAll('[data-quitar-filtros]').forEach((quitar) => {
        const limpio = new URL(quitar.href || location.href, location.href).searchParams;
        const radiosVistos = new Set();
        const hay = camposVisibles(form).some((c) => {
            if (c.type === 'radio') {
                if (radiosVistos.has(c.name)) return false;
                radiosVistos.add(c.name);
                const marcado = form.querySelector(`input[type=radio][name="${CSS.escape(c.name)}"]:checked`);
                return (marcado ? marcado.value : '') !== (porDefecto(c, limpio)[0] || '');
            }
            if (c.type === 'checkbox') return c.checked !== porDefecto(c, limpio).includes(c.value);
            const actual = valorDe(c)[0] || '';
            const defecto = porDefecto(c, limpio)[0] || '';
            return actual !== defecto;
        });
        quitar.hidden = !hay;
    });
    // Después de Atrás/Adelante o de un enlace («Ver cuáles», «Quitar filtros»),
    // el formulario muestra lo que dice la dirección.
    const sincronizar = (form, href) => {
        const params = new URL(href, location.href).searchParams;
        // Un oculto que no es filtro (la pestaña en la que se busca) toma el valor si la dirección lo trae.
        [...form.elements].filter((c) => c.type === 'hidden' && c.name && !c.hasAttribute('data-parcial-campo') && params.has(c.name))
            .forEach((c) => { c.value = params.get(c.name); });
        camposVisibles(form).forEach((c) => {
            const valores = params.getAll(c.name);
            if (c.type === 'checkbox' || c.type === 'radio') c.checked = valores.includes(c.value);
            else if (c.tagName === 'SELECT') {
                const v = valores[0] ?? '';
                c.value = [...c.options].some((o) => o.value === v) ? v : (c.options[0]?.value ?? '');
            } else c.value = valores[0] ?? '';
        });
        revisarQuitar(form);
        // Para lo que pinta un campo por su cuenta (el botón del calendario).
        form.dispatchEvent(new CustomEvent('parcial:sincronizado'));
    };

    // ------------------------------------------------ Mostrar un pedazo
    let ultimaUrl = sinHash(location.href);
    // Qué página se ve (Materiales, Producción…), para saber qué cambiar al ir Atrás.
    const raizActual = () => { const r = document.querySelector('[data-parcial-raiz]'); return r ? r.dataset.parcialRaiz : null; };
    const zonaPagina = () => { const r = document.querySelector('[data-parcial-raiz]'); return r ? r.closest('[data-parcial]') : null; };
    // El estado de la entrada que se ve: al ir Atrás dice qué zona cambió al salir de ella.
    let estadoVisto = {};
    const anotar = (fn) => { fn(); estadoVisto = history.state || {}; };
    const guardarHistorial = (modo, href, nombre) => {
        const url = limpia(href).toString();
        if (modo === 'push' && sinHash(location.href) !== url) anotar(() => history.pushState({ parcial: nombre, raiz: raizActual() }, '', url));
        else if (modo) anotar(() => history.replaceState({ ...(history.state || {}), parcial: nombre, raiz: raizActual() }, '', url));
        ultimaUrl = url;
    };

    const mostrar = async (caja, href, opciones = {}) => {
        const { historial = null, silencioso = false, fresco = false, reintento = false } = opciones;
        const nombre = caja.dataset.parcial;
        const turno = (caja.parcialTurno || 0) + 1;
        caja.parcialTurno = turno;
        if (caja.parcialControl) caja.parcialControl.abort();
        const control = new AbortController();
        caja.parcialControl = control;

        // La dirección cambia de una vez: si algo falla se navega a ella.
        if (historial) guardarHistorial(historial, href, nombre);
        let esqueleto = null;
        if (!silencioso) {
            caja.classList.add('cargando');
            caja.setAttribute('aria-busy', 'true');
            esqueleto = setTimeout(() => caja.classList.add('cargando-esqueleto'), ESPERA_ESQUELETO);
        }
        const activo = document.activeElement;
        const tenia = caja.contains(activo);
        const enlaceActivo = tenia && activo.matches('a[href]') ? activo.href : null;
        try {
            const html = await pedir(href, nombre, { fresco, senal: control.signal });
            if (turno !== caja.parcialTurno) return; // llegó tarde: ya se pidió otra cosa
            const x = window.scrollX;
            const y = window.scrollY;
            // En un refresco en vivo, lo que se tenía abierto para leer (un historial) sigue abierto.
            const abiertos = silencioso ? [...caja.querySelectorAll('details[id][open]')].map((d) => d.id) : [];
            caja.innerHTML = html;
            abiertos.forEach((id) => { const d = document.getElementById(id); if (d && caja.contains(d)) d.open = true; });
            if (!silencioso && caja.dataset.parcialQuitar) {
                // Al cambiar de página, los avisos de la anterior («Se guardó…») ya no aplican.
                document.querySelectorAll(caja.dataset.parcialQuitar).forEach((el) => el.remove());
            }
            const titulo = caja.querySelector(':scope > [data-parcial-titulo]');
            if (titulo) document.title = titulo.dataset.parcialTitulo;
            // La entrada del historial queda con la página que de verdad muestra.
            if (sinHash(location.href) === limpia(href).toString()) anotar(() => history.replaceState({ ...(history.state || {}), raiz: raizActual() }, ''));
            // «instant»: la página tiene desplazamiento suave y aquí no debe notarse nada.
            if (silencioso && (window.scrollX !== x || window.scrollY !== y)) window.scrollTo({ left: x, top: y, behavior: 'instant' });
            anunciar(caja);
            caja.querySelectorAll('[data-actualiza]').forEach((fuente) => {
                document.querySelectorAll(`[data-actualizado="${CSS.escape(fuente.dataset.actualiza)}"]`)
                    .forEach((destino) => { if (destino.textContent !== fuente.textContent) destino.textContent = fuente.textContent; });
            });
            if (!silencioso) {
                formulariosDe(nombre).forEach((f) => revisarQuitar(f));
                caja.querySelectorAll('form[data-parcial-filtros]').forEach(revisarQuitar);
            }
            caja.dispatchEvent(new CustomEvent('parcial:cargado', { bubbles: true, detail: { nombre, silencioso } }));
            precargar(caja);
            // Si se tocó algo de adentro, el foco sigue en el mismo enlace si existe
            // (la pestaña que se eligió); si no (paginación), pasa a la zona y se ve su comienzo.
            if (tenia && !silencioso) {
                const igual = enlaceActivo && [...caja.querySelectorAll('a[href]')].find((a) => a.href === enlaceActivo);
                if (igual) igual.focus({ preventScroll: true });
                else {
                    if (!caja.hasAttribute('tabindex')) caja.setAttribute('tabindex', '-1');
                    caja.focus({ preventScroll: true });
                }
                if (caja.getBoundingClientRect().top < 0) caja.scrollIntoView({ block: 'start', behavior: reducido() ? 'auto' : 'smooth' });
            }
        } catch (err) {
            if (turno !== caja.parcialTurno || !caja.isConnected) return; // otra cosa ya la reemplazó
            if (err && err.name === 'AbortError') {
                // Tocó una precarga cancelada: se pide de nuevo una sola vez.
                if (!reintento) mostrar(caja, href, { ...opciones, historial: null, fresco: true, reintento: true });
                return;
            }
            if (!silencioso) location.href = limpia(href).toString();
        } finally {
            clearTimeout(esqueleto);
            if (turno === caja.parcialTurno) {
                caja.classList.remove('cargando', 'cargando-esqueleto');
                caja.removeAttribute('aria-busy');
            }
        }
    };

    // ------------------------------------------------ Filtros en vivo
    const destinoDe = (form) => (form.dataset.parcialFiltros ? zona(form.dataset.parcialFiltros) : form.closest('[data-parcial]'));
    const esFiltro = (form) => form && form.matches('form[data-parcial-filtros], [data-parcial] form[data-parcial-form]');
    const aplicar = (form, modo) => {
        const caja = destinoDe(form);
        if (!caja) return false;
        const url = new URL(form.getAttribute('action') || location.pathname, location.href);
        const datos = new URLSearchParams();
        for (const [clave, valor] of new FormData(form)) {
            if (typeof valor === 'string' && valor.trim() !== '') datos.append(clave, valor.trim());
        }
        url.search = datos.toString();
        revisarQuitar(form);
        mostrar(caja, url.toString(), { historial: modo });
        return true;
    };

    let ultimaTecla = 0;
    const esperas = new WeakMap();
    const esTexto = (el) => el.matches('input[type=search], input[type=text], input:not([type])');
    document.addEventListener('input', (e) => {
        const form = e.target.form;
        if (!esFiltro(form) || !esTexto(e.target)) return;
        ultimaTecla = Date.now();
        clearTimeout(esperas.get(form));
        // Mientras se escribe la dirección se reemplaza (no se llena el historial).
        esperas.set(form, setTimeout(() => aplicar(form, 'replace'), ESPERA_TEXTO));
    });
    document.addEventListener('change', (e) => {
        const form = e.target.form;
        if (!esFiltro(form) || esTexto(e.target)) return; // el texto ya se aplicó al escribir
        clearTimeout(esperas.get(form));
        aplicar(form, 'push');
    });
    // Enter (o el botón sin JS): al instante.
    document.addEventListener('submit', (e) => {
        const form = e.target;
        if (!esFiltro(form) || (form.method && form.method.toLowerCase() !== 'get')) return;
        e.preventDefault();
        clearTimeout(esperas.get(form));
        aplicar(form, 'push');
    });

    // ------------------------------------------------ Enlaces (paginación, quitar filtros…)
    const destinoEnlace = (a) => {
        if (!a || !a.matches('a[data-parcial-nav]')) return null;
        return a.dataset.parcialNav ? zona(a.dataset.parcialNav) : a.closest('[data-parcial]');
    };
    document.addEventListener('click', (e) => {
        const a = e.target.closest && e.target.closest('a[data-parcial-nav]');
        const caja = destinoEnlace(a);
        // Con Ctrl, Cmd o Shift se respeta «abrir en otra pestaña».
        if (!caja || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
        if (new URL(a.href, location.href).origin !== location.origin) return;
        e.preventDefault();
        const nombre = caja.dataset.parcial;
        formulariosDe(nombre).forEach((f) => sincronizar(f, a.href));
        mostrar(caja, a.href, { historial: 'push' });
    });
    // Precarga al pasar el mouse o al llegar con el teclado.
    const precargarEnlace = (e) => {
        const a = e.target.closest && e.target.closest('a[data-parcial-nav]');
        const caja = destinoEnlace(a);
        if (caja) pedir(a.href, caja.dataset.parcial).catch(() => {});
    };
    document.addEventListener('mouseover', precargarEnlace);
    document.addEventListener('focusin', precargarEnlace);

    // ------------------------------------------------ Atrás y adelante
    window.addEventListener('popstate', (e) => {
        const url = sinHash(location.href);
        if (url === ultimaUrl) return; // solo cambió el #ancla
        ultimaUrl = url;
        // Las pestañas que viven en la página siguen a la dirección.
        const pestana = new URL(url).searchParams.get('pestana');
        if (window.panelCatalogo && window.panelCatalogo.elegirPestana) window.panelCatalogo.elegirPestana(pestana, { sinHistorial: true });
        const estado = e.state || {};
        const anterior = estadoVisto;
        estadoVisto = estado;
        const exteriores = () => zonas().filter((c) => visible(c) && !c.parentElement.closest('[data-parcial]'));
        const pagina = zonaPagina();
        let cajas;
        // Si la entrada era de otra página (otra pestaña del módulo), se cambia la página entera.
        if (pagina && 'raiz' in estado && estado.raiz !== raizActual()) cajas = [pagina];
        else {
            // La misma página: cambia la zona de esta entrada o, si es la primera, la que cambió la que se deja.
            const nombre = [estado.parcial, anterior.parcial].find((n) => n && zona(n));
            cajas = nombre ? [zona(nombre)] : exteriores();
        }
        cajas.forEach((caja) => {
            formulariosDe(caja.dataset.parcial).forEach((f) => sincronizar(f, url));
            mostrar(caja, url, { historial: null });
        });
    });

    // ------------------------------------------------ En vivo
    const pendientes = new Set();
    // Con un modal abierto no se cambia lo de atrás; la zona que vive dentro
    // del modal (la hoja de vida de una herramienta) sí se refresca.
    const ocupado = (caja) => (document.querySelector('dialog[open]') && !caja.closest('dialog[open]')) || document.hidden
        || Date.now() - ultimaTecla < ESCRIBIENDO;
    // Un campo de la zona que ya no tiene lo que trajo el servidor (un motivo,
    // una resolución a medio escribir): refrescar lo borraría. Los filtros que
    // viajan con la zona no cuentan: se aplican al cambiar.
    const editada = (caja) => [...caja.querySelectorAll('input, textarea, select')].some((c) => {
        if (c.disabled || !c.name || c.closest('form[data-parcial-form], form[data-parcial-filtros]')) return false;
        if (c.type === 'checkbox' || c.type === 'radio') return c.checked !== c.defaultChecked;
        if (c.tagName === 'SELECT') {
            // Sin «selected» en el HTML, lo que trae el servidor es la primera opción.
            const marcada = [...c.options].findIndex((o) => o.defaultSelected);
            return c.multiple ? [...c.options].some((o) => o.selected !== o.defaultSelected) : c.selectedIndex !== Math.max(marcada, 0);
        }
        return c.type !== 'hidden' && c.value !== c.defaultValue;
    });
    const refrescar = (caja) => {
        if (ocupado(caja) || caja.classList.contains('cargando') || editada(caja)) { pendientes.add(caja); return; }
        pendientes.delete(caja);
        mostrar(caja, location.href, { silencioso: true, fresco: true });
    };
    let temporizador = null;
    const refrescarPendientes = () => {
        clearTimeout(temporizador);
        temporizador = setTimeout(() => [...pendientes].forEach(refrescar), 350);
    };
    const temasDe = (caja) => (caja.dataset.parcialVivo || '').split(/\s+/).filter(Boolean);
    const vivas = () => zonas().filter((c) => temasDe(c).length && visible(c));
    const avisar = (tema) => {
        const tocadas = zonas().filter((c) => tema === '*' ? temasDe(c).length : temasDe(c).includes(tema));
        if (!tocadas.length) return;
        cache.clear(); // lo precargado ya no sirve
        tocadas.forEach((c) => pendientes.add(c));
        refrescarPendientes();
    };
    if (window.panelEnVivo) window.panelEnVivo.escuchar((aviso) => avisar(aviso.tema));
    // Lo que quedó pendiente se hace al cerrar el modal, al dejar de escribir o al volver a la pestaña.
    document.addEventListener('close', () => { if (pendientes.size) refrescarPendientes(); }, true);
    document.addEventListener('focusout', () => { if (pendientes.size) setTimeout(refrescarPendientes, ESCRIBIENDO); });
    setInterval(() => { if (pendientes.size) refrescarPendientes(); }, ESCRIBIENDO * 2);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) return;
        vivas().forEach((c) => pendientes.add(c));
        cache.clear();
        refrescarPendientes();
    });
    // Respaldo: sin conexión en vivo, cada minuto.
    setInterval(() => {
        if (document.hidden || (window.panelEnVivo && window.panelEnVivo.conectado)) return;
        vivas().forEach((c) => pendientes.add(c));
        cache.clear();
        refrescarPendientes();
    }, RESPALDO);

    // ------------------------------------------------ Al entrar
    // Si alguien llegó con ?parcial= en la dirección, se quita. La entrada recuerda su página.
    anotar(() => history.replaceState({ ...(history.state || {}), raiz: raizActual() }, '', limpia(location.href)));
    document.querySelectorAll('form[data-parcial-filtros]').forEach(revisarQuitar);
    zonas().filter(visible).forEach(precargar);
    // Al cambiar de pestaña en la página, se precargan los vecinos de la que se ve.
    document.addEventListener('click', (e) => {
        if (e.target.closest && e.target.closest('[data-pestana]')) setTimeout(() => zonas().filter(visible).forEach(precargar), 0);
    });

    window.panelParcial = {
        mostrar: (nombre, href, opciones) => { const c = zona(nombre); if (c) mostrar(c, href || location.href, opciones); },
        refrescar: (nombre) => { const c = zona(nombre); if (c) { cache.clear(); refrescar(c); } },
        olvidar: () => cache.clear(),
        // Pedir un pedazo antes de mostrarlo (al pasar el mouse por su enlace).
        precargar: (nombre, href) => { if (zona(nombre)) pedir(href, nombre).catch(() => {}); },
    };
})();
