# 🍎 Compilar Vitrina en Mac (iOS)

Guía para llevar la app a iPhone: lo que **ya quedó listo** en el repo, lo que hay que
hacer **antes de ir a la Mac** (desde Windows) y el **paso a paso en la Mac**.

> La app de iOS solo se puede compilar en una Mac con Xcode. Todo lo demás (Firebase,
> cuenta de Apple, llaves) se puede adelantar desde Windows.

---

## 0. Resumen

| Cuándo | Qué | Obligatorio |
| ------ | --- | ----------- |
| ✅ Ya hecho | Proyecto de Xcode preparado (nombre, identificador, permisos, Firebase, módulos nativos) | — |
| 🪟 Ahora, en Windows | Subir `develop` a GitHub | Sí |
| 🪟 Ahora, en Windows | Agregar la app iOS en Firebase y guardar `GoogleService-Info.plist` en el repo | **Sí** (sin él no compila) |
| 🪟 Ahora, en Windows | Inscribirse en el Apple Developer Program (99 USD/año) | Solo para push, TestFlight y App Store |
| 🪟 Ahora, en Windows | Crear la llave APNs y subirla a Firebase | Solo para push |
| 🪟 Ahora, en Windows | Llevar los archivos secretos que no están en git (USB o gestor de contraseñas) | Si el backend va a correr en la Mac |
| 🍎 En la Mac | Instalar Xcode, Homebrew, Node 22, Ruby, CocoaPods | Sí |
| 🍎 En la Mac | Clonar, `npm ci`, `bundle install`, `npm run pods` | Sí |
| 🍎 En la Mac | Levantar el backend (en la Mac, en el PC o el VPS) | Sí |
| 🍎 En la Mac | Correr en el simulador; luego en un iPhone | Sí |

---

## 1. Lo que ya quedó listo en el repo

Todo en `frontend/ios/`:

| Cambio | Dónde | Para qué |
| ------ | ----- | -------- |
| Nombre visible **Vitrina** e idioma español | `ComercioApp/Info.plist` | Lo que se ve bajo el ícono y en los diálogos del sistema |
| Identificador **`com.comercioapp`** (Android usa `com.vitrinaapp`) | `project.pbxproj` | Firebase, firma y App Store lo usan |
| Solo iPhone (`TARGETED_DEVICE_FAMILY = 1`) | `project.pbxproj` | La app es vertical de teléfono; evita que Apple exija capturas y diseño de iPad |
| Permiso de **cámara** (QR del panel web y de llegadas) | `Info.plist` | Sin el texto, iOS cierra la app al abrir la cámara |
| Avisos en segundo plano (`remote-notification`) | `Info.plist` | Que los push de datos lleguen con la app en el fondo |
| `ITSAppUsesNonExemptEncryption = NO` | `Info.plist` | La app solo usa HTTPS; evita la pregunta de exportación en cada subida |
| Firebase al arrancar (`FirebaseApp.configure()`) | `ComercioApp/AppDelegate.swift` | Los push y el JS de `pushNotifications.ts` lo necesitan |
| Frameworks estáticos para Firebase | `Podfile` | Requisito de React Native Firebase en iOS |
| Módulos nativos **EnvironmentConfig** y **Portapapeles** | `ComercioApp/VitrinaModulos.m` | Los mismos de Android: URL del servidor al compilar y copiar el número de Nequi |
| Opción `VITRINA_API_URL` | `project.pbxproj` + `Info.plist` | El equivalente iOS de `-PstagingApiUrl` (ver §4) |
| Referencia a `GoogleService-Info.plist` | `project.pbxproj` | El archivo lo pones tú (§2.2); Xcode ya sabe incluirlo |
| El token de push se registra como `ios` | `src/api.ts` | El backend ya aceptaba `android` e `ios` |
| Script `npm run pods` | `frontend/package.json` | `bundle exec pod install` dentro de `ios/` |

