# 🚀 Despliegue a producción (piloto)

Para ensayar localmente con Docker, HTTPS y una APK sin Metro, consulta
[PREPRODUCCION.md](PREPRODUCCION.md).

Qué hay que hacer para pasar de "corre en mi PC" a "la gente de Maicao la instala desde
Play Store". Complementa a `ENTORNO.md`, que cubre el entorno de desarrollo.

> iOS va después de Android (decisión del 2026-10-28). Esta guía cubre servidor + Android.

---

## 1. Checklist rápido

| # | Qué | Dónde | Hecho en el código |
|---|-----|-------|--------------------|
| 1 | Servidor con PHP 8.4, MySQL 8, HTTPS y un dominio | proveedor de hosting | ⏳ lo eliges tú |
| 2 | `.env` de producción (ver §3) | servidor | plantilla en `backend/.env.example` |
| 3 | Cola de push corriendo siempre (`queue:work`) | servidor (supervisor) | ✅ los push van en cola |
| 4 | Tareas programadas (`schedule:run` cada minuto) | servidor (cron) | ✅ |
| 4b | Cambios en vivo: Reverb corriendo siempre y `/app` del proxy hacia él | servidor (supervisor + nginx) | ✅ ver «Procesos» |
| 5 | Correo SMTP real (códigos de recuperar contraseña) | `.env` | ✅ flujo listo, falta el proveedor |
| 6 | Credenciales de Firebase en el servidor | `storage/app/firebase/` | ✅ |
| 7 | `API_URL_PRODUCCION` con el dominio real (HTTPS) | `frontend/src/config.ts` | ✅ por ahora el VPS de pruebas; cambiarlo al tener dominio propio |
| 8 | Llave de firma de Play Store | `frontend/android/keystore.properties` | ✅ Gradle la lee si existe |
| 9 | Política de privacidad y página para eliminar cuenta | `https://TU-DOMINIO/privacidad` y `/eliminar-cuenta` | ✅ |
| 10 | Datos del responsable y correo de contacto | `.env` (`VITRINA_*`) | ⏳ |
| 11 | `applicationId` definitivo (no se puede cambiar después de publicar) | `android/app/build.gradle` | ✅ `com.vitrinaapp` |
| 12 | Reporte de errores (Sentry, ver §6) | `.env`, `frontend/src/config.ts` y `frontend/android/sentry.properties` | ✅ listo en el código, falta la cuenta |

---

## 2. Servidor

Cualquier VPS con Linux sirve (DigitalOcean, Hetzner, Contabo, AWS Lightsail…), o un
servicio administrado para Laravel (Laravel Forge + VPS, Ploi, Laravel Cloud). Requisitos:

- PHP **8.4** con extensiones `pdo_mysql`, `mbstring`, `openssl`, `sodium`, `gd` (con soporte WebP: el paquete `php8.4-gd` de Ubuntu/Debian ya lo trae), `curl`, `zip`.
- MySQL 8 (base `comercio_api` o la que quieras).
- Nginx o Apache apuntando a `backend/public`.
- **HTTPS obligatorio**: Android bloquea `http://` en la versión final. Certificado gratis con Let's Encrypt.
- Un subdominio para la API, p. ej. `api.tudominio.co`.

### Primer despliegue

```bash
git clone https://github.com/ZapataMor/comercio-app.git
cd comercio-app/backend
composer install --no-dev --optimize-autoloader
cp .env.example .env        # y llénalo (ver §3)
php artisan key:generate
php artisan migrate --force
php artisan db:seed --class=RoleSeeder --force
php artisan db:seed --class=BarriosSeeder --force
php artisan storage:link
php artisan config:cache && php artisan route:cache && php artisan view:cache
```

### Fotos livianas

Toda foto que se sube (app o panel web) se guarda achicada a 1600 px y en WebP
(`App\Support\FotoOptimizada`). Para que el servidor la sirva rápido:

- Comprueba que GD tenga WebP: `php -r 'var_dump(function_exists("imagewebp"));'` debe decir `true`
  (si no, las fotos se guardan en JPEG, que pesa más).
- En el `server { }` de nginx, que el navegador y la app guarden las fotos en caché
  (tienen nombre al azar y no se reescriben):

```nginx
location ^~ /storage/ {
    try_files $uri =404;
    expires 30d;
    add_header Cache-Control "public, max-age=2592000";
}
```

- Una sola vez, para aligerar las fotos que se subieron antes (no cambia nombres ni la base de datos):

```bash
php artisan vitrina:aligerar-fotos --probar   # dice cuánto se ahorraría
php artisan vitrina:aligerar-fotos --force
```

> ⚠️ En producción **NO** corras `DemoUsersSeeder` ni `NegociosDemoSeeder` (crean cuentas con
> contraseña conocida). Crea el primer admin con `php artisan tinker`:
> `$u = App\Models\User::create(['name'=>'...','email'=>'...','password'=>'...']); $u->assignRole('administrador');`

### Cada actualización

