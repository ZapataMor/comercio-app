// Cambios en vivo del panel web (Reverb, con el cliente de Pusher).
//
// Una sola conexión por página, al canal privado del negocio que se mira
// (negocio.{id}). La web no tiene el token de la app: se autoriza con la
// sesión en /negocio/en-vivo/auth (EnVivoWebController), que solo firma ese
// canal. Por ahí llegan pedidos, citas, equipo, tareas, catálogo e
// inventario; cada aviso dice solo QUÉ cambió ({ tema, negocio_id, … }) y
// quien lo escucha vuelve a pedir lo que muestra (con sus permisos).
//
// Uso: window.panelEnVivo.escuchar((aviso) => { … }).
// Al reconectarse después de un corte se avisa { tema: '*' }: pudo cambiar
// cualquier cosa mientras no había conexión.
// Sin Reverb (o sin configuración) no pasa nada: `conectado` queda en falso
// y cada página usa su refresco de respaldo.
(() => {
    const oyentes = [];
    let conectado = false;
    let estuvoConectado = false;

    const avisar = (aviso) => oyentes.forEach((fn) => {
        try { fn(aviso || {}); } catch (_) { /* un oyente que falla no apaga a los demás */ }
    });

    window.panelEnVivo = {
        escuchar(fn) { if (typeof fn === 'function') oyentes.push(fn); },
        get conectado() { return conectado; },
    };

    const config = window.vitrinaEnVivo;
    if (!config || !config.clave || !config.negocio || typeof window.Pusher !== 'function') return;

    const csrf = (document.querySelector('meta[name="csrf-token"]') || {}).content || '';
    // Como la app: http://host:8000 -> ws://host:8080 (reverb:start);
    // https://host[:p] -> wss://host[:p] (el proxy pasa /app a Reverb).
    const tls = location.protocol === 'https:';
    const puerto = tls ? Number(location.port || 443) : config.puerto;
    try {
        const pusher = new window.Pusher(config.clave, {
            cluster: 'mt1', wsHost: location.hostname, wsPort: puerto, wssPort: puerto,
            forceTLS: tls, enabledTransports: ['ws', 'wss'], disableStats: true,
            channelAuthorization: {
                endpoint: config.auth, transport: 'ajax',
                headers: { 'X-CSRF-TOKEN': csrf, 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' },
            },
        });
        pusher.connection.bind('state_change', (s) => {
            conectado = s.current === 'connected';
            if (conectado && estuvoConectado) avisar({ tema: '*' });
            if (conectado) estuvoConectado = true;
        });
        pusher.subscribe('private-negocio.' + config.negocio).bind('cambio', avisar);
    } catch (_) { /* sin Reverb queda el respaldo de cada página */ }
})();
