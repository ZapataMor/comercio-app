// Mapa de Negocios del administrador (Leaflet).
//
// Los puntos vienen en #negocios-map-data, dentro de la zona «resultados»: al
// filtrar o refrescar en vivo (panel-parcial.js) llega otra lista y aquí se
// vuelven a pintar los marcadores. El mapa no se vuelve a crear.
(() => {
    const status = document.getElementById('negocios-map-status');
    const container = document.getElementById('mapa-negocios');
    const SIN_MAPA = 'No se pudo cargar el mapa. Los negocios siguen disponibles en las tarjetas.';
    if (!window.L) {
        status.textContent = SIN_MAPA;
        // Un refresco copia el texto de la lista nueva: el aviso de que no hay mapa se mantiene.
        document.addEventListener('parcial:cargado', () => { status.textContent = SIN_MAPA; });
        return;
    }
    const map = L.map(container, {scrollWheelZoom: false}).setView([11.378, -72.24], 13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors', maxZoom: 19
    }).on('tileerror', () => {
        status.textContent = 'No se pudo cargar parte del mapa. Revisa tu conexión; las tarjetas siguen disponibles.';
    }).addTo(map);
    const capa = L.layerGroup().addTo(map);
    const markers = new Map();

    // encuadrar: al entrar y al filtrar se ajusta la vista a los puntos; en un
    // refresco en vivo no, para no mover el mapa que se está mirando.
    const pintar = (encuadrar) => {
        const datos = document.getElementById('negocios-map-data');
        const negocios = datos ? JSON.parse(datos.textContent) : [];
        capa.clearLayers();
        markers.clear();
        const points = [];
        for (const negocio of negocios) {
            const point = [negocio.lat, negocio.lng];
            points.push(point);
            const popup = document.createElement('div');
            const title = document.createElement('strong');
            title.textContent = negocio.nombre;
            const detail = document.createElement('p');
            detail.textContent = (negocio.activo ? 'Abierto' : 'Cerrado') + ' · ' + (negocio.direccion || 'Sin dirección registrada');
            const link = document.createElement('a');
            link.href = negocio.url;
            link.textContent = 'Ver negocio →';
            popup.append(title, detail, link);
            const marker = L.marker(point, {
                title: negocio.nombre,
                icon: L.divIcon({className: 'negocio-pin', html: '<span class="' + (negocio.activo ? 'abierto' : 'cerrado') + '"></span>', iconSize: [24,24], iconAnchor: [12,12]})
            }).bindPopup(popup);
            capa.addLayer(marker);
            markers.set(String(negocio.id), marker);
        }
        if (encuadrar && points.length) map.fitBounds(points, {padding: [32,32], maxZoom: 16});
        // «Ver en mapa» aparece solo en las tarjetas que tienen su punto.
        document.querySelectorAll('[data-negocio-id]').forEach((button) => { button.hidden = !markers.has(button.dataset.negocioId); });
    };

    // Un solo oyente para las tarjetas de hoy y las que lleguen después.
    document.addEventListener('click', (e) => {
        const button = e.target.closest && e.target.closest('[data-negocio-id]');
        const marker = button && markers.get(button.dataset.negocioId);
        if (!marker) return;
        container.scrollIntoView({behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center'});
        map.setView(marker.getLatLng(), 17);
        marker.openPopup();
    });
    document.addEventListener('parcial:cargado', (e) => {
        if (e.detail && e.detail.nombre === 'resultados') pintar(!e.detail.silencioso);
    });
    pintar(true);
})();
