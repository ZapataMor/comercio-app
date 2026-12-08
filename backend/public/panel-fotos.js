// Fotos del panel web: antes de enviar el formulario se achican en el
// navegador, igual que en la app (src/fotos.ts): lado mayor de 1600 px, JPEG.
// Una foto tomada con el celular pesa 4-8 MB: con datos móviles tarda en
// subir y el servidor rechaza las de más de 4 MB. Achicada queda en unos
// cientos de KB.
//
// Las que ya son livianas (JPG o PNG de hasta 600 KB y 1600 px) se suben tal
// cual, como hace el servidor (FotoOptimizada): un QR pequeño queda nítido.
// Si el navegador no puede (formato que no lee, navegador viejo), se sube la
// original: el servidor la acepta o explica por qué no.
(() => {
    const LADO_MAXIMO = 1600;
    const CALIDAD = 0.82;
    const LIVIANA = 600 * 1024;
    const enCurso = new Map(); // input -> promesa

    const leerImagen = (archivo) => new Promise((resolver, rechazar) => {
        const url = URL.createObjectURL(archivo);
        const img = new Image();
        // Los navegadores actuales enderezan la foto según su orientación EXIF al dibujarla.
        img.onload = () => { URL.revokeObjectURL(url); resolver(img); };
        img.onerror = () => { URL.revokeObjectURL(url); rechazar(new Error('No se pudo leer la imagen.')); };
        img.src = url;
    });

    const achicar = async (archivo) => {
        if (!archivo.type.startsWith('image/')) return archivo;
        const img = await leerImagen(archivo);
        const ancho = img.naturalWidth;
        const alto = img.naturalHeight;
        const lado = Math.max(ancho, alto);
        const comun = archivo.type === 'image/jpeg' || archivo.type === 'image/png';
        if (comun && lado <= LADO_MAXIMO && archivo.size <= LIVIANA) return archivo;

        const escala = Math.min(1, LADO_MAXIMO / lado);
        const lienzo = document.createElement('canvas');
        lienzo.width = Math.max(1, Math.round(ancho * escala));
        lienzo.height = Math.max(1, Math.round(alto * escala));
        const ctx = lienzo.getContext('2d');
        // JPEG no tiene transparencia: un PNG transparente queda sobre blanco.
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, lienzo.width, lienzo.height);
        ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height);
        const blob = await new Promise((r) => lienzo.toBlob(r, 'image/jpeg', CALIDAD));
        // Si por algo quedó más pesada, se sube la original.
        if (!blob || blob.size >= archivo.size) return archivo;
        const nombre = (archivo.name.replace(/\.[^.]+$/, '') || 'foto') + '.jpg';
        return new File([blob], nombre, { type: 'image/jpeg', lastModified: Date.now() });
    };

    const procesar = async (input) => {
        const originales = Array.from(input.files || []);
        if (originales.length === 0) return;
        try {
            const listos = await Promise.all(originales.map((a) => achicar(a).catch(() => a)));
            if (listos.every((a, i) => a === originales[i])) return;
            const lista = new DataTransfer();
            listos.forEach((a) => lista.items.add(a));
            input.files = lista.files;
        } catch {
            // Navegador sin DataTransfer: queda la original.
        }
    };

    document.addEventListener('change', (e) => {
        const input = e.target;
        if (!(input instanceof HTMLInputElement) || input.type !== 'file' || !(input.accept || '').includes('image')) return;
        const promesa = procesar(input).finally(() => { if (enCurso.get(input) === promesa) enCurso.delete(input); });
        enCurso.set(input, promesa);
    });

    // Si se envía mientras se achica una foto, se espera a que termine.
    document.addEventListener('submit', (e) => {
        const form = e.target;
        const pendientes = [...enCurso].filter(([input]) => input.form === form).map(([, p]) => p);
        if (pendientes.length === 0 || e.defaultPrevented) return;
        e.preventDefault();
        const boton = e.submitter || null;
        Promise.allSettled(pendientes).then(() => {
            if (form.requestSubmit) form.requestSubmit(boton && boton.form === form ? boton : undefined);
            else form.submit();
        });
    }, true);
})();
