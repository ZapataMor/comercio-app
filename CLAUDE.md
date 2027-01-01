# Vitrina (comercio-app): contexto para Claude

Lo que Claude necesita saber para trabajar en este repo en cualquier equipo. Sale de la
memoria de trabajo acumulada hasta el 2026-12-11. El repo es **público**: aquí no van datos
sensibles (accesos al servidor, contraseñas, datos personales, IDs de cuentas). Esos quedan
solo en el PC con Windows (`artifacts/`, `backend/.env` y la memoria local de Claude); si
hacen falta en otro equipo, pedírselos al usuario. No agregarlos a este archivo.

---

## 1. Reglas de trabajo (obligatorias)

- **Todo en español, sin excepción**: respuestas, avisos de progreso, resúmenes, preguntas,
  mensajes de commit, notas y mensajes a otras sesiones. Revisarlo antes de enviar cualquier
  texto, sobre todo en sesiones largas. Los nombres del código no cambian la regla.
- **Git:** commitear directamente en `develop`. `main` es para producción (futuro). No crear
  otras ramas (tampoco `claude/*`) ni PRs salvo que el usuario lo pida. Verificar la rama
  antes de commitear.
- **Varias sesiones de Claude en el mismo checkout:** antes de editar, mirar `git status`;
  si hay cambios ajenos, repartir archivos con la otra sesión. Commitear solo lo propio con
  `git commit -- <rutas>` (un `git commit` a secas se lleva lo que otra sesión dejó en el
  índice). En archivos compartidos (`routes/api.php`, `frontend/src/api.ts`, `User.php`)
  solo ediciones puntuales.
- **Finales de línea mixtos:** `core.autocrlf=true` en Windows y en el working copy conviven
  LF y CRLF (el índice está en LF). Preferir la herramienta Edit. Si se edita por script:
  abrir con `newline=''`, detectar el final de línea del archivo y conservarlo; escribir el
  .py con Write y correrlo con `PYTHONUTF8=1`. `sed -i` de Git Bash convierte todo el archivo
  a LF. Antes de commitear revisar `git diff --stat` y `git ls-files --eol`.
- **La app no está en producción:** corre en local con datos demo y en un VPS de pruebas
  para amigos y probadores. No presentar despliegues ni migraciones "de producción" como
  tarea de cada cambio.
- **Modelo de negocio:** nunca comisiones por pedido ni pagos a través de Vitrina. Los
  pedidos se pagan en efectivo o por transferencia directa al negocio; las devoluciones las
  hace el negocio. No proponer pasarelas para pedidos. Los **planes de los negocios** sí se
  cobrarán con una pasarela en la web (no en la app: política de cobros de Play).
- **Probar de verdad:** muchas fallas solo se ven en el emulador o el teléfono (Jest las
  simula). Ver §5.

---

## 2. Qué es el proyecto

- **Marca:** el nombre para el usuario es **Vitrina** («Maicao es la vitrina comercial de
  Colombia»). `comercio-api` / `comercio-app` es solo el nombre técnico.
- **Carpetas:** `backend/` (Laravel 13, PHP ≥ 8.3, MySQL, Blade + Vite/Tailwind 4, Reverb,
  colas en BD, FCM), `frontend/` (React Native 0.86 *bare*, sin Expo, TypeScript, Hermes +
  New Architecture, Firebase Messaging + Notifee, MapLibre), `Vitrina/` (bóveda Obsidian:
  el «cerebro» de la app), `docker/` (preproducción y pruebas de carga), `load/` (k6).
- **Roles:** cliente, comerciante (dueño o trabajador de un negocio), domiciliario y
  administrador (solo web).
- **Documentos clave en la raíz:** `ENTORNO.md` (instalar en Windows), `MAC.md` (iOS en
  Mac), `DESPLIEGUE.md`, `PREPRODUCCION.md`, `PRUEBAS-CARGA.md`, `PENDIENTES-PUBLICACION.md`,
  `DECISIONES-PILOTO.md`, `ADMINISTRACION-WEB.md`, `PLAN-ADMINISTRACION-WEB.md`.
- **Bóveda `Vitrina/`:** ideas y ADR en `08 - Ideas/`, estrategia fuera del código
  (publicidad, reuniones, propiedad intelectual, planes, publicar en Play) en
  `09 - Estrategia/` con su hub `_MOC Estrategia.md`. Una idea nueva de estrategia se anota
  con fecha en la «📥 Bandeja de ideas» de ese hub, con las convenciones de la bóveda
  (frontmatter, `[[wikilinks]]`, `> [!todo]`).

---

## 3. Diseño

