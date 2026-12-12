# 🛠️ Guía de instalación del entorno de desarrollo (Windows 10/11)

Todo lo necesario para levantar **comercio-app** en una máquina nueva.
Versiones tomadas del propio proyecto (`composer.json`, `package.json`, `android/build.gradle`).

> 💡 Esto es la instalación **desde cero**. Para el arranque del **día a día** (qué comando
> ejecutar cada vez que enciendes el PC) usa `iniciar-dev.bat` en la raíz (con teléfono) o
> `iniciar-emulador.bat` (solo PC, con el emulador), o lee
> `Vitrina/00 - Inicio/Cómo levantar el proyecto cada día.md`.
>
> 🍎 Para compilar la app de **iPhone en una Mac**, la guía es `MAC.md` en la raíz.

---

## 1. Qué lleva el proyecto

| Carpeta     | Qué es                     | Tecnología                                                  |
| ----------- | -------------------------- | ----------------------------------------------------------- |
| `backend/`  | API REST + web Blade       | Laravel 13 · PHP ≥ 8.3 (probado en 8.4) · MySQL · Composer · Vite + Tailwind 4 |
| `frontend/` | App móvil                  | React Native 0.86 **bare** (no Expo) · TypeScript · Hermes + New Architecture · Firebase Messaging + Notifee |
| `Vitrina/`  | Documentación del proyecto | Bóveda de Obsidian (markdown)                                |

> ⚠️ El proyecto **no usa Expo**. Se compila con Android Studio / Gradle, así que hace falta el SDK de Android y un JDK.

---

## 2. Versiones exactas requeridas

| Herramienta        | Versión                             | De dónde sale                           |
| ------------------ | ----------------------------------- | --------------------------------------- |
| PHP                | **≥ 8.3** (recomendado 8.4)         | `backend/composer.json`                 |
| Composer           | 2.x                                 | —                                       |
| MySQL              | 8.x, base `comercio_api`            | `backend/.env.example`                  |
| Node.js            | **≥ 22.11** (usa el 22 LTS)         | `frontend/package.json` → `engines`     |
| JDK                | **17** (Temurin / Adoptium)         | Requisito de React Native 0.86          |
| Android SDK        | **Platform 36** (Android 16)        | `compileSdkVersion = 36`                |
| Build-Tools        | **36.0.0**                          | `buildToolsVersion`                     |
| NDK                | **27.1.12297006**                   | `ndkVersion`                            |
| minSdk             | 24 (Android 7.0) — mínimo del móvil | `minSdkVersion`                         |
| Gradle             | 9.3.1 (lo baja solo el wrapper)     | `gradle-wrapper.properties`             |
| Kotlin             | 2.1.20 (lo resuelve Gradle)         | `kotlinVersion`                         |

No hace falta instalar Gradle ni Kotlin a mano: el *wrapper* (`gradlew`) los descarga la primera vez.

---

## 3. Instalación paso a paso

Abre **PowerShell como administrador**. Con `winget` (viene en Windows 10/11) va todo en una línea cada uno.

### 3.1 Lo básico

```powershell
winget install --id Git.Git -e
winget install --id OpenJS.NodeJS.LTS -e          # Node 22 LTS (trae npm)
winget install --id Microsoft.VisualStudioCode -e # editor (opcional pero recomendado)
winget install --id Obsidian.Obsidian -e          # para abrir la carpeta Vitrina/
```

Cierra y abre PowerShell y comprueba:

```powershell
git --version
node -v     # debe ser >= 22.11
npm -v
php -v      # >= 8.3  (ya lo tienes)
composer -V
mysql --version
```

#### PHP: extensiones obligatorias (ojo con Herd Lite)

Comprueba que tu PHP trae **todas** las extensiones que pide el backend:

```powershell
php --ini                     # te dice qué php.ini se está usando
php -m | findstr /i "sodium openssl pdo_mysql pdo_sqlite sqlite3 mbstring fileinfo gd intl curl zip"
```

Deben aparecer las once. Las que suelen faltar son `sodium` (la necesita
`lcobucci/jwt`, que entra como dependencia del SDK de Firebase) y `intl`.
`pdo_sqlite` y `sqlite3` no son para la app (esa va con MySQL) sino para los
tests: `phpunit.xml` los corre con `DB_CONNECTION=sqlite` y `DB_DATABASE=:memory:`.
Si falta alguna, abre el `php.ini` que te indicó `php --ini`, descomenta la
línea `extension=...` correspondiente y reinicia la terminal.

