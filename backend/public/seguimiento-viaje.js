/*
 * Seguir un viaje en vivo: pinta la recogida, el destino y al conductor, y
 * pregunta cada 10 segundos dónde va (menos si la pestaña está escondida).
 * Cuando el viaje termina o se cancela, deja de preguntar.
 */
(function () {
    const lienzo = document.getElementById('mapa');
    if (!lienzo || !window.L) return;
    const url = lienzo.dataset.estadoUrl;
    let datos = JSON.parse(lienzo.dataset.viaje);
    const ICONOS = {moto: '🏍️', motocarro: '🛺', taxi: '🚕', carro: '🚗', carga: '🚚'};

    const pin = (clase, texto) => L.divIcon({className: '', html: `<div class="seguimiento-pin ${clase}">${texto}</div>`, iconSize: [36, 36], iconAnchor: [18, 18]});
    const mapa = L.map(lienzo, {zoomControl: true, attributionControl: true});
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {attribution: '© OpenStreetMap', maxZoom: 19}).addTo(mapa);
    // De un viaje programado dentro del municipio no se sabe el sitio exacto.
    if (datos.origen.lat !== null) L.marker([datos.origen.lat, datos.origen.lng], {icon: L.divIcon({className: '', html: '<div class="seguimiento-pin origen"></div>', iconSize: [18, 18], iconAnchor: [9, 9]}), keyboard: false, title: 'Recogida'}).addTo(mapa);
    if (datos.parada) L.marker([datos.parada.lat, datos.parada.lng], {icon: L.divIcon({className: '', html: '<div class="seguimiento-pin origen"></div>', iconSize: [18, 18], iconAnchor: [9, 9]}), keyboard: false, title: 'Parada'}).addTo(mapa);
    if (datos.destino.lat !== null) L.marker([datos.destino.lat, datos.destino.lng], {icon: pin('destino', '⚑'), keyboard: false, title: 'Destino'}).addTo(mapa);
    let conductor = null;
    let encuadrado = false;

    function encuadrar() {
        const puntos = [datos.origen, datos.destino, datos.parada, datos.conductor].filter((p) => p && p.lat !== null).map((p) => [p.lat, p.lng]);
        mapa.fitBounds(puntos, {padding: [40, 40], maxZoom: 16});
    }

    function hace(segundos) {
        if (segundos < 90) return 'hace un momento';
        const min = Math.round(segundos / 60);
        return min < 60 ? `hace ${min} min` : 'hace más de una hora';
    }

    function pintar() {
        document.getElementById('estado-titulo').textContent = datos.titulo;
        document.getElementById('estado-detalle').textContent = datos.detalle;
        const senal = document.getElementById('estado-senal');
        const c = datos.conductor;
        if (c) {
            const punto = [c.lat, c.lng];
            if (conductor) conductor.setLatLng(punto);
            else conductor = L.marker(punto, {icon: pin('conductor', ICONOS[lienzo.dataset.vehiculo] || '🚗'), keyboard: false, title: 'El conductor', zIndexOffset: 1000}).addTo(mapa);
            // Sin señal hace rato: se dice, para no creer que está quieto.
            senal.hidden = c.hace_segundos < 120;
            senal.textContent = `Última ubicación ${hace(c.hace_segundos)}: puede que el celular del conductor esté sin señal.`;
        } else {
            senal.hidden = true;
            if (conductor) { conductor.remove(); conductor = null; }
        }
        if (!encuadrado) { encuadrar(); encuadrado = true; }
    }

    async function actualizar() {
        if (document.hidden) return;
        try {
            const r = await fetch(url, {headers: {Accept: 'application/json'}, cache: 'no-store'});
            if (r.status === 410) { location.reload(); return; }
            if (!r.ok) return;
            const nuevo = await r.json();
            // Terminó o se canceló: la página cambia (sin «En vivo»).
            if (nuevo.en_camino !== datos.en_camino) { location.reload(); return; }
            datos = nuevo;
            pintar();
        } catch (e) { /* sin internet: lo intenta en la próxima vuelta */ }
    }

    pintar();
    if (datos.en_camino) {
        setInterval(actualizar, 10000);
        document.addEventListener('visibilitychange', actualizar);
    }
})();
