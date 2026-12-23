@echo off
REM ============================================================
REM  comercio-app - Arranque con el EMULADOR de Android (sin telefono)
REM  Doble clic: abre el emulador, la API, Metro y la app.
REM  Requisito: haber creado un emulador en Android Studio (Device Manager).
REM ============================================================

REM ---- CONFIGURACION: deja vacio para usar el primer emulador que exista ----
set "AVD="
REM ---------------------------------------------------------------------------

setlocal EnableDelayedExpansion
set "RAIZ=%~dp0"
set "PAQUETE=com.vitrinaapp"
title Iniciar comercio-app en el emulador

set "SDK=%ANDROID_HOME%"
if "%SDK%"=="" set "SDK=%LOCALAPPDATA%\Android\Sdk"
set "EMULADOR=%SDK%\emulator\emulator.exe"
set "ADB=%SDK%\platform-tools\adb.exe"
set "ADB_CMD=powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%RAIZ%scripts\adb-con-tiempo.ps1" -Adb "%ADB%""
set "ESTADO=powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%RAIZ%scripts\estado-servicio.ps1""

echo.
echo   comercio-app - levantando entorno con el emulador
echo   =================================================
echo.
echo   Desarrollo: Laravel en http://localhost:8000, cambios en vivo en 8080 y Metro en 8081.
echo   Para Docker/HTTPS usa iniciar-preproduccion.ps1 ^(puerto 8443^).
echo.

if not exist "%EMULADOR%" (
    echo   [X] No encuentro el emulador en "%EMULADOR%".
    echo       Revisa ANDROID_HOME o instala "Android Emulator" en Android Studio.
    goto fin
)
if not exist "%ADB%" (
    echo   [X] No encuentro ADB en "%ADB%".
    goto fin
)

findstr /c:"http://localhost:8000" "%RAIZ%frontend\src\config.ts" >nul
if errorlevel 1 (
    echo   [!] frontend\src\config.ts no apunta a http://localhost:8000
    echo       El emulador no llegara a la API hasta que lo cambies.
    echo.
)

REM ---- 1. Emulador (si no hay uno ya encendido) ----
echo   [1/4] Comprobando ADB ^(maximo 20 segundos por comando^)...
%ADB_CMD% start-server
if errorlevel 1 goto fin
set "DISPOSITIVO="
REM Elegir uno explicitamente: adb -e falla si hay varios emuladores abiertos.
for /f "tokens=1,2" %%a in ('%ADB_CMD% devices') do if "%%b"=="device" (
    echo %%a | findstr /b "emulator-" >nul
    if not errorlevel 1 if "!DISPOSITIVO!"=="" set "DISPOSITIVO=%%a"
)
if defined DISPOSITIVO (
    echo   [1/4] Emulador           -^> !DISPOSITIVO! ya estaba encendido
) else (
    if "%AVD%"=="" (
        REM Las lineas con espacios son avisos del emulador, no nombres de AVD
        for /f "tokens=1,2" %%a in ('"%EMULADOR%" -list-avds') do if "%%b"=="" if "!AVD!"=="" set "AVD=%%a"
    )
    if "!AVD!"=="" (
        echo   [X] No hay ningun emulador creado.
        echo       Android Studio -^> Device Manager -^> Create Device -^> Pixel 7 -^> API 36
        goto fin
    )
    echo   [1/4] Emulador           -^> !AVD!
    REM -timezone: el emulador no traduce la zona de Windows y sin esto arranca en GMT
    start "Emulador - !AVD!" "%EMULADOR%" -avd !AVD! -timezone America/Bogota
)