- Moderna, premium, que sorprenda. **Nunca** los colores de la bandera de Maicao.
- Dos modos por hora del dispositivo: **día 5:00–17:59, noche el resto**. **Toda** la app
  sigue el modo: `frontend/src/theme.tsx` (`paletas.dia` / `paletas.noche`, `useTheme()`,
  `makeStyles((c, shadow) => …)`). Nunca colores fijos en pantallas nuevas. Logo en
  `Logo.tsx` (`useModoVitrina`).
- Tipografía Sora + Inter (`frontend/assets/fonts`).
- Design system para Claude Design: https://claude.ai/artifact/LxcZ4q2gW8yk8w1Hwz5zU9 —
  actualizarlo si cambian `theme.tsx`, el logo o los íconos (`Icon.tsx`).
- **Menús:** listas de opciones con `MenuDesplegable` anclado al ícono (abajo o
  `haciaArriba`), no paneles a pantalla completa. La barra de Explorar se encoge y se aclara
  (opacidad 0,7) al desplazar; su «+» la transforma en un panel con todos los catálogos.

---

## 4. Funciones y decisiones que no se ven en el código

- **Acceso:** celular + **clave de 4 números**; en teléfono nuevo, código por WhatsApp y
  luego queda de confianza (`dispositivos_confianza`). 5 fallos bloquean (423). No existe
  acceso con contraseña en la app (el admin usa usuario/contraseña solo en la web). ADR-004.
- **Cuentas de prueba:** `php artisan vitrina:cuentas-de-prueba --force` (borra clientes y
  sus pedidos; comerciantes y domiciliarios con celulares desde `3000000000`, clave `1920`;
  lista en `comercios-demo.txt`). Trabajadores: `vitrina:trabajadores-de-prueba` (desde
  `3200000000`). En local el admin web es `admin@demo.co` / `password123` (en el VPS no).
  Tiendas abiertas 24/7: `vitrina:tiendas-24-7` abre las de `NegociosDemoSeeder::ABIERTOS_24_7`
  (12); con `--sembrar` crea las que falten y da a sus dueños celulares desde `3000000100`.
  En el VPS son los negocios 12 a 23 (desde 2026-12-22).
- **Cuentas para los revisores de Google y Apple:** los dos celulares de `WHATSAPP_CELULARES_REVISION`
  (cliente que también es domiciliario, y comerciante) ven el código en pantalla al entrar, tras acertar
  la clave, aunque WhatsApp esté encendido. A esos números nunca se les envía nada y no pueden usar
  «Olvidé mi clave». `vitrina:cuentas-de-revision --clave=… --negocio=…` las crea, repara o desbloquea.
  Los datos del VPS están en `artifacts/hostinger/cuentas-revision.txt`.
- **WhatsApp:** Cloud API de Meta propia (no Twilio ni Firebase). Con `WHATSAPP_DRIVER=log` el código
  sale en pantalla (`codigo_prueba`); con `cloud` llega de verdad. Desde el 2026-12-31 el **número propio**
  está registrado en una cuenta de WhatsApp nueva («Vitrina», aparte de la de prueba) con su método de
  pago; las plantillas se crean en esa cuenta. Probado el 2027-01-01: con la app de Meta «Sin publicar» aceptaba los
  mensajes y no los entregaba; hay que dejarla publicada. `whatsapp:probar` dice «Listo» aunque luego falle:
  si llegó se ve en `GET /{waba_id}?fields=analytics…` (enviados y entregados). Guía: `Vitrina/00 - Inicio/Configurar WhatsApp Cloud API.md`.
- **Quién no recibe WhatsApp:** los revisores y las cuentas de prueba (`WHATSAPP_CELULARES_PRUEBA`,
  celulares o rangos) ven el código en pantalla al entrar, tras acertar la clave, aunque WhatsApp esté
  encendido (`CodigosTelefono::sinWhatsApp`); nunca se les envía nada ni pueden usar «Olvidé mi clave».
- **Códigos de pedidos por WhatsApp** (2026-12-31, `App\Jobs\EnviarCodigoPedido`): el de recogida al
  domiciliario cuando toma el pedido y el de entrega al cliente cuando lo recogen, solo a celulares
  verificados. Va en la cola y si falla el pedido sigue (el código está en la app). Se apaga con
  `WHATSAPP_CODIGOS_PEDIDOS=false`, y así está desde el 2027-01-01: Meta
  exige códigos de 6 números y estos son de 4. Plantilla `codigo_pedido`, de **autenticación** y texto fijo: Meta rechazó las de utilidad con el número del pedido y el negocio (`INCORRECT_CATEGORY`).
- **Google:** módulo nativo propio `GoogleAccesoPackage.kt` con Credential Manager (no
  `@react-native-google-signin`). El ID de cliente web está en `src/config.ts` y en
  `GOOGLE_CLIENT_IDS` del backend. Un correo existente no se une solo (409): se conecta desde
  Mi información. Consentimiento en modo Prueba; faltan SHA-1 de producción y publicarlo.
  En iOS no existe aún.