> ⚠️ **Herd Lite / `php.new` en Windows no sirve para este proyecto**: su PHP es
> un binario *estático* compilado sin `sodium`, así que no se puede habilitar por
> `php.ini` (no hay carpeta `ext/` ni DLL que cargar). Usa **Laravel Herd**
> completo (gratis, sí trae `sodium`) o el PHP oficial de
> [windows.php.net](https://windows.php.net/download/) (x64 Non Thread Safe),
> y asegúrate de que ese `php.exe` va **primero** en el `PATH`:
>
> ```powershell
> where.exe php      # el primero de la lista es el que usa Composer
> ```

**Receta que funciona (PHP 8.4 con winget), paso a paso en PowerShell:**

```powershell
winget install --id PHP.PHP.8.4 -e

# 1. Localiza dónde lo dejó winget (no es C:\php)
$php    = (Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Recurse -Filter php.exe -ErrorAction SilentlyContinue | Select-Object -First 1).FullName
$phpDir = Split-Path $php
& $php -v

# 2. Crea el php.ini (winget no lo crea) y habilita las extensiones del proyecto
Copy-Item "$phpDir\php.ini-development" "$phpDir\php.ini"
$ini = "$phpDir\php.ini"
$c   = Get-Content $ini -Raw
$c   = $c -replace '(?m)^\s*;?\s*extension_dir\s*=.*$', "extension_dir = `"$phpDir\ext`""
foreach ($e in 'sodium','openssl','pdo_mysql','pdo_sqlite','sqlite3','mbstring','fileinfo','curl','zip','gd','intl') {
    $c = $c -replace "(?m)^\s*;\s*extension\s*=\s*$e\s*$", "extension=$e"
}
Set-Content $ini $c -Encoding UTF8
& $php -m | Select-String 'sodium|gd|intl'      # las tres deben aparecer

# 3. Deja ese PHP primero en el PATH (y abre una terminal nueva)
$u = [Environment]::GetEnvironmentVariable("PATH","User")
[Environment]::SetEnvironmentVariable("PATH", "$phpDir;$u", "User")
```

Comprueba en la terminal nueva que `where.exe php` lista el de winget **primero** y que
`composer -V` ya reporta esa misma ruta; entonces `composer install` pasa sin flags.

> El `extension_dir` va con **ruta absoluta** a propósito: con el valor relativo `"ext"`
> PHP no encuentra las DLL al ejecutarse desde `backend\`.

> Si actualizas PHP con `winget upgrade`, la carpeta del paquete cambia de nombre y el
> `PATH` deja de valer: repite el bloque, o copia el PHP a `C:\php` y usa esa ruta fija.

### 3.2 JDK 17

```powershell
winget install --id EclipseAdoptium.Temurin.17.JDK -e
```

Luego define `JAVA_HOME` (ajusta la ruta a la que se haya instalado):

```powershell
[Environment]::SetEnvironmentVariable("JAVA_HOME", "C:\Program Files\Eclipse Adoptium\jdk-17", "User")
```

Verifica en una terminal nueva: `java -version` → `openjdk version "17..."`.

> Si ya tienes otro JDK (21, 23…), instala igual el 17 y apunta `JAVA_HOME` ahí: Gradle 9 + AGP de RN 0.86 está probado con 17.

### 3.3 Android Studio + SDK

```powershell
winget install --id Google.AndroidStudio -e
```

Ábrelo y completa el asistente (*Standard*). Después entra en
**Settings → Languages & Frameworks → Android SDK** y, en cada pestaña, marca:

**SDK Platforms** (activa *Show Package Details*):
- ✅ **Android 16.0 — API Level 36**
  - ✅ Android SDK Platform 36
  - ✅ Google Play Intel x86_64 Atom System Image *(o ARM 64 si tu portátil es ARM)* → para el emulador

**SDK Tools** (activa *Show Package Details*):
- ✅ Android SDK Build-Tools **36.0.0**
- ✅ Android SDK Command-line Tools (latest)
- ✅ Android SDK Platform-Tools
- ✅ Android Emulator
- ✅ **NDK (Side by side) 27.1.12297006**
- ✅ CMake (última)
- ✅ Intel x86 Emulator Accelerator / Android Emulator hypervisor driver *(solo en CPU Intel)*

Pulsa **Apply** y espera la descarga (son varios GB).

**Alternativa por consola (sin abrir Android Studio).** Las *Command-line Tools* 23+ traen
la herramienta `android sdk`, que reemplaza a `sdkmanager` (este sigue existiendo, pero
avisa que está obsoleto e instala solo parte de lo pedido). Ojo: los paquetes ahora se
nombran con `/` en vez de `;`:

```powershell
$sdk = "$env:LOCALAPPDATA\Android\Sdk"
$android = "$sdk\cmdline-tools\latest\bin\android.exe"
foreach ($p in 'platform-tools', 'emulator', 'platforms/android-36', 'build-tools/36.0.0',
               'ndk/27.1.12297006', 'cmake/3.22.1',
               'system-images/android-36/google_apis_playstore/x86_64') {
    & $android --sdk=$sdk sdk install $p
}
& $android --sdk=$sdk sdk list      # lo instalado
```

Ya no hace falta `sdkmanager --licenses`. Para crear el emulador sin Android Studio:

```powershell
"no" | & "$sdk\cmdline-tools\latest\bin\avdmanager.bat" create avd -n Pixel_7_API_36 -k "system-images;android-36;google_apis_playstore;x86_64" -d pixel_7
```

(`avdmanager` todavía usa los nombres con `;`.)

### 3.4 Variables de entorno de Android

```powershell
[Environment]::SetEnvironmentVariable("ANDROID_HOME", "$env:LOCALAPPDATA\Android\Sdk", "User")

$p = [Environment]::GetEnvironmentVariable("Path", "User")
$p += ";$env:LOCALAPPDATA\Android\Sdk\platform-tools"
$p += ";$env:LOCALAPPDATA\Android\Sdk\emulator"
$p += ";$env:LOCALAPPDATA\Android\Sdk\cmdline-tools\latest\bin"
[Environment]::SetEnvironmentVariable("Path", $p, "User")
```

Cierra **todas** las terminales, abre una nueva y comprueba:

```powershell
adb --version
emulator -list-avds
```

### 3.5 Emulador o teléfono físico

**Opción A — Emulador:** en Android Studio, **Device Manager → Create Device** →
Pixel 7 → imagen **API 36** → Finish. Arráncalo desde ahí.

**Opción B — Teléfono real (más rápido y realista):**
1. En el móvil: *Ajustes → Acerca del teléfono* → toca 7 veces **Número de compilación**.
2. *Opciones de desarrollador* → activa **Depuración por USB**.
3. Conecta por USB, acepta el diálogo de confianza y verifica con `adb devices`.

---

## 4. Clonar y levantar el proyecto

```powershell
mkdir C:\dev
cd C:\dev
git clone https://github.com/ZapataMor/comercio-app.git
cd comercio-app
```

> 📌 Mantén el repo **fuera de OneDrive**: `node_modules` y las builds de Gradle dan
> problemas de sincronización (por eso se movió a `C:\dev` en su momento).

### 4.1 Backend (Laravel)

```powershell
cd C:\dev\comercio-app\backend

composer install
copy .env.example .env
php artisan key:generate
```

Crea la base de datos y ajusta el `.env` (`DB_DATABASE=comercio_api`, `DB_USERNAME`, `DB_PASSWORD`):

```powershell
mysql -u root -p -e "CREATE DATABASE comercio_api CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

Migra, siembra datos de prueba, crea las cuentas de prueba y enlaza el almacenamiento de imágenes:

```powershell
php artisan migrate --seed
php artisan vitrina:cuentas-de-prueba --force   # celular + clave a comerciantes y domiciliarios
php artisan storage:link
npm install          # Vite + Tailwind para la web Blade
npm run build
```

> `vitrina:cuentas-de-prueba` **borra a los clientes** (y sus pedidos y reseñas) y deja a
> comerciantes y domiciliarios con celular y clave. Sin este paso nadie puede entrar en la
> app, porque el seeder no les pone celular.

Levanta la API:

```powershell
php artisan serve --host=0.0.0.0 --port=8000
```

El `--host=0.0.0.0` es **obligatorio** si vas a probar desde un teléfono físico.

Cuentas de prueba:

- **App móvil:** se entra con **celular + clave de 4 números**. Tras `vitrina:cuentas-de-prueba`
  los celulares van desde `3000000000` (el primero es *Comerciante Demo*) y la clave de todos
  es **`1920`**. La lista completa está en `comercios-demo.txt` en la raíz.
  La primera vez en cada teléfono se pide además un código de WhatsApp; mientras WhatsApp no
  esté configurado, la app muestra el código en pantalla (*Modo prueba*).
- **Panel web** (`http://localhost:8000`, solo administradores): `admin@demo.co` con
  contraseña **`password123`** (sale de `database/seeders/DemoUsersSeeder.php`).

> Las colas van por base de datos (`QUEUE_CONNECTION=database`). Si pruebas
> notificaciones push, deja corriendo en otra terminal:
> `php artisan queue:listen --tries=1`

### 4.2 Frontend (React Native)

En **otra terminal**:

```powershell
cd C:\dev\comercio-app\frontend
npm install
npx react-native-asset       # copia las fuentes Sora + Inter a los proyectos nativos
```

Con el emulador abierto (o el móvil conectado):

```powershell
npm start          # arranca Metro; déjalo corriendo
```

Y en otra terminal:

```powershell
cd C:\dev\comercio-app\frontend
npm run android    # compila e instala la app
```

La primera compilación tarda bastante (Gradle descarga todo). Las siguientes son rápidas.

> Si `npm run android` pregunta *"Another process is running on port 8081. Use port 8082
> instead?"*, es tu propio Metro: contesta **No** o usa
> `npx react-native run-android --no-packager`. Con el puerto 8082 la app no encuentra Metro.

---

## 5. Conectar la app con tu API

`frontend/src/config.ts` define la URL base:

```ts
export const API_URL = 'http://10.0.2.2:8000';
```

| Dónde corres la app | Valor de `API_URL`                             |
| ------------------- | ---------------------------------------------- |
| Emulador Android    | `http://10.0.2.2:8000` (es el localhost del PC)|
| Teléfono físico     | `http://TU_IP_LAN:8000` — mírala con `ipconfig` |

Para el teléfono físico, además:
- PC y móvil en la **misma red WiFi**.
- API levantada con `--host=0.0.0.0`.
- Permite el puerto 8000 en el firewall:

```powershell
New-NetFirewallRule -DisplayName "Laravel 8000" -Direction Inbound -Protocol TCP -LocalPort 8000 -Action Allow
```

> No commitees el cambio de `API_URL` con tu IP local; déjalo en `10.0.2.2` al subir.

---

## 6. Firebase (notificaciones push)

- **App Android:** `frontend/android/app/google-services.json` **ya está en el repo**. No hay que hacer nada.
- **Backend:** la credencial de servidor **NO está en el repo** (es secreta). Necesitas copiar
  el JSON de la *service account* desde tu PC principal (o descargarlo de la consola de Firebase →
  *Configuración del proyecto → Cuentas de servicio → Generar nueva clave privada*) y dejarlo en:

  ```
  backend/storage/app/firebase/service-account.json
  ```

  Luego en `backend/.env`:

  ```
  FIREBASE_PROJECT=app
  FIREBASE_CREDENTIALS=storage/app/firebase/service-account.json
  ```

⚠️ Ese archivo **nunca** va a Git. Pásalo por USB o por un gestor de contraseñas, no por chat.

---

## 6.1 Mapa (negocios y domiciliarios)

El mapa **no necesita clave, cuenta ni tarjeta**. Se dibuja con **MapLibre** (librería libre) sobre
las calles de **OpenStreetMap**, que la app descarga de **OpenFreeMap** (gratis, sin registro).
No hay nada que configurar: con internet en el celular o el emulador, el mapa sale.

- **Estilo:** `frontend/src/components/estiloMapa.ts` pinta las calles con la paleta de la app
  (día crema / noche índigo). Ahí mismo están las dos direcciones de donde salen el mapa y las
  letras (`FUENTE` y `LETRAS`); para servirlo desde un archivo o un servidor propio solo se cambian
  esas dos líneas.
- **Lo que no usa:** ni Google Maps ni servicios de pago. El negocio fija su pin a mano, el
  domiciliario manda el GPS de su celular y "Cómo llegar" abre la app de Google Maps con un enlace.
- **Créditos:** el botón ⓘ del mapa muestra los de OpenStreetMap. Es obligatorio por su licencia:
  no lo quites.
- **Sin garantía de servicio:** OpenFreeMap es un servicio público sostenido con donaciones. Para
  producción conviene servir el mapa de Maicao desde un servidor propio.

> **iOS:** usa el mismo mapa. En una Mac: `cd ios && pod install` y compilar con Xcode (probado en
> el simulador con Xcode 27.2).

---

## 7. Documentación (Vitrina)

Abre Obsidian → **Open folder as vault** → selecciona `C:\dev\comercio-app\Vitrina`.
Ahí están historias de usuario, casos de uso, casos de prueba y el sistema visual.

El estado del proyecto se lleva en `Vitrina/00 - Inicio/Estado Actual.md`.

---

## 8. Checklist final

```powershell
node -v            # >= 22.11
java -version      # 17.x
php -v             # >= 8.3
composer -V
adb devices        # tu emulador o móvil aparece
```

- [ ] `php artisan serve --host=0.0.0.0` responde en `http://localhost:8000`
- [ ] `npm start` levanta Metro sin errores
- [ ] `npm run android` instala la app en el dispositivo
- [ ] La app entra con `3000000000` y la clave `1920` (tras `vitrina:cuentas-de-prueba`)

---

## 9. Problemas comunes

| Síntoma                                             | Solución                                                                                  |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `SDK location not found`                             | Falta `ANDROID_HOME`, o crea `frontend/android/local.properties` con `sdk.dir=C\:\\Users\\TU_USUARIO\\AppData\\Local\\Android\\Sdk` |
| `Unsupported class file major version` / error de Gradle | `JAVA_HOME` apunta a un JDK que no es el 17                                              |
| La app abre pero no carga datos                      | `API_URL` mal, o la API no está con `--host=0.0.0.0`, o el firewall bloquea el 8000        |
| `Unable to load script` en la app                    | Metro no está corriendo (`npm start`) o falta `adb reverse tcp:8081 tcp:8081`              |
| Build de Gradle con errores raros tras actualizar    | `cd frontend/android; .\gradlew clean` y vuelve a `npm run android`                        |
| Metro se queda con caché vieja                       | `npm start -- --reset-cache`                                                               |
| La app se queda en pantalla en blanco y Metro no muestra `BUNDLE` | Metro estaba abierto durante la primera compilación nativa y se atascó con los miles de archivos nuevos de `android/` (se le ve con varios GB de RAM). Ciérralo y ábrelo con `npm start -- --reset-cache` |
| `Este celular no tiene una cuenta verificada en Vitrina` | Falta `php artisan vitrina:cuentas-de-prueba --force` (el seeder no les pone celular)       |
| `CreateProcess failed` o una ruta vieja del SDK en un error de CMake/ninja | Moviste el SDK después de compilar. Borra `frontend/android/app/.cxx` y `frontend/android/app/build` y vuelve a compilar |
| Las fuentes salen genéricas                          | Faltó `npx react-native-asset` y recompilar                                                |
| Laravel: `could not find driver`                     | Habilita `extension=pdo_mysql` (y `mbstring`, `fileinfo`, `gd`, `intl`) en `php.ini`        |
| `composer install`: *`lcobucci/jwt` requires ext-sodium -> it is missing from your system*  | Tu PHP no trae `sodium`. Si es Herd Lite (`.config\herd-lite`), cámbialo por Herd completo o el PHP de windows.php.net (ver 3.1). Para salir del paso: `composer install --ignore-platform-req=ext-sodium` (funciona porque Firebase firma con RS256, no con Ed25519) |
| `composer install` dice *`Please run composer update`* por ext-sodium | No es un problema del `composer.lock`: **no ejecutes `composer update`**, falta la extensión en tu PHP |
| `php artisan pail` no funciona                       | En Windows no hay `pcntl`; lee `backend/storage/logs/laravel.log` directamente              |
| El mapa sale liso, sin calles                        | El celular o el emulador no tiene internet: las calles se descargan de OpenFreeMap (ver 6.1). Los pines sí salen porque vienen de la API |

---

## 10. Lo que NO necesitas en Windows

- **Expo / Expo Go** — el proyecto es *bare*, no funciona con Expo Go.
- **Xcode / CocoaPods / Ruby** — la carpeta `frontend/ios` solo compila en macOS.
- **Watchman** — es para macOS/Linux.
