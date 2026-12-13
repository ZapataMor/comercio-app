[CmdletBinding()]
param(
    # Sale con 0 si hay algo escuchando en ese puerto.
    [int]$Puerto,
    # Sale con 0 si hay un php.exe corriendo "artisan <Artisan>" (p. ej. queue:work).
    [string]$Artisan,
    # Espera hasta N segundos a que Metro responda "packager-status:running" (0 si responde).
    [int]$EsperarMetro
)

# Ayudante de iniciar-emulador.bat: evita abrir servicios repetidos (dos Reverb en el
# 8080 se reparten las conexiones y los cambios en vivo se pierden; un segundo Metro
# falla porque el 8081 esta ocupado) y espera a Metro antes de relanzar la app.

$ErrorActionPreference = 'SilentlyContinue'

function Metro-Listo {
    try {
        # Metro responde sin charset y PowerShell 5.1 entrega bytes en vez de texto.
        $c = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 -Uri 'http://127.0.0.1:8081/status').Content
        if ($c -is [byte[]]) { $c = [Text.Encoding]::UTF8.GetString($c) }
        $c -match 'packager-status:running'
    } catch { $false }
}

if ($PSBoundParameters.ContainsKey('EsperarMetro')) {
    $hasta = (Get-Date).AddSeconds($EsperarMetro)
    do {
        if (Metro-Listo) { exit 0 }
        Start-Sleep -Seconds 1
    } while ((Get-Date) -lt $hasta)
    exit 1
}

if ($Puerto) {
    if (Get-NetTCPConnection -State Listen -LocalPort $Puerto) { exit 0 }
    exit 1
}

if ($Artisan) {
    $patron = "*artisan*$Artisan*"
    $activo = Get-CimInstance Win32_Process -Filter "Name='php.exe'" |
        Where-Object { $_.CommandLine -like $patron }
    if ($activo) { exit 0 }
    exit 1
}

exit 2