- **Mapa:** MapLibre + teselas de OpenFreeMap (Google rechazó la facturación; no volver a
  proponer Google Maps). Todo en `components/Mapa.tsx` y `estiloMapa.ts`. Trampas: el
  `onPress` de un `Marker` necesita `e.stopPropagation()`; la capa `park` pinta la Guajira
  de verde (se usa `landcover`); mapas pequeños redondeados con `androidView="texture"`; el
  zoom es uno menos que el de Google. Para producción, servir teselas propias (PMTiles).
- **Buscador de los mapas** (`BuscadorMapa.tsx`, `/api/mapa/buscar`): entiende direcciones («Calle 15 # 10-20»,
  «cra 10 con 15») y busca sitios, barrios y negocios, sin Google ni servicios de afuera. `App\Support\Direcciones`
  cruza las calles guardadas en `backend/resources/mapa/`: `calles.json` (OpenStreetMap, `vitrina:calles-del-mapa`) y
  `lugares.json` (Overture Maps, `scripts/lugares-del-mapa.py`). Lo que falte (un restaurante sin
  cuenta) se agrega en `/admin/lugares` o en `LugaresMapaSeeder`: no sale con pin propio, solo al buscarlo.
- **Tiempo real:** Reverb + `pusher-js`. Se importa `{ Pusher }` de `pusher-js/react-native`
  y el transporte es `'ws'` con `forceTLS` (no `'wss'`): con lo otro nunca conectó y Jest no
  lo veía. Las pantallas tienen refresco de respaldo.
- **GPS del domiciliario en segundo plano** (Android): servicio en primer plano de Notifee
  tipo `location` (reemplazado en el manifiesto con `tools:replace`; Notifee lo declara
  `shortService` y Android lo corta a los 3 min). Solo se inicia con la app activa. Sin
  timers de JS con la pantalla apagada: el envío va con cada lectura del GPS. El rastreo es
  de módulo y sobrevive al desmontar la UI.
- **Alarma de pedidos** (`alarmaPedidos.ts`): notificación de Notifee con `loopSound` y
  sonido de 10 s. Publicar dos veces seguidas la misma la deja muda (por eso 15 s de
  espera); solo suena una a la vez; bajar la cortina la calla. Verificar con
  `adb shell dumpsys notification --noredact` (`mSoundNotificationKey`).
- **Categorías:** tres conceptos: `categorias` (secciones del menú de un negocio),
  `tipos_negocio` (Restaurante, Barbería…) y `categorias_catalogo` (globales del admin).
  Productos, negocios y categorías tienen `nombres_alternos` para la búsqueda.
- **Secciones de servicios:** los `servicios_generales` (Técnico de aires, Electricistas…) son
  secciones. El negocio elige hasta 5 para cada servicio (tabla `servicio_seccion`; app en
  `SeccionesServicio`, web en `_servicio_form`). Al tocar una en «Servicios más pedidos» o «Más
  servicios» sale la lista de servicios (`ServiciosSeccion`), no la búsqueda, y tocar uno lo abre en
  un modal sobre la lista (`VistaPreviaServicio`); desde ahí se pide la cita o se va a la tienda, ya
  en él (`Negocio` con `servicioId`). Los servicios sin ninguna sección salen si su nombre o
  el tipo de su negocio traen la palabra `buscar`; la descripción no cuenta.
- **Sabores por porciones** (2026-12-28): un producto puede traer N porciones (`porciones_sabor`, llamadas bolas,
  porciones o sabores) que el cliente reparte entre los sabores de una lista, repitiendo si quiere. Las listas
  (`listas_sabores`) son del negocio y sirven para varios productos: marcar «Se acabó» una vez lo quita de todos.
  Un extra «con_sabor» (bola adicional) suma una porción por elegir. La suma debe ser exacta: la app no deja
  agregar y el servidor lo valida (`OpcionesPedido`). Todos los sabores valen lo mismo. Una app vieja que edita
  el producto no borra sus sabores. App: `PersonalizarSabores` (cliente), `EditorSabores` y `HojaSabores`
  (comerciante); web: «Sabores» en el catálogo. Demo: `SaboresDemoSeeder` (Helados La Nieve).
- **Características que el cliente elige** (2026-12-30): el negocio define en cada producto o servicio lo que cambia
  (relleno, color, tamaño…): elegir una, varias o escribir, obligatoria o no, y cuánto suma cada opción
  (`personalizacion`). Lo elegido queda en `elecciones` del pedido o de la cita, con su precio; valida el servidor
  (`App\Support\Personalizacion`). Una app vieja no las borra al editar. App: `ElegirCaracteristicas` (cliente) y
  `EditorCaracteristicas` (comerciante). Demo: `PersonalizacionDemoSeeder`.