REM ---- 2. API y 3. Metro ----
echo   Comprobando migraciones de la base de datos local...
pushd "%RAIZ%backend"
php artisan migrate --no-interaction
set "MIGRACION_RESULTADO=!errorlevel!"
popd
if not "%MIGRACION_RESULTADO%"=="0" (
    echo   [X] No se pudo actualizar la base local. Revisa MySQL y backend\.env.
    goto fin
)
REM Cada servicio solo si no esta corriendo ya (otra ejecucion del lanzador, Android
REM Studio o una sesion de Claude): dos Reverb en el 8080 se reparten las conexiones y
REM los cambios en vivo se pierden; un segundo Metro falla con el 8081 ocupado.
echo   [2/4] API Laravel        -^> puerto 8000 ^(+ cola y tareas^)
%ESTADO% -Puerto 8000
if errorlevel 1 (
    start "API - Laravel"  /D "%RAIZ%backend"  cmd /k ..\scripts\servir-api.bat 127.0.0.1:8000
) else (
    echo         La API ya estaba corriendo en el 8000.
)
REM La cola envia los push; schedule:work corre las tareas programadas (horarios).
%ESTADO% -Artisan queue:work
if errorlevel 1 (
    start "Cola - Laravel"  /D "%RAIZ%backend"  cmd /k php artisan queue:work --tries=3
) else (
    echo         La cola ya estaba corriendo.
)
%ESTADO% -Artisan schedule:work
if errorlevel 1 (
    start "Tareas - Laravel"  /D "%RAIZ%backend"  cmd /k php artisan schedule:work
) else (
    echo         Las tareas programadas ya estaban corriendo.
)
REM Reverb: los cambios en vivo (abrir/cerrar negocio, pedidos...) llegan al instante a todos.
%ESTADO% -Puerto 8080
if errorlevel 1 (
    start "En vivo - Reverb"  /D "%RAIZ%backend"  cmd /k php artisan reverb:start
) else (
    echo         Reverb ya estaba corriendo en el 8080.
)

echo   [3/4] Metro React Native -^> puerto 8081
%ESTADO% -Puerto 8081
if errorlevel 1 (
    start "Metro - React Native"  /D "%RAIZ%frontend"  cmd /k npm start
) else (
    echo         Metro ya estaba corriendo en el 8081.
)

REM ---- 4. Esperar a que Android arranque y abrir la app ----
echo   [4/4] Esperando a que el emulador termine de arrancar...
set /a INTENTOS=0
:esperar
set /a INTENTOS+=1
if %INTENTOS% gtr 90 (
    echo   [X] Android no termino de arrancar. Revisa el emulador y vuelve a intentar.
    goto fin
)
if not defined DISPOSITIVO (
    for /f "tokens=1,2" %%a in ('%ADB_CMD% devices') do if "%%b"=="device" (
        echo %%a | findstr /b "emulator-" >nul
        if not errorlevel 1 if "!DISPOSITIVO!"=="" set "DISPOSITIVO=%%a"
    )
)
if not defined DISPOSITIVO (
    timeout /t 2 /nobreak >nul
    goto esperar
)
set "BOOT="
for /f "delims=" %%b in ('%ADB_CMD% -s %DISPOSITIVO% shell getprop sys.boot_completed') do set "BOOT=%%b"
if not "%BOOT:~0,1%"=="1" (
    timeout /t 2 /nobreak >nul
    goto esperar
)
REM Si la app arranca antes que Metro se queda en "Unable to load script".
echo         Esperando a que Metro responda ^(maximo 2 minutos^)...
%ESTADO% -EsperarMetro 120
if errorlevel 1 (
    echo   [!] Metro no respondio en http://localhost:8081. Revisa la ventana de Metro.
    echo       El vigilante relanzara la app cuando Metro este listo.
)
REM Preparar todos: cliente, comerciante y domiciliario pueden usar emuladores distintos.
REM Si uno falla se sigue con los demas y el vigilante igual se abre.
set /a PREPARADOS=0
set /a FALLIDOS=0
for /f "tokens=1,2" %%a in ('%ADB_CMD% devices') do if "%%b"=="device" (
    echo %%a | findstr /b "emulator-" >nul
    if not errorlevel 1 (
        call :preparar_emulador %%a
        if errorlevel 1 (
            echo   [!] No se pudo preparar %%a. Sigo con los demas.
            set /a FALLIDOS+=1 >nul
        ) else (
            set /a PREPARADOS+=1 >nul
        )
    )
)
if %PREPARADOS% equ 0 if %FALLIDOS% equ 0 (
    echo   [X] No hay emuladores conectados. Revisa ADB y vuelve a intentar.
    goto fin
)
REM Un emulador abierto o reiniciado despues pierde el reverse: el vigilante lo repone.
start "Emuladores - adb reverse" powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%RAIZ%scripts\vigilar-emuladores.ps1" -Adb "%ADB%"