La web es exclusiva del administrador. El registro público y las rutas `/pruebas`
se retiraron; `WEB_PRUEBAS_HABILITADAS` ya no tiene efecto y puede eliminarse del
`.env` del servidor. La API móvil, privacidad y eliminación de cuenta continúan
disponibles. Al desplegar esta actualización es necesario regenerar la caché de
rutas y vistas con los comandos siguientes para retirar también las rutas antiguas.

```bash
git pull
composer install --no-dev --optimize-autoloader
php artisan migrate --force
php artisan config:cache && php artisan route:cache && php artisan view:cache
php artisan queue:restart
php artisan schedule:interrupt
```

### Procesos que deben quedar corriendo

**Cola** (envía los push). Con supervisor, `/etc/supervisor/conf.d/vitrina-cola.conf`:

```ini
[program:vitrina-cola]
command=php /ruta/comercio-app/backend/artisan queue:work --tries=3 --max-time=3600
autostart=true
autorestart=true
user=www-data
stdout_logfile=/ruta/comercio-app/backend/storage/logs/cola.log
```

**Tareas programadas** (horarios de los negocios y vencer los pedidos que nadie aceptó). En `crontab -e` del usuario web:

```
* * * * * cd /ruta/comercio-app/backend && php artisan schedule:run >> /dev/null 2>&1
```

**Cambios en vivo** (Laravel Reverb: abrir/cerrar un negocio, pedidos, citas… se ven
al instante en los demás teléfonos). `/etc/supervisor/conf.d/vitrina-reverb.conf`:

```ini
[program:vitrina-reverb]
command=php /ruta/comercio-app/backend/artisan reverb:start --host=127.0.0.1 --port=8080
autostart=true
autorestart=true
user=www-data
stdout_logfile=/ruta/comercio-app/backend/storage/logs/reverb.log
```

Y en el `server { }` HTTPS de nginx, el WebSocket de la app (`wss://api.tudominio.co/app/...`):

```nginx
location /app/ {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "Upgrade";
    proxy_set_header Host $host;
    proxy_read_timeout 120s;
}
```

Si Reverb se cae la app sigue funcionando: cada pantalla vuelve a su refresco
periódico de respaldo hasta que el WebSocket reconecta.

---

## 3. `.env` de producción (lo que cambia respecto a desarrollo)

```dotenv
APP_NAME=Vitrina
APP_ENV=production
APP_DEBUG=false
APP_URL=https://api.tudominio.co
APP_LOCALE=es
APP_TIMEZONE=America/Bogota

DB_DATABASE=comercio_api
DB_USERNAME=...
DB_PASSWORD=...

QUEUE_CONNECTION=database

# Cambios en vivo (Reverb). El backend publica por la red interna; la app se
# conecta por wss al mismo dominio (nginx pasa /app a Reverb).
# REVERB_APP_KEY no es secreta y debe ser igual a EN_VIVO_KEY de frontend/src/config.ts.
BROADCAST_CONNECTION=reverb
REVERB_APP_ID=vitrina
REVERB_APP_KEY=...
REVERB_APP_SECRET=...   # secreta: genera una larga y aleatoria
REVERB_HOST=127.0.0.1
REVERB_PORT=8080
REVERB_SCHEME=http

# Correo real para los códigos de "olvidé mi contraseña" (Brevo, Mailgun, SES, Gmail SMTP…)
MAIL_MAILER=smtp
MAIL_HOST=...
MAIL_PORT=587
MAIL_USERNAME=...
MAIL_PASSWORD=...
MAIL_FROM_ADDRESS=no-responder@tudominio.co
MAIL_FROM_NAME="Vitrina"

# Firebase (push): el JSON de la cuenta de servicio, fuera de git
FIREBASE_CREDENTIALS=/ruta/comercio-app/backend/storage/app/firebase/service-account.json

# Reporte de errores (ver §6)
SENTRY_LARAVEL_DSN=...

# Datos que salen en la política de privacidad y en los correos
VITRINA_RESPONSABLE="Nombre de la persona o empresa responsable"
VITRINA_DOCUMENTO="C.C. o NIT como aparece en el RUT"
VITRINA_CORREO_CONTACTO=soporte@tudominio.co
VITRINA_CIUDAD="Maicao, La Guajira, Colombia"
# Obligatorios: el Decreto 1377 de 2013 exige que la política muestre la dirección
# y el teléfono del responsable. Vacíos, la política no los muestra.
VITRINA_DIRECCION="Calle 00 # 00-00, barrio, Maicao"
VITRINA_TELEFONO="300 000 0000"
```

> En desarrollo `MAIL_MAILER=log`: el código de recuperación aparece en
> `backend/storage/logs/laravel.log`.

---

## 4. App Android (versión final)

### 4.1 Apuntar al servidor

En `frontend/src/config.ts` cambia `API_URL_PRODUCCION` por tu dominio con HTTPS. La app usa
esa URL automáticamente en la versión final y la de desarrollo con Metro.

### 4.2 Crear la llave de subida (una sola vez)