Las fuentes (Sora + Inter) y los íconos de la app ya estaban en el proyecto de Xcode.

---

## 2. Antes de ir a la Mac (desde Windows)

### 2.1 Subir `develop` a GitHub

La Mac va a clonar el repo; lo que no esté en GitHub no llega.

```powershell
cd C:\dev\comercio-app
git push origin develop
```

### 2.2 Firebase: agregar la app de iOS ⚠️ obligatorio

1. Entra a <https://console.firebase.google.com> → proyecto **miproyecto-48045** (el mismo
   del `google-services.json` de Android).
2. **Configuración del proyecto** (engranaje) → **Tus apps** → **Agregar app** → **iOS**.
3. **ID del paquete de Apple:** `com.comercioapp`. Apodo: `Vitrina iOS`. El *App Store ID*
   déjalo vacío.
4. Descarga **`GoogleService-Info.plist`** y guárdalo exactamente aquí:

   ```
   C:\dev\comercio-app\frontend\ios\ComercioApp\GoogleService-Info.plist
   ```

5. Los pasos siguientes del asistente de Firebase (agregar el SDK, código de
   inicialización) **sáltalos**: ya están hechos.
6. Súbelo a git (no es secreto, igual que `google-services.json`):

   ```powershell
   cd C:\dev\comercio-app
   git add frontend/ios/ComercioApp/GoogleService-Info.plist
   git commit -m "iOS: GoogleService-Info.plist de Firebase"
   git push origin develop
   ```

> Sin este archivo Xcode falla con *Build input file cannot be found:
> …/GoogleService-Info.plist*. Y aunque compilara, la app se cerraría al abrir: el
> JavaScript usa Firebase desde el arranque.

### 2.3 Cuenta de Apple

| Para | Qué cuenta hace falta |
| ---- | --------------------- |
| Probar en el **simulador** de la Mac | Ninguna |
| Probar en **tu iPhone** sin push | Apple ID gratis (la app instalada dura 7 días; luego se vuelve a instalar desde Xcode) |
| **Push** en iPhone, **TestFlight**, **App Store** | **Apple Developer Program**: 99 USD/año |

Si vas a publicar o probar push, inscríbete **ya**, porque Apple tarda de horas a un par
de días en aprobar:

1. Apple ID con **verificación en dos pasos** activa.
2. <https://developer.apple.com/programs/enroll/> → **Individual / persona natural**
   (la misma lógica que la cuenta de Play: a tu nombre).
3. Paga con tarjeta internacional. Si la rechazan, se puede inscribir también desde la app
   **Apple Developer** en un iPhone.

### 2.4 Llave APNs para los push (solo con la cuenta pagada)

Firebase entrega los push de iPhone a través de Apple (APNs) y necesita una llave:

1. <https://developer.apple.com/account/resources/authkeys/list> → **+** → nombre
   `Vitrina APNs` → marca **Apple Push Notifications service (APNs)** → *Configure*:
   entorno **Sandbox & Production** → **Continue → Register → Download**.
2. Se baja un `AuthKey_XXXXXXXXXX.p8`. **Solo se puede descargar una vez**: guárdalo en
   tu gestor de contraseñas o en `artifacts/apple/` (está fuera de git). Anota el
   **Key ID** (los 10 caracteres del nombre) y tu **Team ID** (arriba a la derecha en
   developer.apple.com, o en *Membership*).
3. Firebase → **Configuración del proyecto → Cloud Messaging → Configuración de la app de
   Apple** → *Clave de autenticación de APNs* → **Subir**: el `.p8`, Key ID y Team ID.

### 2.5 Archivos que no están en git

Solo si el backend va a correr **en la Mac** (opción A del §3.4). Pásalos por USB o por
el gestor de contraseñas, nunca por chat:

| Archivo en este PC | Para qué |
| ------------------ | -------- |
| `backend/storage/app/firebase/service-account.json` | Que el backend envíe push |
| `backend/.env` (o al menos sus valores de Firebase, Reverb, WhatsApp y Google) | Copiar lo que no sale de `.env.example` |