- **Tiempo de entrega de un servicio** (2026-12-30): son dos tiempos. `duracion_minutos` es lo que la cita ocupa en
  la agenda (menos de un día) y `entrega_minutos`, opcional, lo que tarda el trabajo (un tejido: 3 días), en horas,
  días, semanas o meses. No juntarlos: con días en la duración el cliente no encontraba hora libre. La cita guarda la
  entrega prometida al pedirla. `App\Support\TiempoServicio` y `src/duracion.ts`. Los productos siguen en minutos.
- **Fotos del catálogo demo:** reales, nunca hechas con IA. Están en
  `database/seeders/imagenes/catalogo/` (Wikimedia Commons, autor y licencia en
  `FUENTES.md`; `catalogo.json` las asigna por nombre de producto y tipo de negocio).
  `ImagenesDemoSeeder` / `vitrina:fotos-de-prueba` solo cambian fotos vacías o de demo.
- **Consultas abiertas** (`Solicitudes`, `config/solicitudes.php`, tipos `drogueria` y
  `mercado`): los negocios abiertos a ≤ 3 km ofertan a ciegas entre sí, en orden de llegada
  (no por precio), máx. 8 ofertas; anónimo (solo barrio) hasta elegir; elegir crea un pedido
  ya aceptado. **Droguerías** (`ConsultaDrogueria`): el cliente cuenta qué siente, 20 min;
  frases de alarma → aviso de urgencias 123. **Lista de mercado** (`ConsultaMercado`):
  Minimercado y Supermercado, 30 min, hasta 30 productos; la tienda cotiza por producto (con
  sugerencias de su catálogo por palabra completa del nombre), el cliente ve «Tiene X de Y»,
  lo que falta y lo de «otra marca» (solo si aceptó reemplazos). Desde el 2026-12-30: 30 huevos se cotizan como un
  panal x30, no 30 (`ConsultaMercado::paquetes`); la lista a medio hacer se guarda en el teléfono (`mercado.ts`), y con dos
  ofertas o más sale la tabla `CompararOfertas` (el orden de las ofertas no cambia). Faltando 5 minutos se le avisa al cliente
  si tiene ofertas sin elegir (`solicitudes:avisar-cierre`). Datos: `MercadoDemoSeeder`.
- **Droguerías apagadas** (2026-12-28): Google Play rechazó la app porque las funciones médicas exigen
  cuenta de organización y la de Vitrina es personal. En la app se quitó la consulta «¿Te sientes mal?»;
  en el servidor `App\Support\Droguerias` (`VITRINA_DROGUERIAS`, apagado) oculta droguerías, medicamentos
  y sus consultas. No encenderlo hasta tener cuenta de organización, declararlo en Play y publicar una
  versión nueva. La lista de mercado sigue.
- **Vista pública limitada** (2026-12-27): sin sesión se ven fotos, nombres, descripciones y reseñas,
  pero no precios, salarios, quién está abierto, horarios, direcciones, mapas ni contactos. Lo quita el
  servidor (middleware `limitada`, `InformacionLimitada`): esos campos llegan en `null` con
  `limitado: true`, y los mapas piden sesión (401). Un campo nuevo de ese tipo va en `OCULTOS`. En la
  app, `null` con `limitado` no es «Gratis» ni «Cerrado»: se muestra `InfoConCuenta`. Sin sesión,
  propiedades, actividades y empleos se buscan solo por el título.
- **Negocio sin punto en el mapa** (2026-12-29): el punto es opcional (hay quien atiende desde su casa) y sin él no
  sale en el mapa con ningún filtro. La guía de crear negocio lo pregunta antes de seguir, y el Inicio del
  comerciante lo avisa (`AvisoSinMapa`) y deja fijarlo ahí mismo; «Prefiero no salir en el mapa» lo calla en ese teléfono.
- **Negocios desde casa** (2026-12-29, `negocios.desde_casa`): quien trabaja bajo pedido desde su casa marca el punto
  (obligatorio), pero en público solo sale el barrio: ni dirección, ni mapa, ni buscador del mapa. El cliente la ve
  solo si va a recoger y el pedido está `listo` (`clienteVeDondeRecoger`); el domiciliario, desde que lo toma y mientras
  tenga que ir (`domiciliarioVeDondeRecoger`). A domicilio el cliente no la ve, ni al domiciliario en el mapa mientras
  esté a menos de 200 m de la casa (`UbicacionDomiciliario::paraCliente`). Todo listado nuevo de negocios usa
  `direccionPublica()`, `puntoPublico()` o `enMapa()`, nunca `direccion`/`lat` directo. Con cita,
  el cliente la ve en «Mis citas» desde que se la confirman hasta que termina (`Cita::clienteVeLaCasa`).
