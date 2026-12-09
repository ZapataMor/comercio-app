// Mapa del módulo de Pre-registros (administrador): casas, negocios y
// propiedades de lo que llegó del formulario público. Cada punto lleva al detalle.
(() => {
    const caja = document.getElementById('prereg-mapa');
    const estado = document.getElementById('prereg-mapa-estado');
    if (!caja) return;
    if (!window.L) {
        caja.hidden = true;
        estado.textContent = 'No se pudo cargar el mapa. La lista sigue disponible abajo.';
        return;
    }
    const COLORES = {casa: '#64748b', negocio: '#d98a0b', propiedad: '#176e59'};
    const mapa = L.map(caja, {scrollWheelZoom: false}).setView([11.378, -72.24], 13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {attribution: '© OpenStreetMap contributors', maxZoom: 19})
        .on('tileerror', () => { estado.textContent = 'No se pudo cargar parte del mapa. Revisa tu conexión.'; })
        .addTo(mapa);

    const puntos = JSON.parse(caja.dataset.puntos || '[]').filter((p) => Number.isFinite(+p.lat) && Number.isFinite(+p.lng));
    const texto = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
    for (const p of puntos) {
        L.circleMarker([+p.lat, +p.lng], {radius: 8, color: '#fff', weight: 2, fillColor: COLORES[p.tipo] || '#64748b', fillOpacity: 1})
            .bindPopup(`<strong>${texto(p.titulo)}</strong><br>${texto(p.texto)}<br><a href="${texto(p.url)}">Ver todo</a>`)
            .addTo(mapa);
    }
    if (puntos.length) mapa.fitBounds(puntos.map((p) => [+p.lat, +p.lng]), {padding: [40, 40], maxZoom: 16});
    else estado.textContent = 'Todavía no hay puntos en el mapa.';
})();