Las cuentas de prueba no hay que llevarlas: se crean con `vitrina:cuentas-de-prueba`
(celulares desde `3000000000`, clave `1920`; lista en `comercios-demo.txt`).

### 2.6 Revisar la Mac antes de instalar

| Requisito | Recomendado | Por qué |
| --------- | ----------- | ------- |
| Procesador | **Apple Silicon** (M1 o más nuevo) | Intel funciona, pero compila mucho más lento |
| macOS | **15.6 Sequoia o más nuevo** | Lo pide Xcode 26, que Apple exige para subir a la App Store |
| Disco libre | **≥ 100 GB** | Xcode + simuladores + Pods + `node_modules` |
| RAM | ≥ 16 GB | Xcode, simulador, Metro y el backend a la vez |

Para ver la versión: menú  → **Acerca de esta Mac**.

### 2.7 Decidir dónde corre el backend mientras pruebas en la Mac

| Opción | Cómo | Cuándo |
| ------ | ---- | ------ |
| **A. En la Mac** (recomendada) | PHP, MySQL y Laravel en la misma Mac (§3.4) | Simulador sin configurar nada: `localhost` del simulador es la Mac |
| B. En este PC | `php artisan serve --host=0.0.0.0` aquí y la app apunta a la IP del PC (§4) | Si no quieres instalar PHP/MySQL en la Mac. PC y Mac en la misma WiFi, puertos 8000 y 8080 abiertos |
| C. El VPS | La app apunta a `https://vitrina.desarrollougmaicao.com` (§4) | Para probar como la gente real. **Ojo:** el VPS no tiene todo lo de `develop`; habría que desplegar antes |

---

## 3. En la Mac

> Los comandos van en la app **Terminal** (zsh). Pega uno por uno.

### 3.1 Instalar las herramientas

1. **Xcode** desde la App Store (pesa ~15 GB; tarda). Ábrelo una vez, acepta la licencia
   y, cuando pregunte por plataformas, marca **iOS** (baja el simulador).
2. Deja Xcode como herramienta de línea de comandos:

   ```zsh
   sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
   sudo xcodebuild -license accept
   ```

3. **Homebrew** (el instalador de programas). Sigue lo que imprime al final para agregarlo
   al PATH:

   ```zsh
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
   ```

4. **Node 22, Watchman y Ruby** (Ruby para CocoaPods; el de macOS es viejo):

   ```zsh
   brew install node@22 watchman rbenv ruby-build
   echo 'export PATH="/opt/homebrew/opt/node@22/bin:$PATH"' >> ~/.zshrc
   echo 'eval "$(rbenv init - zsh)"' >> ~/.zshrc
   source ~/.zshrc
   rbenv install 3.3.6
   rbenv global 3.3.6
   gem install bundler
   ```

   Comprueba: `node -v` (v22.x), `ruby -v` (3.3.x).

### 3.2 Clonar el proyecto

Fuera de iCloud Drive (no en *Escritorio* ni *Documentos* si iCloud los sincroniza; es el
mismo problema que OneDrive en Windows):

```zsh
mkdir -p ~/dev && cd ~/dev
git clone https://github.com/ZapataMor/comercio-app.git
cd comercio-app
git checkout develop
```

Revisa que llegó el plist de Firebase:

```zsh
ls frontend/ios/ComercioApp/GoogleService-Info.plist
```

### 3.3 Preparar la app

```zsh
cd ~/dev/comercio-app/frontend
npm ci                       # dependencias de JS (exactas, del package-lock)
bundle install               # CocoaPods en la versión del Gemfile
echo "export NODE_BINARY=$(command -v node)" > ios/.xcode.env.local
npm run pods                 # instala los Pods (la primera vez tarda 5-15 min)
```