- **Módulos de la app:** el admin enciende o apaga los catálogos (Productos, Servicios,
  Propiedades, Empleos, Transporte, Actividades) en `/admin/modulos` (`ModulosApp`, ajuste
  `modulos_apagados`). La app los lee de `/api/ajustes` (`modulos.ts`) y solo los oculta en la
  barra de Explorar y en «Mi espacio». La API (`modulo:x`, middleware `ModuloActivo`) frena
  ver y empezar algo nuevo (403 `modulo_apagado`); lo en curso y lo propio siguen andando. «Mi perfil» va siempre arriba a
  la derecha (ya no en la barra inferior).
- **Historial de actividad** (2026-12-29, `/admin/historial`, solo web): el middleware `RegistrarHistorial`
  anota las entradas y cada acción que sale bien, con el texto de `Historial::acciones()`. Toda ruta nueva que
  cambie datos lleva ahí su entrada (o `null`): lo exige `HistorialTest`. No guarda claves, celulares,
  direcciones ni IP. Se borra a los 12 meses (`historial:limpiar`) y al eliminar la cuenta; lo dice la política
  de privacidad. Lo del administrador en su panel sigue en «Registro de acciones» (`admin_acciones`).
- **Probadores** (2026-12-29, `/admin/probadores`, **temporal** mientras dura la prueba cerrada de Play): tabla de cuentas reales
  por días con ✓ o ✕. Se marca sola con el historial (solo lo hecho en la app) y con el último uso de la sesión, que
  `probadores:anotar` guarda cada 10 minutos (el historial no ve a quien solo mira); un clic lo cambia a mano. Cómo quitarla: `App\Support\Probadores`.
- **Tiendas eliminadas** (2026-12-29, `/admin/negocios/eliminados`): la que el administrador elimina desde su ficha queda
  archivada con todos sus datos (`archivado_at` + `eliminado_at`, `EliminarNegocio::retirar`); desde ahí la restaura
  o la borra para siempre escribiendo el nombre. No se elimina con pedidos en curso. En «Por revisar» hay «Pedir
  corrección» y «Rechazar» (`AprobacionNegocios::rechazarDelTodo`): esta avisa al dueño, no admite otra revisión y va al
  mismo apartado. El dueño que borra su negocio en la app sí lo borra del todo.
- **Viajes programados** (`Salidas`, `config/viajes.php`; pestaña «Programados» de Transporte): el conductor publica ruta, fecha, cupos y precio por
  cupo; la gente aparta al instante. Carro y taxi solo a otro municipio; en camión los cupos son espacios de
  carga y hay que decir qué se lleva. Moto y motocarro no publican. Las llenas se siguen viendo («Lleno»).
  Se califican al terminar, se repiten por días de la semana (`SalidaSerie`), se publica el regreso con un toque y, si no
  hay ninguno, la gente pide que le avisen (`SalidaAviso`) y el conductor ve cuántos esperan.
  Desde «Ya salimos», quienes van comparten el enlace en vivo (`/viaje/{token}`, la misma página de los viajes
  normales) y el GPS del conductor se comparte hasta que termina, máximo 6 horas.
- **Pedir viaje:** también para más tarde (`Viaje::AGENDADO`, `ViajesAgendados`: un conductor lo toma desde ya) y con una
  parada en el camino. El enlace en vivo es distinto para cada quien (`CompartidoEnVivo`): la página dice quién lo
  comparte y, si es el conductor, a quién lleva (solo el primer nombre; en un programado, cuántos). Para probarlo:
  `ViajeEnVivoDemoSeeder`. El conductor ve sus ganancias por semana y mes (`GananciasConductor`). Datos para probarlo:
  `php artisan db:seed --class=ConductorDemoSeeder` (conductor `3990000002`, pasajera `3990000004`, clave `1920`).
- **Pantalla de inicio por rol** (`rutaInicio`): el conductor aprobado arranca en sus viajes (`Conductor`), antes que
  domiciliario (`Entregas`) y negocio (`Home`); el que está en revisión sigue en la que le toque. Conductor y
  domiciliario son roles distintos. Su pantalla abre en «Solicitudes» (mapa y lista) y tiene aparte «Programados»
  (moto y motocarro no). Gente de ejemplo pidiendo viaje: `php artisan db:seed --class=SolicitudesViajeDemoSeeder` (dura 2 h).
- **Tutoriales:** `<Objetivo id>` / `useObjetivo` + `guias.ts`. La barra superior tiene una
  copia invisible de `headerRight`: objetivos ahí con `<Objetivo enBarra>`. Medir con
  `measureInWindow`. Modales con `<PantallaTutorial>`.
- **Vitrina Gestión:** módulos de gestión por tipo de negocio (primer cliente: la latonería
  Grumar). El 100 % del negocio se maneja en la web (`/negocio`, Laravel + Blade) y la app
  hace lo del día a día (ADR-005). La transcripción de la reunión está solo en
  `artifacts/grumar/`: no copiarla a la bóveda ni a nada que vaya a git.
