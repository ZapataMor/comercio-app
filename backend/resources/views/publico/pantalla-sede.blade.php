{{--
    Pantalla de la sede (PantallaSedeController@ver): queda abierta todo el día
    en una tablet o un computador del taller. El código QR cambia solo; el
    trabajador lo escanea con su app al llegar y al salir, y aquí sale un
    saludo corto con su nombre. Sin datos de nadie más: está a la vista de todos.
--}}
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <meta name="referrer" content="no-referrer">
    <title>{{ $pantalla ? 'Llegadas · '.$pantalla->sede->nombre : 'Pantalla no activa' }} · Vitrina</title>
    <link rel="icon" type="image/svg+xml" href="{{ asset('images/vitrina-mark.svg') }}">
    <link rel="stylesheet" href="{{ asset('brand.css') }}">
    <link rel="stylesheet" href="{{ asset('sitio.css') }}?v={{ filemtime(public_path('sitio.css')) }}">
    <link rel="stylesheet" href="{{ asset('pantalla-sede.css') }}?v={{ filemtime(public_path('pantalla-sede.css')) }}">
    <script src="{{ asset('web-theme.js') }}"></script>
</head>
<body class="sitio pantalla-sede">
@if (! $pantalla)
    <main class="pantalla-inactiva">
        <x-vitrina-logo :height="40" />
        <h1>Esta pantalla no está activa</h1>
        <p>La quitaron desde el panel o se borró la información del navegador. Para volver a mostrar el código, entra al panel en este equipo: <strong>Trabajadores → Llegadas → Pantalla de la sede</strong> y toca «Abrir la pantalla en este equipo».</p>
        <a class="boton boton-acento" href="{{ route('login') }}">Entrar al panel</a>
    </main>
