# Pruebas de carga de Vitrina

Los scripts prueban una copia independiente del servidor, con el mismo codigo
e imagenes de preproduccion. No usan datos ni tokens de desarrollo o de la app
instalada. El proyecto Docker es `vitrina-carga`, la BD `vitrina_load` y los
volumenes son exclusivos de ese proyecto. Firebase queda deshabilitado.

## Catálogo y apertura de tiendas, 19 y 20 de diciembre de 2026

Los perfiles `tiendas-anterior` y `tiendas` alternan el listado de negocios de
Productos y la primera página de una tienda, con 3 s de pausa por usuario.
Ambos usan el mismo servidor e índices. El primer perfil reproduce las
peticiones de la versión anterior. El segundo pide `vista=tarjetas` en el
listado y solo la sección de productos en la ficha. El generador elige entre
los negocios visibles para que una tienda vetada en un ensayo previo no
produzca un 404 artificial.

Entorno local de carga con 100 negocios (95 visibles), 2000 productos y
1000 cuentas sintéticas. PHP tuvo 2 CPU y 5 procesos FPM. MySQL tuvo 2 CPU.
Cada ensayo incluyó 10 s de subida, 35 s a la concurrencia indicada y 10 s
de bajada, salvo donde se indica otra duración. Todos dieron 0 % de errores
HTTP. El p95 es el tiempo dentro del cual respondió el 95 % de las
solicitudes a la API. El objetivo es menos de 1000 ms.

| Peticiones | Usuarios | Solicitudes | Bytes/solicitud | Mediana | p95 |
|---|---:|---:|---:|---:|---:|
| Anteriores | 150 | 2292 | 21 538 | 35 ms | 84 ms |
| Actuales | 150 | 2165 | 12 396 | 44 ms | 2315 ms |
| Anteriores, repetición | 150 | 2206 | 21 536 | 70 ms | 583 ms |
| Actuales, repetición | 150 | 2262 | 12 390 | 41 ms | 338 ms |
| Anteriores | 300 | 3893 | 21 559 | 275 ms | 2432 ms |
| Actuales | 300 | 3758 | 12 414 | 601 ms | 2409 ms |
| Actuales, repetición | 300 | 4353 | 12 386 | 88 ms | 909 ms |
| Actuales con gzip | 300 | 4526 | 3061 | 43 ms | 305 ms |
| Actuales con gzip, 100 s de carga estable | 300 | 10 563 | 2951 | 67 ms | 707 ms |

La reducción de datos resultó estable en estas muestras. Sin compresión,
las solicitudes actuales transfirieron un 42 % menos en promedio. Caddy
comprime las respuestas grandes del listado, el mapa y la ficha si el
cliente admite gzip. Los datos sintéticos son repetitivos, especialmente
los nombres. El ahorro con gzip variará con los catálogos reales.

En la prueba de 100 s, el p95 fue de 680 ms para el listado y 718 ms para
la ficha. PHP llegó a usar las dos CPU asignadas. Los tiempos variaron
incluso repitiendo el mismo perfil. El generador, los emuladores y el
servidor compartían equipo y PHP llegó al límite de cinco procesos.
Estas pruebas no aíslan el efecto de la compresión en la latencia.
Tampoco incluyen descargar imágenes, dibujar la pantalla ni simular la
red de un celular. Para dimensionar el servidor conviene repetirlas desde
otro equipo, durante más tiempo y con el tráfico de pedidos y búsquedas.

### Pantalla de Explorar en Android

En un emulador de desarrollo, con Productos y Servicios ya visitados, se
alternaron los dos módulos cinco veces con 1,3 s entre toques. Se reiniciaron
las estadísticas de `dumpsys gfxinfo com.comercioapp` antes de cada serie.

| Serie | Cuadros fuera de plazo | Tiempo por cuadro, p95 |
|---|---:|---:|
| Inicial | 68 de 324 (21,0 %) | 73 ms |
| Tras ajustar transiciones y listas | 6 de 408 (1,5 %) | 34 ms |
| Repetición con la versión final | 35 de 375 (9,3 %) | 53 ms |