Desde `frontend/android/app` (necesita el JDK 17 del entorno):

```bash
keytool -genkeypair -v -storetype PKCS12 -keystore vitrina-upload.keystore -alias vitrina-upload -keyalg RSA -keysize 2048 -validity 10000
```

Luego copia `frontend/android/keystore.properties.example` como `keystore.properties` y llena
las contraseñas que escogiste.

> 🔐 **Guarda la llave y sus contraseñas en un lugar seguro fuera del PC** (gestor de
> contraseñas + copia del archivo). Ni el `.keystore` ni `keystore.properties` se suben a git.
> Usa "Play App Signing" en la consola de Play: si pierdes la llave de subida se puede reponer.

### 4.3 Compilar el paquete para Play Store

```bash
cd frontend/android
./gradlew bundleRelease
```

Sale en `android/app/build/outputs/bundle/release/app-release.aab`. Antes de cada versión nueva
sube `versionCode` (y `versionName`) en `android/app/build.gradle`.

**R8** quita, optimiza y ofusca el código en `release` y `staging` (Play lo exige desde febrero de
2027). El debug no pasa por R8, así que una librería nativa nueva hay que probarla con el APK de
staging; si falla, su regla va en `android/app/proguard-rules.pro`. Probar siempre: abrir la app desde
un aviso con el proceso muerto, alarma de pedidos, mapa, escáner QR, elegir una foto, GPS en segundo
plano y Google. Un cierre nativo sale con nombres cortos (`r7.L`): se traducen con
`android/app/build/outputs/mapping/<variante>/mapping.txt` de esa misma compilación (el `.aab` ya lo lleva
para Play Console).

### 4.4 Ficha de Play Store

- **Política de privacidad**: `https://api.tudominio.co/privacidad`
- **Eliminación de cuenta** (obligatoria para apps con registro): `https://api.tudominio.co/eliminar-cuenta`
- Formulario de **Seguridad de los datos**: la app recoge nombre, correo, teléfono, dirección,
  historial de pedidos, identificadores del dispositivo (push), **ubicación precisa** e informes
  de errores (diagnóstico, enviados a Sentry); no recoge pagos.
  - La ubicación del domiciliario y del conductor se envía mientras trabajan, también con la app
    cerrada, con un servicio en primer plano y su notificación fija. La ven el cliente y el negocio
    (o el pasajero). No se pide `ACCESS_BACKGROUND_LOCATION`, y antes del permiso la app muestra su
    propio aviso con «Aceptar y compartir» (`AceptarUbicacion.tsx`).
  - Los informes de errores no llevan nombre, correo, teléfono ni el contenido de las peticiones.

---

## 5. Antes del piloto

- [ ] Elegir hosting y dominio; montar el servidor (§2) y el `.env` (§3).
- [ ] Revisar con un asesor los textos legales (`/privacidad`, `/aviso-de-privacidad`, `/terminos`, `/condiciones-de-membresia`, `/cookies`, `/cancelaciones`) y llenar `VITRINA_*`.
- [ ] Decidir el `applicationId` definitivo antes de la primera subida a Play Store. Si cambia,
      hay que registrar la app de nuevo en Firebase y reemplazar `android/app/google-services.json`.
- [ ] Crear la llave de subida (§4.2) y la cuenta de desarrollador de Google Play.
- [ ] Ajustar la tarifa de domicilio desde la app del admin.
- [ ] Activar el reporte de errores (§6).
- [ ] Prueba completa en un teléfono real con la versión final contra el servidor.

---

## 6. Reporte de errores (Sentry)

Ya está en el código, pero apagado hasta poner las direcciones. Avisa de los errores del servidor
y de los cierres inesperados de la app, en un mismo panel.

1. Crea una cuenta gratis en [sentry.io](https://sentry.io) y dos proyectos: `vitrina-api`
   (Laravel) y `vitrina-app` (React Native). Cada uno da una dirección llamada **DSN**.
2. **Servidor**: pon el DSN de `vitrina-api` en `.env` (`SENTRY_LARAVEL_DSN=...`), corre
   `php artisan config:cache` y luego `php artisan sentry:test`. El error de prueba debe salir
   en el panel.
3. **App**: pon el DSN de `vitrina-app` en `SENTRY_DSN`, en `frontend/src/config.ts`. No es secreto.
4. **Errores legibles**: copia `frontend/android/sentry.properties.example` como
   `sentry.properties` y llena la organización y un token de Sentry. Ese archivo **sí** es secreto
   y no se sube a git. Sin él la versión final compila, pero los errores de la app salen ilegibles.

> 🧪 La app solo envía errores en la versión final, no en desarrollo. Compruébalo una vez con
> esa versión antes del piloto.

---

## 7. Después de publicar

- [ ] **Copias de seguridad automáticas** de la base de datos y de las fotos, fuera del servidor.
      Las fotos de negocios y productos viven en `backend/storage/app/public`: si el servidor se
      pierde sin copia, se pierden con él.