- `.xcode.env.local` le dice a Xcode dónde está Node (Xcode no lee tu `~/.zshrc`). No va a
  git.
- `npm run pods` también baja MapLibre (el mapa) por Swift Package Manager.
- Al terminar, **sube `ios/Podfile.lock`** a git (fija las versiones de los Pods):

  ```zsh
  git add ios/Podfile.lock && git commit -m "iOS: Podfile.lock" && git push origin develop
  ```

### 3.4 Backend en la Mac (opción A)

```zsh
brew install php@8.4 composer mysql@8.4
echo 'export PATH="/opt/homebrew/opt/php@8.4/bin:/opt/homebrew/opt/mysql@8.4/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
brew services start mysql@8.4
mysql -u root -e "CREATE DATABASE comercio_api CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

Y luego lo mismo que en Windows (`ENTORNO.md` §4.1):

```zsh
cd ~/dev/comercio-app/backend
composer install
cp .env.example .env
php artisan key:generate
# Edita .env: DB_USERNAME=root, DB_PASSWORD= (vacío en Homebrew) y lo que trajiste (§2.5)
php artisan migrate --seed
php artisan vitrina:cuentas-de-prueba --force
php artisan storage:link
npm install && npm run build
```

Para trabajar, tres pestañas de Terminal (⌘T):

```zsh
php artisan serve --host=0.0.0.0 --port=8000
```

```zsh
php artisan reverb:start
```

```zsh
php artisan queue:listen --tries=1
```

### 3.5 Correr en el simulador

Pestaña 1 (Metro, déjalo corriendo):

```zsh
cd ~/dev/comercio-app/frontend && npm start
```

Pestaña 2:

```zsh
cd ~/dev/comercio-app/frontend && npm run ios
```

- Para elegir modelo: `npm run ios -- --simulator "iPhone 16"` (los disponibles:
  `xcrun simctl list devices available`).
- En el simulador `localhost` **es la Mac**: la app encuentra Metro (8081), la API (8000) y
  Reverb (8080) sin `adb reverse`.
- También se puede desde Xcode: abre **`ios/ComercioApp.xcworkspace`** (el *workspace*,
  **no** el `.xcodeproj`), elige un simulador arriba y pulsa ▶︎.
- La primera compilación tarda 10-20 min. Las siguientes, 1-2.

Entra con un celular de prueba (`3000000000`, clave `1920`).

### 3.6 Correr en tu iPhone

1. En el iPhone: **Ajustes → Privacidad y seguridad → Modo desarrollador** → activar (se
   reinicia). Si no aparece, conéctalo una vez a la Mac con Xcode abierto.
2. Conecta el iPhone por cable y confía en la Mac.
3. Xcode → `ios/ComercioApp.xcworkspace` → proyecto **ComercioApp** → target
   **ComercioApp** → pestaña **Signing & Capabilities**:
   - ✅ *Automatically manage signing*.
   - **Team**: tu Apple ID (agrégalo en *Xcode → Settings → Accounts*).
   - Si dice que `com.comercioapp` no está disponible, alguien ya lo registró: cámbialo
     (por ejemplo `co.vitrina.app`) y registra ese mismo en Firebase (§2.2) con su plist.
4. Elige tu iPhone arriba y pulsa ▶︎. La primera vez el iPhone pide confiar en el
   desarrollador: **Ajustes → General → VPN y gestión de dispositivos**.
5. En el iPhone `localhost` es el propio iPhone: apunta la app a la Mac (§4), por ejemplo
   `VITRINA_API_URL = http://NOMBRE-DE-TU-MAC.local:8000` (el nombre sale en *Ajustes del
   Sistema → General → Compartir*). En `backend/.env`, `APP_URL` con esa misma dirección
   para que carguen las fotos. Metro lo encuentra solo (misma WiFi).

### 3.7 Push en el iPhone (cuenta pagada + §2.4 hecho)

1. Xcode → **Signing & Capabilities** → **+ Capability**:
   - **Push Notifications**.
   - **Background Modes** → marca **Remote notifications**.
