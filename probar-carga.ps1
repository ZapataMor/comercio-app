param(
    [ValidateRange(1, 1000)][int[]]$Users = @(10, 50, 100, 300, 500, 1000),
    [ValidateSet('mixed', 'balanced', 'polling', 'polling-open', 'login', 'nuevas', 'todo', 'tiendas', 'tiendas-anterior', 'tiendas-fotos')][string]$Profile = 'mixed',
    [string]$Hold = '60s', [string]$Ramp = '15s', [int]$Pause = 3,
    [ValidatePattern('^[a-z0-9-]+$')][string]$Prefix = 'base',
    [ValidateSet('gzip', 'identity')][string]$CatalogEncoding = 'gzip',
    [ValidateSet(0, 2, 4)][int]$Kvm = 0
)
. "$PSScriptRoot\scripts\preproduccion-common.ps1"
$LoadArgs = @('compose', '--env-file', "$Root\.env.preproduccion", '-f', "$Root\compose.preproduccion.yaml", '-f', "$Root\compose.carga.yaml", '-p', 'vitrina-carga')
if ($Profile -eq 'tiendas-fotos') {
    $LoadArgs += @('-f', "$Root\compose.carga-fotos.yaml")
    $imagenFotos = & $Docker image ls -q vitrina-backend:carga-fotos
    if (-not $imagenFotos) {
        & $Docker @LoadArgs build app
        if ($LASTEXITCODE -ne 0) { throw 'Fallo la compilacion de la imagen con Redis para el catalogo.' }
    }
}
$OutputDir = "$Root\artifacts\carga"
New-Item -ItemType Directory -Force $OutputDir | Out-Null
$cpuGenerador = @()
if ($Kvm) {
    if ($Profile -ne 'tiendas-fotos' -or $Ramp -notmatch '^\d+s$' -or $Hold -notmatch '^\d+s$') {
        throw 'Para KVM usa tiendas-fotos y tiempos en segundos, por ejemplo -Ramp 10s -Hold 60s.'
    }
    # Los pares contiguos comparten núcleo en esta máquina. El generador
    # usa otros núcleos y queda fuera del presupuesto global del servidor.
    $cpuDisponibles = [int](& $Docker info --format '{{.NCPU}}')
    if ($cpuDisponibles -lt 11) { throw 'El mapa de CPU de este ensayo requiere los índices 0 a 10.' }
    $cpuServidor = if ($Kvm -eq 2) { '0,2' } else { '0,2,4,6' }
    $cpuGenerador = @('--cpuset-cpus', '8,10', '-e', 'MEDIR_MESETA=1')
    $Prefix = "kvm$Kvm-$Prefix"
    # Total de 7600 o 15200 MiB. Los límites individuales de memoria no
    # son intercambiables. Todos compiten por el mismo conjunto de CPU.
    $ram = [ordered]@{app=2100; db=3000; https=1000; web=400; redis=300; queue=250; scheduler=200; reverb=200; mailpit=150}
    $overrideKvm = "$OutputDir\kvm$Kvm.yaml"
    $yaml = @('services:')
    foreach ($servicio in $ram.Keys) {
        $mib = $ram[$servicio] * $Kvm / 2
        $yaml += "  ${servicio}: {cpuset: '$cpuServidor', cpus: $Kvm, mem_limit: ${mib}m, memswap_limit: ${mib}m}"
    }
    $yaml | Set-Content -Encoding ascii $overrideKvm
    $LoadArgs += @('-f', $overrideKvm)
}
& $Docker @LoadArgs up -d --no-build --wait --wait-timeout 180
if ($LASTEXITCODE -ne 0) { throw 'Fallo el arranque del entorno independiente de carga.' }
if ($Kvm) {
    $nombres = @($ram.Keys | ForEach-Object { "vitrina-carga-$_-1" })
    $limites = & $Docker inspect --format '{{.Name}} {{.HostConfig.CpusetCpus}} {{.HostConfig.Memory}}' @nombres
    if ($LASTEXITCODE -ne 0 -or $limites.Count -ne $ram.Count) { throw 'Faltan servicios para la simulación.' }
    foreach ($linea in $limites) {
        $nombre, $afinidad, $bytes = $linea.Split(' ')
        $clave = $nombre -replace '^/vitrina-carga-|\-1$', ''
        if ($afinidad -ne $cpuServidor -or [long]$bytes -ne $ram[$clave] * $Kvm / 2 * 1MB) { throw "Límites inesperados en $nombre" }
    }
    $limites | Set-Content "$OutputDir\$Prefix-limites.txt"
}
if (-not (Test-Path "$OutputDir\fixtures.json")) {
    & $Docker @LoadArgs exec -T app php /load/fixtures.php
    if ($LASTEXITCODE -ne 0) { throw 'Fallo la preparacion de datos sinteticos.' }
}
# Modulos nuevos (propiedades, actividades, vacantes) y aprobacion de negocios; no duplica.
& $Docker @LoadArgs exec -T app php /load/fixtures-nuevas.php
if ($LASTEXITCODE -ne 0) { throw 'Fallo la preparacion de datos de los modulos nuevos.' }
if ($Profile -eq 'tiendas-fotos') {
    & $Docker @LoadArgs exec -T app php /load/fixtures-fotos.php
    if ($LASTEXITCODE -ne 0) { throw 'Fallo la preparacion de las fotos del catalogo.' }
    & $Docker @LoadArgs exec -T app php artisan vitrina:preparar-tarjetas
    if ($LASTEXITCODE -ne 0) { throw 'Fallo la preparacion de las miniaturas del catalogo.' }
}
& $Docker cp vitrina-carga-https-1:/data/caddy/pki/authorities/local/root.crt "$OutputDir\root.crt"
if ($LASTEXITCODE -ne 0) { throw 'No se pudo exportar la CA de carga.' }
$image = 'grafana/k6@sha256:3e4186aea62e11a45560bfc51e19eeafe82fc07ce069c78aff44b7ff893d9a5e'
$results = @()
$targetIp = (& $Docker inspect vitrina-carga-https-1 --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}').Trim()
foreach ($count in $Users) {
    $name = "$Prefix-$Profile-$count"
    $container = "vitrina-load-$name"
    Write-Host "Iniciando $name"
    & $Docker run -d --name $container --network vitrina-carga_default --cpus 2 --memory 2g @cpuGenerador --user 0:0 `
        -v "${Root}/load:/scripts:ro" -v "${OutputDir}:/results" `
        -e SSL_CERT_FILE=/results/root.crt -e "TARGET_IP=$targetIp" -e "USERS=$count" -e "PROFILE=$Profile" `
        -e "HOLD=$Hold" -e "RAMP=$Ramp" -e "PAUSE=$Pause" -e "RUN_NAME=$name" -e "CATALOG_ENCODING=$CatalogEncoding" `
        $image run --quiet /scripts/scenario.js | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo iniciar k6.' }
    $samples = @()
    $servicios = @('vitrina-carga-app-1', 'vitrina-carga-db-1', 'vitrina-carga-web-1', 'vitrina-carga-https-1')
    if ($Profile -eq 'tiendas-fotos') { $servicios += 'vitrina-carga-redis-1' }
    if ($Kvm) { $servicios = $nombres }
    do {
        $samples += (& $Docker stats --no-stream --format '{{json .}}' @servicios $container | ForEach-Object {
            $sample = $_ | ConvertFrom-Json
            $sample | Add-Member -NotePropertyName timeUtc -NotePropertyValue ([DateTime]::UtcNow.ToString('o')) -PassThru
        })
        $running = & $Docker inspect $container --format '{{.State.Running}}'
        if ($running -eq 'true') { Start-Sleep -Seconds 3 }
    } while ($running -eq 'true')
    $samples | ConvertTo-Json -Depth 5 | Set-Content "$OutputDir\$name-resources.json"
    $previousErrorAction = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        & $Docker logs $container *> "$OutputDir\$name.log"
    } finally { $ErrorActionPreference = $previousErrorAction }
    $exitCode = [int](& $Docker inspect $container --format '{{.State.ExitCode}}')
    $oom = & $Docker inspect $container --format '{{.State.OOMKilled}}'
    $results += [pscustomobject]@{run=$name;users=$count;exitCode=$exitCode;generatorOOM=$oom;timeUtc=[DateTime]::UtcNow.ToString('o')}
    $results | ConvertTo-Json -Depth 4 | Set-Content "$OutputDir\$Prefix-$Profile-runs.json"
    & $Docker rm $container | Out-Null
    Write-Host "Termino $name (codigo $exitCode; 99 indica umbral de rendimiento incumplido)."
    # Recuperacion entre escalones; no seguimos si k6 fallo por infraestructura.
    if ($exitCode -notin @(0, 99, 108)) { throw "Fallo k6 con codigo $exitCode. Consulta $name.log" }
    if ($Kvm) { Start-Sleep -Seconds 2 } else { Start-Sleep -Seconds 10 }
}
& $Docker @LoadArgs ps
Write-Host "Resultados: $OutputDir"