La transición programada pasó de 340 a 240 ms. La tabla incluye los cuadros
entre toques. La carga del equipo, la caché y otros cambios visuales entre
series afectan la medición. Falta verificar en teléfonos físicos con la
versión de distribución.

### Reproducir la comparación

Usar imágenes de Docker construidas con el código actual. El script levanta
el entorno con `--no-build`. Si Caddy ya estaba activo con la configuración
anterior, recargar el Caddyfile en el contenedor del proyecto de carga.
El CSV y el informe calculan los bytes medios con `data_received / http_reqs`.

```powershell
.\probar-carga.ps1 -Users 150,300 -Profile tiendas-anterior -Hold 35s -Ramp 10s -CatalogEncoding identity -Prefix previo
.\probar-carga.ps1 -Users 150,300 -Profile tiendas -Hold 35s -Ramp 10s -CatalogEncoding identity -Prefix actual
.\probar-carga.ps1 -Users 300 -Profile tiendas -Hold 35s -Ramp 10s -CatalogEncoding gzip -Prefix comprimido
.\probar-carga.ps1 -Users 300 -Profile tiendas -Hold 100s -Ramp 10s -CatalogEncoding gzip -Prefix larga
python .\load\report.py
```

## Resultado del 9 de diciembre de 2026

Mismos limites que en noviembre (PHP 2 CPU/512 MiB con 5 procesos FPM, MySQL
2 CPU/1 GiB, k6 en el mismo PC). Codigo de `main` en b26cc95 mas los arreglos
de ese dia. El perfil nuevo `todo` reparte a los usuarios desde el primer
segundo entre catalogo, busqueda, ficha, historial, pedidos (recoger en la
tienda) y los modulos nuevos: vitrina publica, propiedades y «¿Que hay
cerca?», actividades, empleos, destinos y cotizacion de Transporte.

| Perfil | Usuarios | Solicitudes/s | p50 | p95 | Errores | Criterio |
|---|---:|---:|---:|---:|---:|---|
| todo | 50 | 16 | 30 ms | 65 ms | 0% | Aprobado |
| todo | 100 | 32 | 31 ms | 71 ms | 0% | Aprobado |
| todo | 200 | 64 | 36 ms | 81 ms | 0% | Aprobado |
| todo | 300 | 90 | 104 ms | 804 ms | 0% | Aprobado (al limite) |
| todo | 500 | 99 | 1,77 s | 2,90 s | 0% | No aprobado |
| nuevas (solo modulos nuevos) | 200 | 62 | 30 ms | 86 ms | 0% | Aprobado |
| nuevas | 500 | 99 | 1,67 s | 2,64 s | 0% | No aprobado |
| mixed (comparable con noviembre) | 200 | 64 | 37 ms | 333 ms | 0% | Aprobado |
| polling (refresco cada 5 s) | 1000 | 135 | 930 ms | 2,70 s | 0% | No aprobado |

El techo sigue en unas 90-100 solicitudes/s con 2 CPU de PHP: desde ahi PHP
queda al 100% de su cuota y las respuestas hacen fila, sin errores ni 5xx.
Los modulos nuevos no cambian ese techo: con 200 usuarios responden con p95
de 86 ms. Frente a noviembre, mixed con 200 paso de 265 a 333 ms y polling con
1000 de 2,30 a 2,70 s (mas logica por pedido y mas tablas); 300 usuarios en
`todo` ahora cumplen el criterio.

**Limites por IP.** Desde el 9 de noviembre la API limitaba a 300 solicitudes
por minuto por IP (`throttle:api-ip`) y el nginx de Docker a 10/s por IP. Como
k6 sale de una sola IP, del 36% (50 usuarios) al 93% (500) de las respuestas
fueron 429, y lo mismo les pasaria a los celulares de un operador que comparten
IP publica (CGNAT). Desde el 9 de diciembre, con sesion ambos limites cuentan
por persona (Laravel por usuario, `VITRINA_LIMITE_API_USUARIO`, 300/min; nginx
por token, 10/s) y sin sesion siguen por IP. Las mediciones de la tabla se
hicieron con los limites relajados; repetidas con la configuracion real dieron
0 respuestas 429: con 100 usuarios p95 de 72 ms y con 300, de 1,09 s (al techo
de CPU, igual que antes). El entorno de carga ya no relaja ningun limite.

