[CmdletBinding()]
param(
    [string]$Adb,
    [int]$IntervaloSegundos = 5,
    # Revisar una sola vez y salir (para arreglar a mano sin dejar la ventana abierta).
    [switch]$UnaVez
)

# Mantiene el adb reverse de desarrollo en TODOS los emuladores encendidos.
# adb reverse es por emulador y se pierde al reiniciarlo o al abrirlo despues del
# lanzador; sin el, la app dice "No se pudo conectar con el servidor".
# 8081 = Metro, 8000 = API Laravel, 8080 = Reverb (cambios en vivo).
#
# Tambien repone la zona horaria: el emulador no sabe traducir la de Windows
# ("SA Pacific Standard Time" -> vendor.qemu.timezone=Unknown/Unknown) y tras un
# arranque en frio queda en GMT. El modo dia/noche de la app depende de esa hora.

$ErrorActionPreference = 'Continue'
$puertos = @(8081, 8000, 8080)
$zona = 'America/Bogota'

if (-not $Adb) {
    $sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
    $Adb = Join-Path $sdk 'platform-tools\adb.exe'
}
if (-not (Test-Path $Adb)) { throw "No encuentro ADB en $Adb" }

if (-not $UnaVez) {
    # Un solo vigilante aunque el lanzador se ejecute varias veces.
    $nuevo = $false
    $mutex = New-Object System.Threading.Mutex($true, 'Local\comercio-app-vigilar-emuladores', [ref]$nuevo)
    if (-not $nuevo) {
        Write-Host 'Ya hay otro vigilante de emuladores abierto. Cerrando este.'
        Start-Sleep -Seconds 3
        exit 0
    }
    $Host.UI.RawUI.WindowTitle = 'Emuladores - adb reverse'
    Write-Host "Vigilando emuladores cada $IntervaloSegundos s (puertos $($puertos -join ', ')). Deja esta ventana abierta."
}

function Obtener-Rol([string]$d) {
    $rol = (& $Adb -s $d emu avd name 2>$null | Select-Object -First 1)
    if ($rol) { $rol.Trim() } else { '' }
}

function Revisar-Emuladores {
    $dispositivos = @(& $Adb devices 2>$null |
        Where-Object { $_ -match '^(emulator-\d+)\s+device\s*$' } |
        ForEach-Object { ($_ -split '\s+')[0] })

    foreach ($d in $dispositivos) {
        # Solo con el arranque terminado: antes, "cmd alarm" aun no existe.
        $estado = @(& $Adb -s $d shell 'getprop sys.boot_completed; getprop persist.sys.timezone' 2>$null)
        if ($estado.Count -ge 2 -and "$($estado[0])".Trim() -eq '1' -and "$($estado[1])".Trim() -ne $zona) {
            & $Adb -s $d shell settings put global auto_time_zone 0 *> $null
            & $Adb -s $d shell cmd alarm set-timezone $zona *> $null
            Write-Host ("[{0}] {1} {2} -> zona {3} (estaba en {4})" -f (Get-Date -Format 'HH:mm:ss'), $d, (Obtener-Rol $d), $zona, "$($estado[1])".Trim())
        }

        $lista = (& $Adb -s $d reverse --list 2>$null) -join "`n"
        $faltan = @($puertos | Where-Object { $lista -notmatch "tcp:$_ tcp:$_" })
        if ($faltan.Count -gt 0) {
            foreach ($p in $faltan) { & $Adb -s $d reverse "tcp:$p" "tcp:$p" *> $null }
            Write-Host ("[{0}] {1} {2} -> reverse {3}" -f (Get-Date -Format 'HH:mm:ss'), $d, (Obtener-Rol $d), ($faltan -join ', '))
        }

        if ($estado.Count -ge 1 -and "$($estado[0])".Trim() -eq '1') { Revisar-PantallaRoja $d }
    }
}

# La app de desarrollo que arranca antes que Metro o que el reverse (emulador abierto
# despues del lanzador, arranque rapido desde snapshot) se queda en la pantalla roja
# "Unable to load script" y no reintenta sola. Si pasa, relanzarla cuando Metro responda.
$paquete = 'com.vitrinaapp'
$appsVistas = @{}

