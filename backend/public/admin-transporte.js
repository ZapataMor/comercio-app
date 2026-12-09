// Tarifas de transporte (panel del administrador): el precio de ejemplo se
// recalcula al escribir, y cada sitio se mueve arrastrando su pin (Leaflet).
(() => {
    const tarifas = document.getElementById('form-tarifas');
    const redondeo = Number(tarifas.dataset.redondeo);
    const kmh = Number(tarifas.dataset.kmh);
    const redondear = (n) => Math.round(n / redondeo) * redondeo;
    const pesos = (n) => '$' + n.toLocaleString('es-CO');

    // La misma cuenta de App\Support\TarifaViaje::sugerido().
    const calcular = () => {
        const deNoche = tarifas.elements['noche[activo]'].value === '1' ? Number(tarifas.elements['noche[pct]'].value) : 0;
        for (const fila of tarifas.querySelectorAll('[data-vehiculo]')) {
            const t = {};
            for (const campo of fila.querySelectorAll('[data-campo]')) t[campo.dataset.campo] = Number(campo.value);
            for (const celda of fila.querySelectorAll('[data-km]')) {
                const km = Number(celda.dataset.km);
                const precio = Math.max(t.minima, redondear(t.base + t.km * km + t.minuto * km / kmh * 60));
                celda.textContent = pesos(precio);
                if (deNoche > 0) {
                    const noche = document.createElement('small');
                    noche.textContent = 'Noche ' + pesos(redondear(precio * (100 + deNoche) / 100));
                    celda.append(noche);
                }
            }
        }
    };
    tarifas.addEventListener('input', calcular);
    calcular();

    const form = document.getElementById('form-lugares');
    const lista = document.getElementById('lugares');
    const agregar = document.getElementById('agregar-lugar');
    const estado = document.getElementById('lugares-estado');
    const pines = new Map();
    const filas = () => [...lista.querySelectorAll('[data-lugar]')];
    const dato = (fila, nombre) => fila.querySelector('[data-dato="' + nombre + '"]');
    const punto = (fila) => {
        const lat = dato(fila, 'lat').value, lng = dato(fila, 'lng').value;
        return lat !== '' && lng !== '' ? [Number(lat), Number(lng)] : null;
    };

    let mapa = null;
    if (window.L) {
        mapa = L.map('mapa-lugares', {scrollWheelZoom: false}).setView([11.378, -72.24], 13);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {attribution: '© OpenStreetMap contributors', maxZoom: 19})
            .on('tileerror', () => { estado.textContent = 'No se pudo cargar parte del mapa. Revisa tu conexión.'; }).addTo(mapa);
    } else {
        estado.textContent = 'No se pudo cargar el mapa. Puedes escribir la latitud y la longitud.';
    }

    // El número del pin y el de la fila son el mismo; el orden de las filas es el de la app.
    const pintar = () => {
        const todas = filas();
        todas.forEach((fila, i) => {
            fila.querySelector('[data-numero]').textContent = i + 1;
            fila.querySelector('[data-subir]').disabled = i === 0;
            fila.querySelector('[data-quitar]').disabled = todas.length === 1;
            for (const campo of fila.querySelectorAll('[name]')) campo.name = campo.name.replace(/^lugares\[[^\]]*\]/, 'lugares[' + i + ']');
            const donde = punto(fila);
            if (!mapa || !donde) return;
            let pin = pines.get(fila);
            if (!pin) {
                pin = L.marker(donde, {draggable: true}).addTo(mapa);
                pin.on('dragend', () => {
                    const p = pin.getLatLng();
                    dato(fila, 'lat').value = p.lat.toFixed(6);
                    dato(fila, 'lng').value = p.lng.toFixed(6);
                    estado.textContent = 'Moviste «' + (dato(fila, 'nombre').value || 'sitio nuevo') + '». Toca «Guardar sitios» para que quede.';
                });
                pines.set(fila, pin);
            }
            pin.setLatLng(donde);
            pin.setIcon(L.divIcon({className: 'transporte-pin', html: '<span>' + (i + 1) + '</span>', iconSize: [30, 30], iconAnchor: [15, 15]}));
        });
        agregar.disabled = todas.length >= Number(form.dataset.max);
    };

    const ver = (fila) => {
        const donde = punto(fila);
        if (!mapa || !donde) return;
        mapa.setView(donde, 17);
        document.getElementById('mapa-lugares').scrollIntoView({block: 'center', behavior: 'smooth'});
    };

    lista.addEventListener('click', (e) => {
        const fila = e.target.closest('[data-lugar]');
        if (!fila) return;
        if (e.target.closest('[data-ver]')) ver(fila);
        if (e.target.closest('[data-subir]') && fila.previousElementSibling) {
            fila.previousElementSibling.before(fila);
            pintar();
        }
        if (e.target.closest('[data-quitar]')) {
            pines.get(fila)?.remove();
            pines.delete(fila);
            fila.remove();
            estado.textContent = 'Quitaste un sitio. Toca «Guardar sitios» para que quede.';
            pintar();
        }
    });
    lista.addEventListener('change', pintar);
    agregar.addEventListener('click', () => {
        lista.append(document.getElementById('lugar-nuevo').content.cloneNode(true));
        const fila = filas().at(-1);
        // El pin nuevo sale donde se está mirando el mapa.
        const centro = mapa ? mapa.getCenter() : {lat: 11.378, lng: -72.24};
        dato(fila, 'lat').value = centro.lat.toFixed(6);
        dato(fila, 'lng').value = centro.lng.toFixed(6);
        pintar();
        dato(fila, 'nombre').focus();
        estado.textContent = 'Arrastra el pin ' + filas().length + ' hasta el sitio nuevo.';
    });

    // Son dos formularios: guardar uno recarga la página y perdería lo cambiado en el otro.
    const avisarSiSePierde = (guardado, otro, texto) => {
        const copia = () => new URLSearchParams(new FormData(otro)).toString();
        const inicial = copia();
        guardado.addEventListener('submit', (e) => {
            if (copia() === inicial || window.confirm(texto)) return;
            e.preventDefault();
            e.stopPropagation();
        });
    };

    pintar();
    avisarSiSePierde(tarifas, form, 'También cambiaste los sitios y no los has guardado: se perderían. ¿Guardar solo las tarifas?');
    avisarSiSePierde(form, tarifas, 'También cambiaste las tarifas y no las has guardado: se perderían. ¿Guardar solo los sitios?');
    const puntos = filas().map(punto).filter(Boolean);
    if (mapa && puntos.length) mapa.fitBounds(puntos, {padding: [40, 40], maxZoom: 16});
})();