- **Identificador:** en Android `applicationId` es `com.vitrinaapp` (definitivo en Play); el
  `namespace` y el paquete de Kotlin siguen en `com.comercioapp`, así que la actividad se abre con
  `com.vitrinaapp/com.comercioapp.MainActivity`. iOS sigue en `com.comercioapp`.
- **Ser domiciliario** (2026-12-27): el cliente envía en la app (`SerDomiciliario`) la placa escrita y en
  foto, el vehículo por el frente, un lado y detrás, su cara y la cédula por los dos lados
  (`registros_domiciliario`, fotos en el disco privado). El rol `domiciliario` solo se da al aprobarlo a
  mano en la web (`/admin/domiciliarios`, `AprobacionDomiciliarios`). Los de antes siguen sin registro; el
  administrador también puede dar el rol desde Usuarios. Al dejar de serlo se borran sus fotos.
- **Sesión cifrada en el teléfono** (2026-12-30): la sesión, las cuentas y el token de confianza se guardan con
  `almacenSeguro.ts` (nunca `AsyncStorage` directo), cifrados con una llave del Android Keystore (`CofrePackage.kt`). Lo de
  versiones anteriores se cifra solo al abrir la app. En iOS aún no hay módulo y se guarda sin cifrar.
- **Ubicación al trabajar:** domiciliarios y conductores la aceptan en Vitrina antes del permiso de
  Android (`AceptarUbicacion.tsx`, guardado por cuenta en el teléfono); sin aceptar no se lee el GPS.
- **Ubicación del teléfono apagada:** `useUbicacionApagada` (`UbicacionApagada.tsx`) muestra el diálogo
  con «Encender ubicación» y reintenta al volver de los ajustes. Su `dialogo` va dentro de la pantalla o
  del `<Modal>` que lo usa: un toast queda detrás de los `<Modal>` y no se ve.
- **Publicación:** cuenta personal de Play Console a nombre del usuario (persona natural, con
  RUT): prueba cerrada de 12 personas por 14 días. Lo que falta está en
  `PENDIENTES-PUBLICACION.md` (pospuesto; ahora se siguen funcionalidades) y en
  `Vitrina/09 - Estrategia/Publicar en Play Store.md`.
- **Comerciales en video:** en `Publicidad/` (fuera de git), cada uno con su
  `proyecto-edicion/`. Mismo cierre del logo con su sonido en todos, sin recortar tomas.
  Enlace público de preinscripción: `/pre-registro`.

---

## 5. Trampas técnicas (React Native / Android)

- **Animación nativa condicional:** con `useNativeDriver`, quitar un `transform` u
  `opacity` animado de una vista viva (`cond && {transform…}`) cierra la app en Android
  (RN 0.86). Dejarlos siempre puestos o cambiar la `key`.
- **Animación nativa al montar una vista:** `Animated…start()` corre en Android antes de que la
  vista nueva llegue a la pantalla (sale un hueco y la vista aparece de golpe). Esperar unos
  cuadros (`requestAnimationFrame`), como en `PaseSecciones.tsx`: el deslizamiento entre los
  catálogos de Explorar hacia el lado del botón. Guarda montadas las 3 últimas secciones, sin foco
  (no refrescan); dentro de una sección, usar `useFocusEffect`/`usePolling`, no el `navigation` de
  la pantalla, para saber si se ve.
- **Fondos y bordes condicionales:** agregar `backgroundColor` o `borderWidth` a una vista
  ya montada con `borderRadius` la deja con esquinas rectas. Fondo en vista aparte siempre
  montada y cambiar su `opacity`; `borderWidth` siempre puesto. Radio = mitad del alto, no
  `radius.pill`. Probar con captura **después** de cambiar de estado.
- **Rejillas de columnas:** nunca `flexWrap` con un ancho calculado a partir de `onLayout`: Android lo entrega
  redondeado al píxel y, con densidad fraccionaria (1,75), la última casilla salta de fila (pasó en el panel del «+»
  de Explorar). Filas fijas con casillas `flex: 1` y huecos, como en `BarraCatalogo`. Probar con
  `adb shell wm size 720x1600` y `wm density 280`; volver con `wm size reset` y `wm density reset`.
- **Fotos de red:** toda `<Image>` con foto remota lleva `resizeMethod="resize"`; sin eso
  las texturas pasan la caché de HWUI y la app cae a ~15 fps.
- **Capa bajo la barra superior:** un hijo `absoluteFill` arranca detrás de `HeaderVitrina`:
  sumar `useContext(HeaderHeightContext) ?? 0` (no `useHeaderHeight()`, que falla en Jest).