function Metro-Listo {
    try {
        # Metro responde sin charset y PowerShell 5.1 entrega bytes en vez de texto.
        $c = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -Uri 'http://127.0.0.1:8081/status').Content
        if ($c -is [byte[]]) { $c = [Text.Encoding]::UTF8.GetString($c) }
        $c -match 'packager-status:running'
    } catch { $false }
}

# Segundos que lleva vivo un proceso del emulador (ETIME de ps: [[D-]HH:]MM:SS).
function Edad-Proceso([string]$d, [string]$appPid) {
    $etime = "$(& $Adb -s $d shell ps -o ETIME= -p $appPid 2>$null)".Trim()
    if ($etime -notmatch '^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$') { return -1 }
    $dias = if ($Matches[1]) { [int]$Matches[1] } else { 0 }
    $horas = if ($Matches[2]) { [int]$Matches[2] } else { 0 }
    (($dias * 24 + $horas) * 60 + [int]$Matches[3]) * 60 + [int]$Matches[4]
}

# React Native usa 10.0.2.2:8081 en el emulador, una ruta lenta que se queda en
# "Loading from 10.0.2.2:8081..." o termina en "Unable to load script". Con
# debug_http_host = localhost:8081 pasa por el adb reverse. Llamar con la app detenida.
$scriptHost = Join-Path $PSScriptRoot 'metro-localhost.sh'
function Fijar-MetroLocalhost([string]$d) {
    & $Adb -s $d push $scriptHost /data/local/tmp/metro-localhost.sh *> $null
    & $Adb -s $d shell run-as $paquete sh /data/local/tmp/metro-localhost.sh 2>$null
}

function Revisar-PantallaRoja([string]$d) {
    $appPid = ("$(& $Adb -s $d shell pidof $paquete 2>$null)".Trim() -split '\s+')[0]
    if (-not $appPid) { return }

    $vista = $appsVistas[$d]
    if (-not $vista -or $vista.Pid -ne $appPid) {
        $relanzos = if ($vista) { $vista.Relanzos } else { 0 }
        # Solo la app de desarrollo carga de Metro; el APK staging no se toca.
        $debug = "$(& $Adb -s $d shell dumpsys package $paquete 2>$null)" -match 'DEBUGGABLE'
        $vista = @{ Pid = $appPid; Lista = -not $debug; Relanzos = $relanzos }
        $appsVistas[$d] = $vista
    }
    if ($vista.Lista) { return }

    # Solo procesos recientes: en uno de horas el "Running" ya salio del logcat.
    $edad = Edad-Proceso $d $appPid
    if ($edad -lt 0 -or $edad -gt 180) { $vista.Lista = $true; return }

    # Se filtra aqui y no con `logcat -e`: PowerShell 5.1 rompe las comillas de
    # 'Running "ComercioApp"' al pasarlas a adb, el filtro nunca encontraba nada
    # y la app se relanzaba cada minuto aunque hubiera cargado bien.
    $log = @(& $Adb -s $d logcat -d --pid=$appPid 2>$null | Select-String -Pattern 'Unable to load script|Running "ComercioApp"') -join "`n"
    if ($log -match 'Running "ComercioApp"') { $vista.Lista = $true; $vista.Relanzos = 0; return }
    $fallo = if ($log -match 'Unable to load script') { 'pantalla roja "Unable to load script"' }
             elseif ($edad -gt 60) { 'mas de 1 minuto cargando el JS' }
    if (-not $fallo) { return }
    if ($vista.Relanzos -ge 3) {
        $vista.Lista = $true
        Write-Host ("[{0}] {1} {2} -> la app sigue sin cargar el JS tras 3 intentos; revisa Metro" -f (Get-Date -Format 'HH:mm:ss'), $d, (Obtener-Rol $d))
        return
    }
    if (-not (Metro-Listo)) { return }

    & $Adb -s $d shell am force-stop $paquete *> $null
    Fijar-MetroLocalhost $d *> $null
    & $Adb -s $d shell am start -n "$paquete/com.comercioapp.MainActivity" *> $null
    $vista.Relanzos++
    $vista.Lista = $true
    Write-Host ("[{0}] {1} {2} -> app relanzada ({3})" -f (Get-Date -Format 'HH:mm:ss'), $d, (Obtener-Rol $d), $fallo)
}

if ($UnaVez) {
    Revisar-Emuladores
    exit 0
}

while ($true) {
    Revisar-Emuladores
    Start-Sleep -Seconds $IntervaloSegundos
}