## Resultado del 6 de noviembre de 2026

Con PHP limitado a 2 CPU/512 MiB (5 procesos FPM) y MySQL a 2 CPU/1 GiB:

| Usuarios simulados, perfil mixed | p95 | Errores HTTP | Criterio de velocidad |
|---:|---:|---:|---|
| 10 | 54 ms | 0% | Aprobado |
| 50 | 52 ms | 0% | Aprobado |
| 100 | 56 ms | 0% | Aprobado |
| 200, meseta de 3 minutos | 265 ms | 0% | Aprobado |
| 300 | 1,60 s | 0% | No aprobado |
| 500 | 3,45 s | 0% | No aprobado |
| 1000 | 10,19 s | 0% | No aprobado |

El criterio propuesto fue p95 < 1 s y errores < 1%. PHP llego a su cuota de CPU
y al maximo de 5 procesos FPM; no hubo reinicios ni agotamiento de memoria.
No se modifico el codigo del backend para mejorar artificialmente el resultado.

Se ensayaron tambien 1000 usuarios repartidos entre pantallas: crearon 595
pedidos, con p95 de 10,21 s y sin errores HTTP. El ensayo sostenido de 200
usuarios completo 14881 solicitudes y creo/cancelo 1178 pedidos en unos 208 s
totales, con una meseta de 180 s.

Con 1000 usuarios en el perfil polling (pausa de 5 s despues de responder),
el p95 fue 2,30 s. En el perfil abierto, con objetivo de 200 solicitudes/s
durante la meseta, el p95 fue 8,23 s y 2512 iteraciones no pudieron iniciarse
al alcanzarse el limite de 1000 VU mientras el servidor demoraba en responder.
Esas omisiones no son respuestas HTTP exitosas ni errores HTTP del servidor:
significan que no se completo la carga planificada. El generador no agoto CPU
ni memoria. Con 50 usuarios iniciando sesion, p95 de 280 ms y 0% de errores.

Las once mediciones publicadas enviaron 61453 solicitudes y crearon 2734
pedidos. Son resultados locales con datos sinteticos, no una certificacion
de 1000 usuarios reales ni del hosting definitivo. La referencia favorable
es la mezcla ensayada con 200 usuarios; para dimensionar hay que conservar
margen para otros tipos de actividad, picos y crecimiento de datos.
Al cortar los ensayos saturados quedaron 86 pedidos sinteticos pendientes
porque el generador no alcanzo a enviar su cancelacion. Permanecen solamente
en la copia de carga, que se detuvo al terminar; no son pedidos reales.

Prioridades antes de prometer capacidad para mil usuarios activos: revisar
CPU y procesos PHP-FPM, reducir la carga del refresco automatico y repetir
la medicion en el servidor definitivo con el generador en otra maquina.

El [informe detallado](artifacts/carga/informe.md) contiene todas las pruebas,
percentiles, recursos y limitaciones; el [CSV](artifacts/carga/resultados.csv)
permite revisar los valores originales. Los perfiles SQL diagnosticos de
catalogo, busqueda e historial devolvieron 200 con 6, 5 y 6 consultas,
respectivamente; no se observo una explosion de consultas en esas muestras.

## Ejecutar

Con Docker Desktop abierto, desde la raiz en PowerShell:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\probar-carga.ps1
```

La primera vez crea 1000 cuentas, 100 negocios, 2000 productos y 20000 pedidos
historicos. Cada ejecucion corre ademas `load/fixtures-nuevas.php`: aprueba los
negocios de carga, crea 300 propiedades, 150 actividades y 300 vacantes (una
sola vez) y renueva los tokens cuando tienen mas de 6 dias (Sanctum los vence
a los 7). Genera un token Sanctum individual por cuenta; los ingresos se
prueban por separado para no confundir bcrypt con la actividad ya autenticada.
No ejecuta `migrate:fresh` ni borra datos de otro entorno.

El perfil `mixed` consulta negocios, busca productos, abre un negocio, consulta
el historial y crea/consulta/cancela pedidos, con pausas de tres segundos.
Incluye rampa, meseta y descenso en cada escalon de concurrencia.

```powershell
# Subir gradualmente desde diez hasta mil usuarios
.\probar-carga.ps1 -Users 10,50,100,300,500,1000 -Hold 60s -Ramp 15s