2. Xcode crea `ComercioApp/ComercioApp.entitlements`. Súbelo a git junto con el
   `project.pbxproj`:

   ```zsh
   git add ios/ComercioApp/ComercioApp.entitlements ios/ComercioApp.xcodeproj/project.pbxproj
   git commit -m "iOS: capacidad de push" && git push origin develop
   ```

3. Prueba en el **iPhone real**: el simulador no recibe push de Firebase de forma fiable.
4. El backend (el que esté usando la app) necesita su `service-account.json` (§2.5).

> Con el Apple ID gratis **no** agregues *Push Notifications*: Xcode no deja firmar.

### 3.8 Seguir trabajando con Claude Code en la Mac

Instala Claude Code en la Mac y abre `~/dev/comercio-app`. La memoria de este PC no viaja:
esta guía, `ENTORNO.md`, `DESPLIEGUE.md` y la bóveda `Vitrina/` sí, porque están en el
repo. Commits en `develop`, igual que aquí.

---

## 4. A qué servidor apunta la app (`VITRINA_API_URL`)

Es el equivalente iOS de `-PstagingApiUrl` en Android. Vacío (como viene) usa lo de
`src/config.ts`: con Metro `http://localhost:8000`; en Release, `API_URL_PRODUCCION`.

Desde la terminal (no cambia ningún archivo):

```zsh
npm run ios -- --extra-params "VITRINA_API_URL=http://192.168.1.50:8000"
```

Desde Xcode: target **ComercioApp** → **Build Settings** → busca `VITRINA_API_URL` →
pon el valor en *Debug* y/o *Release*. Eso **sí** cambia `project.pbxproj`: no lo
subas a git con una IP de tu casa.

| Caso | Valor |
| ---- | ----- |
| Simulador + backend en la Mac | (vacío) |
| iPhone + backend en la Mac | `http://NOMBRE-DE-TU-MAC.local:8000` o la IP de la Mac |
| Backend en el PC con Windows (opción B) | `http://IP-DEL-PC:8000` |
| VPS (como `vitrina-vps.apk`) | `https://vitrina.desarrollougmaicao.com` |

El tiempo real (Reverb) sale de la misma dirección: `http://host:8000` → `ws://host:8080`;
`https://…` → `wss://…`.

---

## 5. Versión de prueba para otros iPhone (TestFlight)

Es el equivalente del APK del VPS. Requiere la cuenta pagada.

1. <https://appstoreconnect.apple.com> → **Apps → +** → *Nueva app*: plataforma iOS,
   nombre **Vitrina** (si está tomado, `Vitrina Maicao` o similar), idioma Español,
   ID del paquete `com.comercioapp`, SKU `vitrina-ios`.
2. En Xcode: **Build Settings → `VITRINA_API_URL` (Release)** =
   `https://vitrina.desarrollougmaicao.com`. Sube el **Build** (`CURRENT_PROJECT_VERSION`)
   en cada envío: 1, 2, 3…
3. Arriba elige **Any iOS Device (arm64)** → menú **Product → Archive**.
4. Se abre el *Organizer* → **Distribute App → App Store Connect → Upload**.
5. En App Store Connect → **TestFlight**: espera que procese (10-30 min), agrega
   probadores internos (hasta 100, por correo) y ellos instalan con la app **TestFlight**.

> Antes, despliega al VPS el backend de `develop` (ver `DESPLIEGUE.md`): hoy el VPS no
> tiene todo lo que la app de `develop` espera.

Para la **App Store** (público) hacen falta además: capturas de iPhone 6,9" y 6,5",
política de privacidad (`/privacidad`, ya existe), cuenta de prueba para el revisor de
Apple (un celular `30000000xx` con clave `1920` y el código de WhatsApp en pantalla) y
responder el cuestionario de privacidad de datos. La app ya permite borrar la cuenta desde
adentro, que Apple exige.