- **Teclado y borde a borde** (targetSdk 36): todo pasa por `EspacioTeclado.tsx`. Pantallas
  que ponen su propio inset van en la lista `bordeABorde` de `App.tsx`. Los `<Modal>` usan
  `EspacioTecladoModal`. Formulario de un campo: `ScrollTeclado` / `useBloqueConTeclado`.
  `KeyboardAvoidingView` sin `behavior` no hace nada en Android.
- **Casillas de texto centrado:** en Android un `TextInput` con `textAlign: 'center'` se queda con el dedo y la
  pantalla no baja si el gesto empieza sobre él. Como en `CampoHora` (`EditorHorario.tsx`): `pointerEvents="none"`
  hasta enfocarlo, con `collapsable={false}` en esa vista (sin eso pierde el foco al tocarlo).
- **Botón atrás en fichas sobre la pantalla:** usar `useAtras` (`useAtras.ts`), no `BackHandler` directo: si no, la
  ficha atrapa el atrás de la pantalla que se abrió encima.
- **Login de vidrio:** `BlurView` nativo con una hija `collapsable={false}`; precarga de
  fotos; las pantallas de acceso usan `animation: 'none'` (el fundido de rn-screens deja un
  velo).
- **Vidrio líquido nativo** (`VidrioNativo`, Android 13+, barra de Explorar): graba la vista con
  `nativeID` de atrás en un RenderNode y le aplica un sombreador AGSL. `transformMatrixToGlobal`
  compone sobre la matriz (reiniciarla); un RenderNode vacío no se dibuja. El `BlurView` no va
  fuera del login y los modales (dejó Explorar de un color liso). Sobre un fondo liso, poner
  `LucesVidrio` de hermana de atrás y usar su `id` como `fuente`: la fuente nunca puede ser un
  ancestro del vidrio.
- **Pantallas restauradas:** `MainActivity.kt` usa `RNScreensFragmentFactory` (si no, la app
  se cae al abrir desde una notificación con el proceso muerto).
- **Probar push con la app cerrada:** HOME + `adb shell am kill com.vitrinaapp` (no
  `force-stop`). `queue:work` guarda el código viejo: `$user->notifyNow(...)` por tinker.

---

## 6. Emuladores y pruebas

- **Tres AVD por rol:** `Cliente` (carpeta `Pixel_6.avd`), `Comerciante`, `Domiciliario`.
  Con más de uno, `adb -e` falla: siempre `adb -s emulator-XXXX`, y `adb devices` en el mismo
  comando antes de instalar o borrar algo. El rol sale con `adb -s … emu avd name`.
- **Desarrollo:** API en `localhost:8000` vía `adb reverse` de 8081, 8000 y 8080 (se pierde
  al reiniciar; `scripts/vigilar-emuladores.ps1` lo repone; `iniciar-emulador.bat` arranca
  todo). Sin cambios nativos basta `adb -s … install -r …/app-debug.apk`.
- **Metro por `localhost:8081`, no `10.0.2.2`:** sin la preferencia `debug_http_host` la
  app de desarrollo se queda en «Loading from 10.0.2.2…» o en «Unable to load script». El
  lanzador la fija con `scripts/metro-localhost.sh` y el vigilante relanza la app que no
  cargó. El lanzador no abre servicios que ya corren (dos Reverb en el 8080 pierden
  cambios en vivo).
- **Zona horaria** America/Bogota (el modo día/noche depende de ella) y GPS en Maicao:
  `adb -s … emu geo fix -72.2395 11.3779` (longitud primero).
- **APK staging** (Docker 8443 o VPS) no carga Metro y usa otra BD. Tras probar en Docker,
  reinstalar el APK debug y el `adb reverse` en los tres emuladores. Trampas de Docker:
  `PREPRODUCCION.md` (cert de Caddy vencido → reiniciar el contenedor https; en Windows
  forzar IPv4).
- **Imagen de los AVD:** los tres usan `google_apis` (android-35, páginas de 4 KB). La
  imagen `google_apis_ps16k` tiene un ART que cierra apps solo; usarla únicamente para
  revisar la alineación a 16 KB. Ante un cierre, mirar `adb logcat -d -b crash` antes de
  culpar un cambio.
- **Conducir la app por adb:** preferir capturas (`uiautomator dump` se cuelga en pantallas
  con animación continua). En Git Bash, `MSYS_NO_PATHCONV=1` antes de rutas como `/sdcard`.
  Gboard: `settings put secure stylus_handwriting_enabled 0`. En el APK debug, `input text` con
  «rr» recarga la app (es el atajo de React Native): usar textos sin doble r.
- **Backend:** suite completa con `php -d memory_limit=-1 vendor/bin/pest` («Premature end
  of PHP process» = memoria). No aplicar Pint a archivos ajenos.
- **Frontend:** `npx tsc --noEmit`, `npx jest`, `npx eslint`.
- **Transcribir audio:** faster-whisper en venv de Python 3.12, decodificando con PyAV a mano,
  CPU int8 (`large-v3-turbo`).