@else
    <header class="pantalla-barra">
        <x-vitrina-logo :height="34" />
        <div class="pantalla-donde">
            <strong>{{ $pantalla->negocio->nombre }}</strong>
            <span>📍 {{ $pantalla->sede->nombre }}</span>
        </div>
        <button type="button" class="pantalla-completa" id="completa" aria-label="Pantalla completa">⛶ Pantalla completa</button>
    </header>

    <main class="pantalla-cuerpo">
        <section class="pantalla-texto">
            <p class="pantalla-reloj" id="reloj" aria-live="off">{{ now()->format('g:i') }}</p>
            <p class="pantalla-fecha">{{ ucfirst(now()->locale('es')->translatedFormat('l j \d\e F')) }}</p>
            <h1>Marca tu llegada y tu salida</h1>
            <ol class="pantalla-pasos">
                <li>Abre <strong>Vitrina</strong> en tu celular.</li>
                <li>En tu Inicio, toca <strong>«Escanear el código»</strong>.</li>
                <li>Apunta la cámara a este cuadro (o escribe el código de abajo).</li>
            </ol>
        </section>

        <section class="pantalla-qr-caja" aria-label="Código para marcar la llegada">
            <div class="pantalla-qr" id="qr" role="img" aria-label="Código QR que cambia cada {{ $estado['ventana'] }} segundos"></div>
            <div class="pantalla-tiempo" aria-hidden="true"><span id="barra"></span></div>
            <p class="pantalla-nota" id="nota">El código cambia cada {{ $estado['ventana'] }} segundos: una foto no sirve.</p>
            {{-- Si la cámara no lee el QR, se escribe esto en la app. --}}
            <div class="pantalla-escrito">
                <span>¿No te lee la cámara? Escribe:</span>
                <strong id="escrito" aria-live="off">{{ $estado['escrito'] }}</strong>
            </div>
        </section>
    </main>

    {{-- Saludo de quien acaba de marcar: su nombre y la hora, nada más. --}}
    <div class="pantalla-saludo" id="saludo" role="status" aria-live="polite" hidden>
        <span class="pantalla-saludo-icono" aria-hidden="true">✓</span>
        <p id="saludo-titulo"></p>
        <p id="saludo-detalle"></p>
    </div>

    <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>
    <script>
    (function () {
        var URL_ESTADO = @json(route('pantalla.estado'));
        var estado = @json($estado);
        var caja = document.getElementById('qr'), barra = document.getElementById('barra'), nota = document.getElementById('nota');
        var saludo = document.getElementById('saludo'), qr = null, ultimoQr = null, vistas = {}, cola = [], mostrando = false;
        var hasta = Date.now() + estado.segundos * 1000, fallos = 0;

        function pintar(texto) {
            if (texto === ultimoQr) return;
            ultimoQr = texto;
            if (typeof QRCode === 'undefined') { setTimeout(function () { ultimoQr = null; pintar(texto); }, 500); return; }
            var lado = Math.min(caja.clientWidth || 360, 420);
            if (qr) { qr.makeCode(texto); return; }
            qr = new QRCode(caja, { text: texto, width: lado, height: lado, colorDark: '#1F1B16', colorLight: '#FFFFFF', correctLevel: QRCode.CorrectLevel.M });
        }

        function aplicar(d) {
            estado = d;
            hasta = Date.now() + d.segundos * 1000;
            pintar(d.qr);
            document.getElementById('escrito').textContent = d.escrito;
            (d.marcas || []).forEach(function (m) {
                if (vistas[m.id]) return;
                vistas[m.id] = true;
                cola.push(m);
            });
            siguienteSaludo();
        }

        function siguienteSaludo() {
            if (mostrando || !cola.length) return;
            var m = cola.shift();
            mostrando = true;
            document.getElementById('saludo-titulo').textContent = (m.accion === 'llegada' ? '¡Hola, ' : '¡Hasta luego, ') + m.nombre + '!';
            document.getElementById('saludo-detalle').textContent = (m.accion === 'llegada' ? 'Llegada ' : 'Salida ') + m.hora;
            saludo.hidden = false;
            saludo.classList.toggle('salida', m.accion === 'salida');
            setTimeout(function () { saludo.hidden = true; mostrando = false; siguienteSaludo(); }, cola.length ? 2500 : 5000);
        }

        function preguntar() {
            fetch(URL_ESTADO, { headers: { 'Accept': 'application/json' }, credentials: 'same-origin', cache: 'no-store' })
                .then(function (r) {
                    if (r.status === 410) { location.reload(); throw new Error('inactiva'); }
                    if (!r.ok) throw new Error('error');
                    return r.json();
                })
                .then(function (d) { fallos = 0; document.body.classList.remove('sin-conexion'); nota.textContent = 'El código cambia cada ' + d.ventana + ' segundos: una foto no sirve.'; aplicar(d); })
                .catch(function () {
                    // Sin internet el código se vence: se tapa para que nadie escanee uno que ya no sirve.
                    if (++fallos >= 3) { document.body.classList.add('sin-conexion'); nota.textContent = 'Sin conexión a internet. Revisando de nuevo…'; }
                });
        }

        function marcarTiempo() {
            var resta = Math.max(0, hasta - Date.now()), total = estado.ventana * 1000;
            barra.style.width = (100 * resta / total) + '%';
            var ahora = new Date(), h = ahora.getHours() % 12 || 12, mi = String(ahora.getMinutes()).padStart(2, '0');
            document.getElementById('reloj').textContent = h + ':' + mi + ' ' + (ahora.getHours() < 12 ? 'a. m.' : 'p. m.');
        }

        pintar(estado.qr);
        aplicar(estado);
        marcarTiempo();
        setInterval(marcarTiempo, 250);
        setInterval(preguntar, 3000);

        // Que la tablet no se apague mientras muestra el código (si el navegador lo permite).
        function despierta() { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(function () {}); }
        despierta();
        document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { despierta(); preguntar(); } });

        document.getElementById('completa').addEventListener('click', function () {
            var el = document.documentElement;
            if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen().catch(function () {});
        });
        // Un día entero abierta: se recarga en la madrugada por si hubo cambios en la página.
        setTimeout(function () { location.reload(); }, 12 * 3600 * 1000);
    })();
    </script>
@endif
</body>
</html>