---

## 6. Qué funciona distinto en iOS (pendientes)

Lo siguiente ya está resuelto en Android y en iOS **todavía no**. La app abre y se usa;
son mejoras para después de verla correr en la Mac:

| Función | En iOS hoy | Qué haría falta |
| ------- | ---------- | --------------- |
| **Aviso de pedido nuevo** (comercio) y **pedido disponible** (domiciliario) con la app cerrada | El backend los manda como push **solo de datos**: iOS no los muestra con la app cerrada ni hace sonar la alarma | Agregar en `backend/app/Notifications/NuevoPedidoParaComercio.php` y `PedidoDisponibleParaDomiciliario.php` un bloque `apns` con alerta y sonido; probar en iPhone real |
| **Alarma que se repite** hasta aceptar el pedido | Es un canal de Android con sonido en bucle; iOS no repite sonidos de notificación (máx. 30 s) | Sonido propio (`alarma_pedido.wav`) en el bundle de iOS y repetir el aviso; con la app abierta ya suena por el sondeo |
| Botones **Aceptar / Rechazar** en la notificación de oferta | Sin botones (la configuración es solo de Android) | `notifee.setNotificationCategories` con las acciones |
| **GPS del domiciliario en segundo plano** | Solo con la app abierta (el servicio en primer plano es de Android) | Modo de fondo *Location updates*, permiso «Siempre» y su texto en `Info.plist` |
| **Sesión cifrada** (`almacenSeguro.ts`) | Se guarda sin cifrar en el espacio privado de la app | Módulo nativo `Cofre` con el llavero (Keychain) |
| **Entrar con Google** | El botón no aparece | Cliente OAuth de iOS en Google Cloud + módulo nativo. Al agregarlo, Apple exige también **Iniciar sesión con Apple** |
| Desenfoque detrás de los menús | No se desenfoca (solo Android) | Opcional |
| Botón «atrás» físico | iOS no tiene; se vuelve deslizando desde el borde | Revisar que cada modal tenga su botón de cerrar |

Además, al verla correr revisa con capturas: la barra superior (`HeaderVitrina`), el
teclado (`EspacioTeclado`), el login de vidrio y los tutoriales, que se ajustaron con
mediciones de Android.

---

## 7. Problemas comunes

| Síntoma | Causa y arreglo |
| ------- | --------------- |
| `Build input file cannot be found: …GoogleService-Info.plist` | Falta el archivo de Firebase (§2.2) |
| `The sandbox is not in sync with the Podfile.lock` | `npm run pods` |
| Se abrió el `.xcodeproj` y no encuentra React | Abre **`ComercioApp.xcworkspace`** |
| `Command PhaseScriptExecution failed` en *Bundle React Native code and images* | Xcode no encuentra Node: rehaz `ios/.xcode.env.local` (§3.3) |
| `No bundle URL present` en el simulador | Metro no está corriendo: `npm start` |
| Pods fallan con errores de Ruby o `ffi` | Usa el Ruby de rbenv (`ruby -v` debe ser 3.3.x) y `bundle install` de nuevo |
| Errores raros después de cambiar dependencias | `cd ios && rm -rf Pods build && cd .. && npm run pods`; en Xcode, **Product → Clean Build Folder** (⇧⌘K) |
| «No fue posible conectar con el servidor» en el iPhone | La app apunta a `localhost` del iPhone: pon `VITRINA_API_URL` (§4) y el backend con `--host=0.0.0.0` |
| Las fotos no cargan en el iPhone | `APP_URL` del backend apunta a `localhost`: pon la misma dirección de `VITRINA_API_URL` |
| `Signing for "ComercioApp" requires a development team` | Elige tu Team en *Signing & Capabilities* (§3.6) |
| El push no llega | Solo en iPhone real, con la cuenta pagada, la llave APNs en Firebase (§2.4), la capacidad agregada (§3.7) y la cola del backend corriendo |