---

## 7. Servidor de pruebas (VPS) y producción

- El VPS de pruebas es del **semillero de la universidad** (dominio
  `vitrina.desarrollougmaicao.com`), sin git: se despliega con `git archive` + rsync y
  respaldo previo (`clpctl db:export` + tar), luego `migrate --force`, `optimize`,
  `queue:restart`, `schedule:interrupt`, `reverb:restart`. El acceso y la bitácora están en
  `artifacts/hostinger/DESPLIEGUE-REALIZADO.md` (fuera de git, solo en el PC con Windows).
- **Último despliegue: 2027-01-01**, `develop` completo (`783849a`, acceso por WhatsApp) con el guion
  `/root/vitrina-deploy/desplegar-vps.sh <etiqueta> [aplicar]` (sin `aplicar`: respaldo y
  prueba en seco). APK del VPS desde `ef86420` (30 dic, versión 6, la misma del paquete para Play). Los negocios de prueba 3 a 7 tienen fotos
  reales (`vitrina:fotos-de-prueba --negocio=…`); los 8 y 9 son de probadores: no tocarlos.
- En el VPS: WhatsApp **encendido** desde el 2027-01-01 (`cloud`, número propio); revisores y cuentas de
  prueba siguen viendo el código en pantalla. Grumar es el
  negocio 11 y el panel de Gestión está encendido en Arepas El Fogón (negocio 3). El
  administrador de la web no es `admin@demo.co` (ese solo existe en local y Docker).
- **Avisos push (FCM) encendidos en el VPS desde el 2026-12-29**: hasta ese día `FIREBASE_CREDENTIALS` estaba
  vacío y no salía ninguno. La credencial está en `storage/app/firebase/` del servidor (los despliegues excluyen
  `/storage/` y `/.env`). Sin ella `Push::enviar` no hace nada y no deja error: si «no llegan avisos con la app
  cerrada», mirar primero `Push::configurado()`. Con la app abierta la alarma suena igual, por la conexión en vivo.
- APK de pruebas: `gradlew assembleStaging -PreactNativeArchitectures=arm64-v8a,x86_64
  -PstagingApiUrl=https://vitrina.desarrollougmaicao.com` → `artifacts/vitrina-vps.apk`
  (renombrar antes el anterior con su fecha). **No va en git** desde el 2026-12-18: pesa más de
  100 MB y GitHub rechaza toda la subida si un commit lo lleva. Se comparte aparte.
- **Login web cerrado** desde 2026-12-09 (`VITRINA_LOGIN_WEB=false`); la API de la app sigue
  abierta. Reabrir: `VITRINA_LOGIN_WEB=true` + `artisan optimize`.
- La tabla `pre_registros` del VPS puede tener datos reales de probadores.
- Un proveedor de internet colombiano bloquea la IP del VPS: si alguien no puede entrar,
  preguntar qué red usa y probar `/up` desde ella. Cloudflare queda para el dominio propio.
- **Producción (decidido 2026-11-22):** VPS propio solo para Vitrina (Hostinger KVM 2) +
  dominio propio + Cloudflare (SSL Full strict, Bot Fight Mode apagado, `set_real_ip_from` +
  `CF-Connecting-IP`), respaldos diarios fuera del servidor (Backblaze B2), seguridad básica
  y monitoreo de `/up`. Para crecer: subir de plan → fotos a S3 → BD aparte → cola/Reverb
  aparte → balanceador. Mudarse = restaurar respaldo + cambiar DNS, conservando `APP_KEY`.

---

## 8. iOS

Preparado el 2026-12-11 y ese mismo día compiló y abrió en el simulador (Xcode 27.2, rama
`ios-simulador` fusionada en `develop`: SceneDelegate porque iOS 27 exige UIScene, y pods
subidos al iOS mínimo de React Native en el `post_install` del Podfile). Todo en `MAC.md`: requisitos, pasos en la Mac,
`VITRINA_API_URL` (equivalente de `-PstagingApiUrl`), TestFlight y lo que falta solo en
iOS (avisos de pedido «solo datos» que iOS no muestra con la app cerrada, alarma en bucle,
GPS en fondo, Google).

---

## 9. Pendientes que el usuario pidió recordar

- Reglas de pagos: falta decidir el efectivo no cobrado (cliente ausente).
- Revisar ideas nuevas que mejoren la app.
- Dependencias: probar el APK tras subir CLI/Metro; alertas de Sentry, eslint-config y
  deepmerge; al subir `@react-native-firebase` a la 27, revisar el override de
  `@grpc/grpc-js`.
- Códigos de pedidos por WhatsApp: decidir si pasan a 6 números (§4). Luego publicar (`PENDIENTES-PUBLICACION.md`).
- Grumar: llevarle «cómo va a funcionar» con parte visual y la propuesta de precio.