echo.
echo   Listo. Deja abiertas las ventanas del emulador, la API, la cola, las tareas, Reverb, Metro
echo   y "Emuladores - adb reverse" ^(repone la conexion si abres o reinicias otro emulador^).
echo   Emuladores conectados al entorno local: %PREPARADOS%.
if %FALLIDOS% gtr 0 echo   [!] Emuladores con error: %FALLIDOS%. Revisa los mensajes de arriba.
echo.
echo   - Panel admin web: http://localhost:8000
echo   - Recargar la app: pulsa R dos veces en el emulador ^(o r en Metro^).
echo.
echo   Solo si tocaste android/ o instalaste una libreria nativa:
echo       cd frontend  y luego  npm run android
echo.

:fin
pause
exit /b

:preparar_emulador
set "DISPOSITIVO=%~1"
REM Cada emulador espera su propio arranque: uno que aun inicia no tiene listo el
REM gestor de paquetes, parece que le falta la app y se ponia a compilarla.
set /a ESPERA_BOOT=0
:preparar_esperar_boot
set "BOOT_D="
for /f "delims=" %%b in ('%ADB_CMD% -s %DISPOSITIVO% shell getprop sys.boot_completed') do set "BOOT_D=%%b"
if not "!BOOT_D:~0,1!"=="1" (
    set /a ESPERA_BOOT+=1
    if !ESPERA_BOOT! gtr 60 (
        echo   [X] %DISPOSITIVO% no termino de arrancar en 2 minutos.
        exit /b 1
    )
    if !ESPERA_BOOT! equ 1 echo         %DISPOSITIVO% aun esta arrancando, esperando...
    timeout /t 2 /nobreak >nul
    goto preparar_esperar_boot
)
echo         Preparando %DISPOSITIVO% para desarrollo local...
%ADB_CMD% -s %DISPOSITIVO% reverse tcp:8081 tcp:8081
if errorlevel 1 exit /b 1
%ADB_CMD% -s %DISPOSITIVO% reverse tcp:8000 tcp:8000
if errorlevel 1 exit /b 1
REM Cambios en vivo (WebSocket de Reverb).
%ADB_CMD% -s %DISPOSITIVO% reverse tcp:8080 tcp:8080
if errorlevel 1 exit /b 1

REM Staging y debug comparten paquete: que exista no significa que use Metro.
%ADB_CMD% -s %DISPOSITIVO% shell dumpsys package %PAQUETE% | findstr /c:"DEBUGGABLE" >nul
if errorlevel 1 (
    echo         Falta la version de desarrollo. Compilando e instalando debug...
    pushd "%RAIZ%frontend"
    call npm.cmd run android -- --mode debug --device %DISPOSITIVO% --no-packager --active-arch-only
    set "INSTALACION_RESULTADO=!errorlevel!"
    popd
    if not "!INSTALACION_RESULTADO!"=="0" (
        echo   [X] No se pudo instalar la app de desarrollo. Revisa el error anterior.
        exit /b 1
    )
)
echo         Reiniciando la app de desarrollo en %DISPOSITIVO%...
%ADB_CMD% -s %DISPOSITIVO% shell am force-stop %PAQUETE%
if errorlevel 1 exit /b 1
REM Metro por localhost:8081 ^(adb reverse^) y no por 10.0.2.2, que se queda en "Loading from 10.0.2.2".
%ADB_CMD% -s %DISPOSITIVO% push "%RAIZ%scripts\metro-localhost.sh" /data/local/tmp/metro-localhost.sh >nul 2>&1
%ADB_CMD% -s %DISPOSITIVO% shell run-as %PAQUETE% sh /data/local/tmp/metro-localhost.sh >nul 2>&1
%ADB_CMD% -s %DISPOSITIVO% shell am start -n %PAQUETE%/com.comercioapp.MainActivity
exit /b %errorlevel%
