// Lugares cercanos (panel del administrador): tocar el mapa o arrastrar el pin
// oscuro llena la latitud y la longitud; «Ubicar en el mapa» lo pone en la
// dirección escrita; los guardados se ven como puntos grises.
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

    const direccion = document.getElementById('lugar-direccion');
    const ubicar = document.getElementById('lugar-ubicar');
    ubicar.addEventListener('click', async () => {
        const texto = direccion.value.trim();
        if (texto.length < 3) {
            estado.textContent = 'Escribe primero la dirección, por ejemplo: Calle 9 # 7-55.';
            return;
        }
        ubicar.disabled = true;
        try {
            const r = await fetch(ubicar.dataset.url + '?buscar=' + encodeURIComponent(texto), {headers: {Accept: 'application/json'}});
            if (!r.ok) throw new Error();
            const hallado = (await r.json()).resultados.find((x) => x.direccion);
            if (!hallado) {
                estado.textContent = 'No entendimos esa dirección. Escríbela así: Calle 9 # 7-55, o toca el mapa.';
                return;
            }
            fijar({lat: hallado.lat, lng: hallado.lng}, false);
            mapa.setView([hallado.lat, hallado.lng], 18);
            estado.textContent = hallado.nombre + (hallado.aproximado ? ': queda por aquí. Arrastra el pin hasta la entrada.' : '. Arrastra el pin si no quedó en la entrada.');
        } catch {
            estado.textContent = 'No se pudo buscar la dirección. Intenta de nuevo o toca el mapa.';
        } finally {
            ubicar.disabled = false;
        }
    });
    // «Enter» en la dirección la ubica, no guarda el formulario sin punto.
    direccion.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && lat.value === '') {
            e.preventDefault();
            ubicar.click();
        }
    });

    if (lat.value !== '' && lng.value !== '') {
        fijar({lat: Number(lat.value), lng: Number(lng.value)}, false);
        mapa.setView(pin.getLatLng(), 17);
        estado.textContent = '';
    } else if (guardados.length) {
        mapa.fitBounds(guardados.map((l) => [l.lat, l.lng]), {padding: [40, 40], maxZoom: 16});
    }
})();