# Consultas periodicas: una cada cinco segundos por usuario
.\probar-carga.ps1 -Users 1000 -Profile polling -Hold 60s -Prefix polling

# Refresco a una tasa fija, incluso si el servidor se vuelve lento (200 req/s)
.\probar-carga.ps1 -Users 1000 -Profile polling-open -Hold 60s -Prefix refresco

# Actividad sostenida durante tres minutos
.\probar-carga.ps1 -Users 100 -Hold 180s -Prefix sostenida

# Ingresos reales, con bcrypt y cuentas diferentes
.\probar-carga.ps1 -Users 50 -Profile login -Hold 60s -Prefix ingresos

# Usuarios repartidos entre pantallas desde el primer segundo
.\probar-carga.ps1 -Users 1000 -Profile balanced -Hold 60s -Prefix distribuida

# Todo junto, incluidos los modulos nuevos (propiedades, actividades, empleos, Transporte)
.\probar-carga.ps1 -Users 50,100,200,300,500 -Profile todo -Prefix dic

# Solo los modulos nuevos
.\probar-carga.ps1 -Users 200,500 -Profile nuevas -Prefix dic

# Informe legible y CSV (solo biblioteca estandar de Python)
python .\load\report.py
```

Desde `powershell.exe -File` usa los valores por defecto o un solo `-Users`;
para pasar una lista, llama al script desde una sesion PowerShell como arriba.
Cada combinacion Prefix/Profile/Users debe ser unica si quieres conservar
resultados anteriores; los archivos de esa combinacion se reemplazan.

## Recursos y criterios

PHP tiene 2 CPU, 512 MiB y los 5 procesos FPM de la imagen original. MySQL tiene
2 CPU y 1 GiB. k6 tiene 2 CPU y 2 GiB; se muestrea su consumo y el del servidor.
HTTPS valida la CA local, sin desactivar la verificacion TLS.

Los criterios iniciales propuestos son menos de 1% de errores y p95 inferior
a un segundo. Un codigo 99 de k6 significa que incumplio un criterio de
rendimiento: se guarda el resultado y se sigue con el siguiente escalon.
El ensayo se interrumpe si supera 1% de errores despues de los primeros 40 s.

Las mediciones se guardan en `artifacts/carga`: JSON originales, registros,
consumo de recursos, `resultados.csv` e `informe.md`. No compartas
`fixtures.json`: contiene los tokens de estas cuentas locales. Todo ese
directorio queda fuera de Git.

El numero de usuarios es concurrencia simulada, no cuentas registradas. El
generador comparte equipo con el servidor; la latencia de internet, el hosting
definitivo, las imagenes, el GPS y Firebase bajo carga requieren otras pruebas.
Los datos son sinteticos y las pruebas duran minutos, no horas. El informe
explica las limitaciones de los percentiles y del modelo cerrado de k6.
Si la navegacion se ralentiza mucho, el perfil mixed puede no alcanzar el paso
de crear pedidos: consulta la columna de pedidos realmente creados y usa el
perfil balanced para incluir escrituras desde el comienzo.

Metodologia y criterios: [API load testing](https://grafana.com/docs/k6/latest/testing-guides/api-load-testing/)
y [umbrales de k6](https://grafana.com/docs/k6/latest/using-k6/thresholds/).

## Detener solamente el entorno de carga

```powershell
docker compose --env-file .env.preproduccion -f compose.preproduccion.yaml -f compose.carga.yaml -p vitrina-carga stop
```

Esto conserva sus datos y no detiene `vitrina-preproduccion`.
