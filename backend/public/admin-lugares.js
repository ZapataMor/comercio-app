// Lugares cercanos (panel del administrador): tocar el mapa o arrastrar el pin
// oscuro llena la latitud y la longitud; los guardados se ven como puntos grises.
(() => {
    const caja = document.getElementById('mapa-lugares');
    const estado = document.getElementById('lugares-estado');
    const lat = document.getElementById('lugar-lat');
    const lng = document.getElementById('lugar-lng');
    if (!window.L) {
        estado.textContent = 'No se pudo cargar el mapa. Puedes escribir la latitud y la longitud.';
        return;
    }

    const mapa = L.map(caja, {scrollWheelZoom: false}).setView([11.378, -72.24], 14);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {attribution: '© OpenStreetMap contributors', maxZoom: 19})
        .on('tileerror', () => { estado.textContent = 'No se pudo cargar parte del mapa. Revisa tu conexión.'; }).addTo(mapa);

    const guardados = JSON.parse(caja.dataset.lugares || '[]');
    for (const l of guardados) {
        L.circleMarker([l.lat, l.lng], {radius: 7, color: '#fff', weight: 2, fillColor: l.activo ? '#7A7266' : '#C9BEAD', fillOpacity: 1})
            .bindTooltip(l.nombre + (l.activo ? '' : ' (oculto)')).addTo(mapa);
    }

    const icono = L.divIcon({className: 'transporte-pin', html: '<span>+</span>', iconSize: [30, 30], iconAnchor: [15, 15]});
    let pin = null;
    const fijar = (p, mover) => {
        lat.value = p.lat.toFixed(7);
        lng.value = p.lng.toFixed(7);
        if (!pin) {
            pin = L.marker(p, {draggable: true, icon: icono}).addTo(mapa);
            pin.on('dragend', () => fijar(pin.getLatLng(), false));
        }
        pin.setLatLng(p);
        if (mover) mapa.panTo(p);
        estado.textContent = 'Punto marcado. Revisa el nombre y toca el botón para guardarlo.';
    };

    mapa.on('click', (e) => fijar(e.latlng, false));
    // Si se escriben a mano, el pin va a ese punto.
    const escrito = () => {
        const p = {lat: Number(lat.value), lng: Number(lng.value)};
        if (lat.value !== '' && lng.value !== '' && Number.isFinite(p.lat) && Number.isFinite(p.lng)) fijar(p, true);
    };
    lat.addEventListener('change', escrito);
    lng.addEventListener('change', escrito);

    if (lat.value !== '' && lng.value !== '') {
        fijar({lat: Number(lat.value), lng: Number(lng.value)}, false);
        mapa.setView(pin.getLatLng(), 17);
        estado.textContent = '';
    } else if (guardados.length) {
        mapa.fitBounds(guardados.map((l) => [l.lat, l.lng]), {padding: [40, 40], maxZoom: 16});
    }
})();
