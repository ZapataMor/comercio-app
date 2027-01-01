<?php

use App\Http\Controllers\Api\AccesoWebController;
use App\Http\Controllers\Api\ActividadController;
use App\Http\Controllers\Api\AdminCategoriaController;
use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\AdminPedidoController;
use App\Http\Controllers\Api\AdminReputacionController;
use App\Http\Controllers\Api\AdminResenaController;
use App\Http\Controllers\Api\AjusteController;
use App\Http\Controllers\Api\BarrioController;
use App\Http\Controllers\Api\BuscarEnMapaController;
use App\Http\Controllers\Api\BloqueoDomiciliarioController;
use App\Http\Controllers\Api\CarritoController;
use App\Http\Controllers\Api\CatalogoController;
use App\Http\Controllers\Api\CitaController;
use App\Http\Controllers\Api\CotizacionClienteController;
use App\Http\Controllers\Api\ClaveController;
use App\Http\Controllers\Api\ClienteDireccionController;
use App\Http\Controllers\Api\ComercioPedidoController;
use App\Http\Controllers\Api\AdminConductorController;
use App\Http\Controllers\Api\ConductorController;
use App\Http\Controllers\Api\RegistroDomiciliarioController;
use App\Http\Controllers\Api\CuentaController;
use App\Http\Controllers\Api\CuentaPagoController;
use App\Http\Controllers\Api\DeviceTokenController;
use App\Http\Controllers\Api\DomiciliarioController as ApiDomiciliarioController;
use App\Http\Controllers\Api\EmpleoController;
use App\Http\Controllers\Api\EnVivoController;
use App\Http\Controllers\Api\EscaparateController;
use App\Http\Controllers\Api\GoogleController;
use App\Http\Controllers\Api\InvitacionController;
use App\Http\Controllers\Api\LlegadaController;
use App\Http\Controllers\Api\PedidoController as ApiPedidoController;
use App\Http\Controllers\Api\PedidoIncidenciaController;
use App\Http\Controllers\Api\PedidoReporteController;
use App\Http\Controllers\Api\ProduccionController;
use App\Http\Controllers\Api\PropiedadController;
use App\Http\Controllers\Api\RecetaPreferidaController;
use App\Http\Controllers\Api\RecuperarClaveController;
use App\Http\Controllers\Api\ResenaController;
use App\Http\Controllers\Api\RutaController;
use App\Http\Controllers\Api\ServicioGeneralController;
use App\Http\Controllers\Api\SolicitudController;
use App\Http\Controllers\Api\SolicitudNegocioController;
use App\Http\Controllers\Api\TareaController;
use App\Http\Controllers\Api\TelefonoController;
use App\Http\Controllers\Api\TrabajadorController;
use App\Http\Controllers\Api\SalidaController;
use App\Http\Controllers\Api\ViajeController;
use App\Http\Controllers\Api\VisitaNegocioController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\CategoriaController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\ListaSaboresController;
use App\Http\Controllers\NegocioController;
use App\Http\Controllers\ProductoController;
use App\Http\Controllers\ServicioController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Los identificadores de las rutas son siempre números: /pedidos/abc responde
// 404 en vez de reventar en el controlador.
Route::pattern('id', '[0-9]{1,18}');
Route::pattern('userId', '[0-9]{1,18}');

// Rutas públicas de autenticación.
// Límites de intentos con nombre: ver AppServiceProvider::limitesDeIntentos().
Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:acceso');
// Entrar con celular y clave de 4 números (ver AuthController::login). En un
// teléfono nuevo, el segundo paso es el código de WhatsApp.
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:acceso');
Route::post('/login/codigo', [AuthController::class, 'confirmarCodigo'])->middleware('throttle:verificar-telefono');
// Entrar o registrarse con Google (ver GoogleController).
Route::post('/google', [GoogleController::class, 'entrar'])->middleware('throttle:google');

// "¿Olvidaste tu clave?": un código de 6 números por WhatsApp (o Google) y
// con él se crea una clave nueva de 4 números.
Route::post('/password/codigo', [RecuperarClaveController::class, 'enviarCodigo'])->middleware('throttle:codigo-clave');
Route::post('/password/restablecer', [RecuperarClaveController::class, 'restablecer'])->middleware('throttle:restablecer-clave');
Route::post('/password/google', [GoogleController::class, 'restablecerClave'])->middleware('throttle:google');

// Registro con el celular: un código por WhatsApp confirma el número y
// devuelve el token `verificacion` que /register exige.
Route::post('/telefono/codigo', [TelefonoController::class, 'codigoRegistro'])->middleware('throttle:codigo-telefono');
Route::post('/telefono/verificar', [TelefonoController::class, 'verificarRegistro'])->middleware('throttle:verificar-telefono');

// Barrios aprobados de Maicao. Pública: el registro la necesita sin token.
Route::get('/barrios', [BarrioController::class, 'index'])->middleware('throttle:publico');
// Más o menos dónde queda un barrio (para abrir ahí el mapa de la dirección).
Route::get('/barrios/centro', [BarrioController::class, 'centro'])->middleware('throttle:publico');

// Fotos de los conductores de Transporte: enlace firmado que vence (ver
// Conductor::urlFoto). Va sin token para que sirva en la app y en el panel web.
Route::get('/conductores/{conductor}/foto/{tipo}', [ConductorController::class, 'foto'])
    ->whereNumber('conductor')->whereIn('tipo', \App\Models\Conductor::FOTOS)
    ->middleware(['signed:relative', 'throttle:catalogo'])->name('conductores.foto');

// Placa, vehículo, cara y cédula de quien pide ser domiciliario: igual, con enlace firmado.
Route::get('/domiciliarios/{registro}/foto/{tipo}', [RegistroDomiciliarioController::class, 'foto'])
    ->whereNumber('registro')->whereIn('tipo', array_keys(\App\Models\RegistroDomiciliario::FOTOS))
    ->middleware(['signed:relative', 'throttle:catalogo'])->name('domiciliarios.foto');

// Hoja de vida de quien se postuló a una vacante: enlace firmado que vence (ver
// EmpleoPostulacion::hojaVida). Va sin token para abrirla en el navegador del teléfono.
Route::get('/empleos/postulaciones/{postulacion}/hoja-vida', [EmpleoController::class, 'hojaVida'])
    ->whereNumber('postulacion')->middleware(['signed:relative', 'throttle:catalogo'])->name('empleos.hoja_vida');

// --- Catálogo a la vista sin cuenta ---
// Quien abre la app sin entrar puede explorar negocios, productos, reseñas y
// propiedades; la cuenta se pide al pedir, agendar o publicar. Si llega un
// token válido, los controladores lo leen con $request->user('sanctum').
// «limitada»: sin cuenta van sin precios, si está abierto, horario, ubicación
// ni contacto (ver InformacionLimitada). Los mapas piden la cuenta.
Route::middleware('throttle:catalogo')->group(function () {
    // Tarifa de domicilio vigente: se ve desde la tienda y en el checkout.
    Route::get('/ajustes', [AjusteController::class, 'publicos']);
    // El buscador de los mapas: direcciones («Calle 15 # 10-20»), sitios, barrios y negocios.
    Route::get('/mapa/buscar', BuscarEnMapaController::class);
    // Transporte: destinos que se eligen con un toque o buscando por nombre.
    Route::get('/viajes/destinos', [ViajeController::class, 'destinos'])->middleware('modulo:transporte');
});
Route::middleware(['throttle:catalogo', 'auth:sanctum'])->group(function () {
    // Negocios con su pin, para el mapa (sin paginar).
    Route::get('/negocios/mapa', [CatalogoController::class, 'mapa']);
    Route::get('/propiedades/mapa', [PropiedadController::class, 'mapa'])->middleware('modulo:propiedades');
    // Lo que hay a menos de 5 cuadras: supermercados, tiendas, gasolineras…
    Route::get('/propiedades/{id}/cercanos', [PropiedadController::class, 'cercanos'])->whereNumber('id')->middleware('modulo:propiedades');
});
Route::middleware(['throttle:catalogo', 'limitada'])->group(function () {
    Route::get('/tipos-negocio', [CatalogoController::class, 'tiposNegocio']);
    // Tipos globales de producto (Comida, Medicamento...) con la config del
    // formulario de creación (atributos y sugerencias).
    Route::get('/tipos-producto', [CatalogoController::class, 'tiposProducto']);
    // Categorías globales (Comida, Bebidas...): filtros de la búsqueda y
    // opciones del formulario de producto. Las crea el administrador.
    Route::get('/categorias-catalogo', [CatalogoController::class, 'categoriasCatalogo']);
    Route::get('/negocios', [CatalogoController::class, 'index']);
    // Transporte: viajes programados con cupos (quién sale, cuándo y cuántos quedan).
    Route::get('/salidas', [SalidaController::class, 'index'])->middleware('modulo:transporte');
    Route::get('/salidas/{id}', [SalidaController::class, 'show'])->whereNumber('id');
    // Búsqueda de productos (por relevancia) con el negocio que los vende.
    Route::get('/productos', [CatalogoController::class, 'buscarProductos'])->middleware('modulo:productos');
    // Vista previa de un producto de la búsqueda, con otros de su misma tienda.
    Route::get('/productos/{id}', [CatalogoController::class, 'producto'])->whereNumber('id')->middleware('modulo:productos');
    // Catálogo público de UN negocio.
    Route::get('/negocios/{id}', [CatalogoController::class, 'show'])->whereNumber('id');
    // Solo si está abierto: lo que la app refresca cada pocos segundos.
    Route::get('/negocios/{id}/estado', [CatalogoController::class, 'estado'])->whereNumber('id');
    // Reseñas de la tienda o, con ?producto_id=, de uno de sus productos.
    Route::get('/negocios/{id}/resenas', [ResenaController::class, 'index'])->whereNumber('id');
    // Propiedades publicadas: casas en venta o alquiler y patios para eventos.
    Route::get('/propiedades', [PropiedadController::class, 'index'])->middleware('modulo:propiedades');
    Route::get('/propiedades/opciones', [PropiedadController::class, 'opciones']);
    // whereNumber: «/propiedades/mias» (con sesión) no se toma como un id.
    Route::get('/propiedades/{id}', [PropiedadController::class, 'show'])->whereNumber('id')->middleware('modulo:propiedades');
    // Actividades para reunirse: trote, bicicleta, baile, carreras…
    Route::get('/actividades', [ActividadController::class, 'index'])->middleware('modulo:actividades');
    Route::get('/actividades/{id}', [ActividadController::class, 'show'])->whereNumber('id')->middleware('modulo:actividades');
    // Empleos: vacantes de trabajo en la ciudad.
    Route::get('/empleos', [EmpleoController::class, 'index'])->middleware('modulo:empleos');
    Route::get('/empleos/{id}', [EmpleoController::class, 'show'])->whereNumber('id')->middleware('modulo:empleos');
    // Servicios generales (plomería, latonería…): «Servicios más pedidos» y «Más servicios».
    Route::get('/servicios-generales', [ServicioGeneralController::class, 'index'])->middleware('modulo:servicios');
    // Los servicios de los negocios en una de esas secciones.
    Route::get('/servicios-generales/{id}/servicios', [ServicioGeneralController::class, 'servicios'])->whereNumber('id')->middleware('modulo:servicios');
    // Vitrina pública: anuncios para quien abre la app sin cuenta.
    Route::get('/escaparate', [EscaparateController::class, 'index']);
});

// Rutas que requieren un token Sanctum válido.
Route::middleware(['auth:sanctum', 'throttle:api-usuario'])->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);

    Route::get('/user', function (Request $request) {
        return $request->user();
    });

    // Perfil personal del usuario logueado (cualquier rol).
    Route::put('/perfil', [AuthController::class, 'actualizarPerfil']);
    // Crear o cambiar la clave de 4 números, y revisarla antes de una acción en dos pasos.
    Route::post('/perfil/clave', [ClaveController::class, 'guardar']);
    Route::post('/perfil/clave/comprobar', [ClaveController::class, 'comprobar']);
    // Un cliente se vuelve domiciliario (sigue siendo cliente), o deja de serlo.
    // Verificar el celular desde Mi información (código por WhatsApp).
    Route::post('/perfil/telefono/codigo', [TelefonoController::class, 'codigoPerfil'])->middleware('throttle:codigo-telefono');
    Route::post('/perfil/telefono/verificar', [TelefonoController::class, 'verificarPerfil'])->middleware('throttle:verificar-telefono');
    // Conectar o desconectar Google para entrar con él.
    Route::post('/perfil/google', [GoogleController::class, 'conectar'])->middleware('throttle:google');
    Route::delete('/perfil/google', [GoogleController::class, 'desconectar']);
    // Pedir ser domiciliario: placa, fotos del vehículo, cara y cédula. Lo aprueba el administrador en la web.
    Route::get('/perfil/domiciliario', [RegistroDomiciliarioController::class, 'show']);
    Route::post('/perfil/domiciliario', [RegistroDomiciliarioController::class, 'guardar']);
    Route::delete('/perfil/domiciliario', [AuthController::class, 'dejarDeSerDomiciliario']);
    // Eliminar mi cuenta (anonimiza; exige la clave).
    Route::delete('/cuenta', [CuentaController::class, 'destroy']);

    // Panel adaptativo: responde distinto según el rol del usuario logueado.
    // El frontend llama siempre aquí y pinta lo que reciba.
    Route::get('/dashboard', [DashboardController::class, 'index']);

    // --- Vitrina Gestión: entrar al panel web del negocio desde la app (ADR-005) ---
    Route::get('/acceso-web', [AccesoWebController::class, 'disponible']);
    Route::post('/acceso-web/consultar', [AccesoWebController::class, 'consultar'])->middleware('throttle:20,1');
    Route::post('/acceso-web/aprobar', [AccesoWebController::class, 'aprobar'])->middleware('throttle:20,1');
    Route::get('/acceso-web/sesiones', [AccesoWebController::class, 'sesiones']);
    Route::delete('/acceso-web/sesiones', [AccesoWebController::class, 'cerrarTodas']);
    Route::delete('/acceso-web/sesiones/{acceso}', [AccesoWebController::class, 'cerrar'])->whereNumber('acceso');

    // --- Cambios en vivo (WebSockets): canales que esta sesión debe escuchar ---
    Route::get('/en-vivo/canales', [EnVivoController::class, 'canales']);

    // --- Notificaciones push: registrar/dar de baja el token del dispositivo ---
    Route::post('/device-tokens', [DeviceTokenController::class, 'store']);
    Route::delete('/device-tokens', [DeviceTokenController::class, 'destroy']);

    // --- Catálogo (las lecturas van arriba, sin cuenta) ---
    // «Cómo llegar» dentro de la app: ruta por calles con sus indicaciones.
    Route::post('/ruta', RutaController::class)->middleware('throttle:rutas');

    // --- Propiedades: casas en venta o alquiler y patios para eventos ---
    // Cualquier persona publica las suyas; el cliente las ve en «Propiedades».
    Route::get('/propiedades/mias', [PropiedadController::class, 'mias']);
    Route::post('/propiedades', [PropiedadController::class, 'store'])->middleware('modulo:propiedades');
    Route::put('/propiedades/{id}', [PropiedadController::class, 'update']);
    Route::put('/propiedades/{id}/disponibilidad', [PropiedadController::class, 'disponibilidad']);
    // Las fotos se suben de a una (varias juntas pasan del límite de la petición).
    Route::post('/propiedades/{id}/fotos', [PropiedadController::class, 'agregarFoto']);
    Route::delete('/propiedades/{id}', [PropiedadController::class, 'destroy']);

    // --- Actividades: planes para reunirse que publica cualquier persona ---
    Route::get('/actividades/mias', [ActividadController::class, 'mias']);
    Route::post('/actividades', [ActividadController::class, 'store'])->middleware('modulo:actividades');
    Route::put('/actividades/{id}', [ActividadController::class, 'update']);
    Route::put('/actividades/{id}/estado', [ActividadController::class, 'estado']);
    Route::delete('/actividades/{id}', [ActividadController::class, 'destroy']);
    // «Me uno» y «Ya no voy».
    Route::post('/actividades/{id}/participantes', [ActividadController::class, 'unirme'])->middleware('modulo:actividades');
    Route::delete('/actividades/{id}/participantes', [ActividadController::class, 'salir']);

    // --- Empleos: vacantes que publica cualquier persona o negocio ---
    Route::get('/empleos/mias', [EmpleoController::class, 'mias']);
    Route::get('/empleos/postulaciones', [EmpleoController::class, 'postulaciones']);
    Route::post('/empleos', [EmpleoController::class, 'store'])->middleware('modulo:empleos');
    Route::put('/empleos/{id}', [EmpleoController::class, 'update']);
    Route::put('/empleos/{id}/estado', [EmpleoController::class, 'estado']);
    Route::delete('/empleos/{id}', [EmpleoController::class, 'destroy']);
    // «Me postulo» y «Retirar postulación».
    Route::post('/empleos/{id}/postulacion', [EmpleoController::class, 'postular'])->middleware('modulo:empleos');
    Route::delete('/empleos/{id}/postulacion', [EmpleoController::class, 'retirar']);

    // --- Transporte: viajes al estilo «propón tu precio» (moto, motocarro, taxi, carro o camión) ---
    // Pasajero: cotizar, pedir, ver ofertas y elegir. Cualquiera de los dos: cancelar y calificar.
    Route::post('/viajes/cotizar', [ViajeController::class, 'cotizar'])->middleware('throttle:60,1')->middleware('modulo:transporte');
    Route::post('/viajes', [ViajeController::class, 'store'])->middleware('modulo:transporte');
    Route::get('/viajes/actual', [ViajeController::class, 'actual']);
    Route::get('/viajes/agendados', [ViajeController::class, 'agendados']);
    Route::get('/viajes/historial', [ViajeController::class, 'historial']);
    Route::get('/viajes/{id}', [ViajeController::class, 'show'])->whereNumber('id');
    Route::put('/viajes/{id}/precio', [ViajeController::class, 'precio'])->whereNumber('id');
    Route::post('/viajes/{id}/ofertas/{oferta}/aceptar', [ViajeController::class, 'aceptarOferta'])->whereNumber(['id', 'oferta']);
    Route::post('/viajes/{id}/ofertas/{oferta}/rechazar', [ViajeController::class, 'rechazarOferta'])->whereNumber(['id', 'oferta']);
    Route::put('/viajes/{id}/cancelar', [ViajeController::class, 'cancelar'])->whereNumber('id');
    Route::put('/viajes/{id}/calificar', [ViajeController::class, 'calificar'])->whereNumber('id');
    Route::post('/viajes/{id}/emergencia', [ViajeController::class, 'emergencia'])->whereNumber('id');
    // Conductor: su vehículo, en línea, solicitudes cercanas, ofertas y los pasos del viaje.
    Route::get('/conductor', [ConductorController::class, 'show']);
    Route::put('/conductor', [ConductorController::class, 'guardar']);
    Route::delete('/conductor', [ConductorController::class, 'destroy']);
    Route::put('/conductor/en-linea', [ConductorController::class, 'enLinea']);
    Route::get('/conductor/solicitudes', [ConductorController::class, 'solicitudes']);
    Route::put('/conductor/solicitudes/{id}/oferta', [ConductorController::class, 'ofertar'])->whereNumber('id');
    Route::delete('/conductor/solicitudes/{id}/oferta', [ConductorController::class, 'retirarOferta'])->whereNumber('id');
    Route::get('/conductor/ganancias', [ConductorController::class, 'ganancias']);
    // Viajes para más tarde: verlos, tomar uno y «Voy en camino».
    Route::get('/conductor/agendados', [ConductorController::class, 'agendados']);
    Route::put('/conductor/agendados/{id}/tomar', [ConductorController::class, 'tomarAgendado'])->whereNumber('id');
    Route::put('/conductor/agendados/{id}/salir', [ConductorController::class, 'salirAgendado'])->whereNumber('id');
    Route::put('/conductor/viajes/{id}/llegue', [ConductorController::class, 'llegue'])->whereNumber('id');
    Route::put('/conductor/viajes/{id}/iniciar', [ConductorController::class, 'iniciar'])->whereNumber('id');
    Route::put('/conductor/viajes/{id}/terminar', [ConductorController::class, 'terminar'])->whereNumber('id');
    // Viajes programados con cupos: el conductor los publica y la gente aparta.
    Route::get('/salidas/mias', [SalidaController::class, 'mias']);
    Route::post('/salidas', [SalidaController::class, 'store'])->middleware('modulo:transporte');
    Route::delete('/salidas/series/{id}', [SalidaController::class, 'pararSerie'])->whereNumber('id');
    Route::post('/salidas/avisos', [SalidaController::class, 'avisarme'])->middleware('modulo:transporte');
    Route::delete('/salidas/avisos/{id}', [SalidaController::class, 'quitarAviso'])->whereNumber('id');
    Route::put('/salidas/{id}/reserva', [SalidaController::class, 'reservar'])->whereNumber('id')->middleware('modulo:transporte');
    Route::delete('/salidas/{id}/reserva', [SalidaController::class, 'soltar'])->whereNumber('id');
    Route::put('/salidas/{id}/cancelar', [SalidaController::class, 'cancelar'])->whereNumber('id');
    Route::put('/salidas/{id}/salir', [SalidaController::class, 'salir'])->whereNumber('id');
    Route::put('/salidas/{id}/terminar', [SalidaController::class, 'terminar'])->whereNumber('id');
    Route::put('/salidas/{id}/calificar', [SalidaController::class, 'calificar'])->whereNumber('id');
    // Posición del GPS de quien conduce o reparte (la misma para las dos cosas).
    Route::put('/ubicacion', [ConductorController::class, 'ubicacion'])->middleware('throttle:ubicacion');

    // --- Mis negocios (modelo unificado) ---
    // Cualquier usuario puede crear negocios y trabajar en otros. No hay
    // middleware de rol: cada controlador autoriza contra la membresía
    // (negocio_user) del {negocio} de la ruta.
    // Va ANTES de /negocios/{id} para que "mios" no se tome como un id.
    Route::get('/negocios/mios', [NegocioController::class, 'index']);
    // Pedidos sin aceptar de todos mis negocios: de aquí sale la alarma con la app abierta.
    Route::get('/negocios/mios/reembolsos', [ApiPedidoController::class, 'reembolsos']);
    Route::get('/negocios/mios/por-aceptar', [ComercioPedidoController::class, 'porAceptar']);
    // Consultas abiertas (droguerías) que esperan respuesta en mis negocios: para el Inicio.
    Route::get('/negocios/mios/consultas', [SolicitudNegocioController::class, 'mios']);
    // Cierres del horario automático que el dueño debe confirmar (20 min antes).
    Route::get('/negocios/mios/por-cerrar', [NegocioController::class, 'cierresPorConfirmar']);
    Route::put('/negocios/mios/{negocio}/cierre', [NegocioController::class, 'confirmarCierre'])->whereNumber('negocio');
    Route::get('/negocios/mios/{negocio}', [NegocioController::class, 'show'])->whereNumber('negocio');
    Route::post('/negocios', [NegocioController::class, 'store']);

    // El cliente entró a ver la tienda: cuenta para las visitas del negocio.
    Route::post('/negocios/{id}/visita', [VisitaNegocioController::class, 'registrar'])->whereNumber('id');
    // Lo que el cliente ya pidió varias veces con los mismos ajustes en esta tienda.
    Route::get('/negocios/{id}/recetas-preferidas', [RecetaPreferidaController::class, 'index'])->whereNumber('id');

    Route::prefix('negocios/{negocio}')->whereNumber('negocio')->group(function () {
        Route::get('/disponibilidad', [CitaController::class, 'disponibilidad']);
        Route::post('/solicitudes-cita', [CitaController::class, 'store'])->middleware('modulo:servicios');
        Route::get('/citas', [CitaController::class, 'negocio']);
        Route::post('/citas', [CitaController::class, 'presencial']);
        Route::put('/citas/{id}', [CitaController::class, 'actualizar'])->whereNumber('id');
        Route::put('/citas/{id}/reasignar', [CitaController::class, 'reasignar']);
        Route::post('/citas/{id}/llegada', [CitaController::class, 'llegada'])->whereNumber('id');
        // Datos del negocio: solo el propietario los edita.
        Route::put('/', [NegocioController::class, 'update']);
        Route::delete('/', [NegocioController::class, 'destroy']);
        Route::put('/desactivacion', [NegocioController::class, 'desactivacion']);
        // Rechazado por el administrador: el dueño corrigió y pide otra revisión.
        Route::post('/revision', [NegocioController::class, 'pedirRevision']);

        Route::get('/servicios', [ServicioController::class, 'index']);
        Route::post('/servicios', [ServicioController::class, 'store']);
        Route::put('/servicios/{id}', [ServicioController::class, 'update'])->whereNumber('id');
        Route::delete('/servicios/{id}', [ServicioController::class, 'destroy'])->whereNumber('id');

        // Catálogo de productos del negocio.
        Route::get('/productos', [ProductoController::class, 'index']);
        Route::post('/productos', [ProductoController::class, 'store']);
        Route::get('/productos/{id}', [ProductoController::class, 'show']);
        Route::put('/productos/{id}', [ProductoController::class, 'update']);
        Route::delete('/productos/{id}', [ProductoController::class, 'destroy']);

        // Listas de sabores («Sabores de helado»), compartidas por varios productos.
        Route::get('/sabores', [ListaSaboresController::class, 'index']);
        Route::post('/sabores', [ListaSaboresController::class, 'store']);
        Route::put('/sabores/{id}', [ListaSaboresController::class, 'update'])->whereNumber('id');
        Route::put('/sabores/{id}/disponible', [ListaSaboresController::class, 'disponible'])->whereNumber('id');
        Route::delete('/sabores/{id}', [ListaSaboresController::class, 'destroy'])->whereNumber('id');

        // Categorías del catálogo.
        Route::get('/categorias', [CategoriaController::class, 'index']);
        Route::post('/categorias', [CategoriaController::class, 'store']);
        Route::put('/categorias/{id}', [CategoriaController::class, 'update']);
        Route::delete('/categorias/{id}', [CategoriaController::class, 'destroy']);

        // Pedidos recibidos por el negocio (?grupo= para el historial).
        Route::get('/pedidos', [ComercioPedidoController::class, 'index']);
        Route::get('/pedidos/resumen', [ComercioPedidoController::class, 'resumen']);
        Route::get('/pedidos/{id}', [ComercioPedidoController::class, 'show'])->whereNumber('id');
        // Aceptar un pedido: si nadie lo hace a tiempo, se cancela solo.
        Route::put('/pedidos/{id}/aceptar', [ComercioPedidoController::class, 'aceptar']);
        Route::put('/pedidos/{id}/listo', [ComercioPedidoController::class, 'marcarListo']);
        // Se pasó del tiempo que dijo al aceptar: confirma y pide más minutos.
        Route::put('/pedidos/{id}/mas-tiempo', [ComercioPedidoController::class, 'masTiempo']);
        // Nadie lo tomó a tiempo: volver a avisar a los domiciliarios o decirle al cliente.
        Route::put('/pedidos/{id}/volver-a-ofrecer', [ComercioPedidoController::class, 'volverAOfrecer']);
        Route::put('/pedidos/{id}/sin-domiciliario', [ComercioPedidoController::class, 'avisarSinDomiciliario']);
        // El negocio confirma con el código que le dicta el domiciliario.
        Route::put('/pedidos/{id}/recogido', [ComercioPedidoController::class, 'recogido'])->middleware('throttle:codigo-pedido');
        // Para recoger: el cliente pasó por él y dictó su código.
        Route::put('/pedidos/{id}/entregar-en-tienda', [ComercioPedidoController::class, 'entregarEnTienda'])->middleware('throttle:codigo-pedido');
        // Rechazar (pendiente), cancelar lo aceptado o lo listo sin domiciliario, con motivo.
        Route::put('/pedidos/{id}/cancelar', [ComercioPedidoController::class, 'cancelar']);
        Route::put('/pedidos/{id}/faltante', [PedidoIncidenciaController::class, 'faltante']);
        // Productos para ofrecer en lugar de los que no hay (los parecidos primero).
        Route::get('/pedidos/{id}/parecidos', [PedidoIncidenciaController::class, 'parecidos'])->whereNumber('id');
        Route::put('/pedidos/{id}/devolucion', [PedidoIncidenciaController::class, 'devolucion']);
        // Efectivo: ¿el domiciliario entregó el dinero? (afecta su confiabilidad).
        Route::put('/pedidos/{id}/dinero', [ComercioPedidoController::class, 'confirmarDinero']);
        // Transferencia: el negocio revisó su cuenta (confirmado | no_llego).
        Route::put('/pedidos/{id}/pago', [ComercioPedidoController::class, 'pago']);
        // Devolución de la transferencia de un pedido cancelado (multipart por el comprobante).
        Route::post('/pedidos/{id}/reembolso', [ComercioPedidoController::class, 'reembolso'])->whereNumber('id');

        // Cuentas donde el negocio recibe transferencias.
        Route::get('/cuentas-pago', [CuentaPagoController::class, 'index']);
        Route::post('/cuentas-pago', [CuentaPagoController::class, 'store']);
        // POST: llega como multipart por la imagen del QR.
        Route::post('/cuentas-pago/{id}', [CuentaPagoController::class, 'update'])->whereNumber('id');
        Route::delete('/cuentas-pago/{id}', [CuentaPagoController::class, 'destroy'])->whereNumber('id');

        // Nivel de confiabilidad del negocio y sus últimos eventos.
        Route::get('/reputacion', [NegocioController::class, 'reputacion']);
        // Cuántas veces han entrado a ver la tienda y cuántas personas distintas.
        Route::get('/visitas', [VisitaNegocioController::class, 'resumen']);

        // Equipo: miembros e invitaciones por código público.
        Route::get('/miembros', [TrabajadorController::class, 'miembros']);
        Route::post('/resolver-codigo', [TrabajadorController::class, 'resolverCodigo']);
        Route::post('/invitar', [TrabajadorController::class, 'invitar']);
        Route::delete('/invitaciones/{id}', [TrabajadorController::class, 'cancelarInvitacion']);
        Route::put('/miembros/{userId}/permisos', [TrabajadorController::class, 'actualizarPermisos']);
        Route::delete('/miembros/{userId}', [TrabajadorController::class, 'quitarMiembro']);
        Route::post('/salir', [TrabajadorController::class, 'salir']);

        // Mis tareas: las que me asignaron desde el panel web.
        Route::get('/mis-tareas', [TareaController::class, 'index']);
        Route::patch('/mis-tareas/{id}', [TareaController::class, 'estado'])->whereNumber('id');

        // Mi llegada: el botón del Inicio del trabajador (módulo Personal).
        Route::get('/mi-llegada', [LlegadaController::class, 'hoy']);
        Route::post('/mi-llegada', [LlegadaController::class, 'llegada'])->middleware('throttle:20,1');
        Route::post('/mi-llegada/salida', [LlegadaController::class, 'salida'])->middleware('throttle:20,1');
        Route::post('/mi-llegada/{llegada}/salida-olvidada', [LlegadaController::class, 'salidaOlvidada'])->whereNumber('llegada')->middleware('throttle:20,1');

        // Producción: registrar desde el teléfono que se hizo algo (se descuentan los materiales).
        Route::get('/produccion', [ProduccionController::class, 'index']);
        Route::post('/produccion', [ProduccionController::class, 'crear']);
        Route::put('/produccion/{produccion}', [ProduccionController::class, 'guardar'])->whereNumber('produccion');
        Route::delete('/produccion/{produccion}', [ProduccionController::class, 'cancelar'])->whereNumber('produccion');

        // Consultas abiertas que le llegan (droguerías): la bandeja, ofrecer, retirar y «No lo tengo».
        Route::get('/solicitudes', [SolicitudNegocioController::class, 'index']);
        Route::get('/solicitudes/{id}', [SolicitudNegocioController::class, 'show'])->whereNumber('id');
        Route::put('/solicitudes/{id}/oferta', [SolicitudNegocioController::class, 'ofertar'])->whereNumber('id')->middleware('throttle:60,1');
        Route::delete('/solicitudes/{id}/oferta', [SolicitudNegocioController::class, 'retirar'])->whereNumber('id');
        Route::put('/solicitudes/{id}/descartar', [SolicitudNegocioController::class, 'descartar'])->whereNumber('id');
    });

    // --- Invitaciones de trabajo recibidas (lado del invitado) ---
    Route::get('/invitaciones', [InvitacionController::class, 'index']);
    Route::put('/invitaciones/{id}/aceptar', [InvitacionController::class, 'aceptar']);
    Route::put('/invitaciones/{id}/rechazar', [InvitacionController::class, 'rechazar']);

    // --- Marcar la llegada o la salida con el código QR de la pantalla de la sede (módulo Personal) ---
    Route::post('/llegada-con-codigo', [LlegadaController::class, 'conCodigo'])->middleware('throttle:20,1');

    // --- Mis cotizaciones: las que los negocios le mandan a su celular (Pedidos a la medida) ---
    Route::get('/mis-cotizaciones', [CotizacionClienteController::class, 'index']);
    Route::get('/mis-cotizaciones/{id}', [CotizacionClienteController::class, 'ver'])->whereNumber('id');
    Route::post('/mis-cotizaciones/{id}/aprobar', [CotizacionClienteController::class, 'aprobar'])->whereNumber('id')->middleware('throttle:20,1');
    Route::post('/mis-cotizaciones/{id}/rechazar', [CotizacionClienteController::class, 'rechazar'])->whereNumber('id')->middleware('throttle:20,1');

    // --- Consultas abiertas («¿Qué necesitas?»): las droguerías cercanas ofrecen y la persona elige ---
    Route::post('/solicitudes', [SolicitudController::class, 'store'])->middleware('throttle:10,60')->middleware('modulo:productos');
    Route::get('/solicitudes', [SolicitudController::class, 'index']);
    Route::get('/solicitudes/mercado/cerca', [SolicitudController::class, 'cerca'])->middleware('modulo:productos');
    Route::get('/solicitudes/{id}', [SolicitudController::class, 'show'])->whereNumber('id');
    Route::get('/solicitudes/{id}/formula', [SolicitudController::class, 'formula'])->whereNumber('id');
    Route::post('/solicitudes/{id}/ofertas/{oferta}/elegir', [SolicitudController::class, 'elegir'])->whereNumber(['id', 'oferta'])->middleware('throttle:20,1');
    Route::post('/solicitudes/{id}/ofertas/{oferta}/reportar', [SolicitudController::class, 'reportar'])->whereNumber(['id', 'oferta'])->middleware('throttle:20,1');
    Route::put('/solicitudes/{id}/cancelar', [SolicitudController::class, 'cancelar'])->whereNumber('id');

    // --- Pedidos del cliente ---
    Route::get('/citas', [CitaController::class, 'index']);
    Route::post('/citas/{id}/cancelar', [CitaController::class, 'cancelar'])->whereNumber('id');
    Route::put('/citas/{id}/reprogramar', [CitaController::class, 'reprogramar'])->whereNumber('id');
    Route::get('/cliente/direcciones/{id}/fotos/{tipo}', [ClienteDireccionController::class, 'foto']);
    Route::get('/pedidos/{id}/fotos-entrega/{tipo}', [ApiPedidoController::class, 'fotoEntrega']);
    Route::get('/cliente/direcciones', [ClienteDireccionController::class, 'index']);
    Route::post('/cliente/direcciones', [ClienteDireccionController::class, 'store']);
    Route::put('/cliente/direcciones/{id}', [ClienteDireccionController::class, 'update']);
    Route::put('/cliente/direcciones/{id}/principal', [ClienteDireccionController::class, 'principal']);
    Route::delete('/cliente/direcciones/{id}', [ClienteDireccionController::class, 'destroy']);
    Route::post('/pedidos', [ApiPedidoController::class, 'store'])->middleware('modulo:productos');
    Route::put('/carrito', [CarritoController::class, 'actualizar']);
    Route::get('/pedidos', [ApiPedidoController::class, 'index']);
    Route::get('/pedidos/{id}', [ApiPedidoController::class, 'show']);
    // Cancelar mientras el negocio no lo tenga listo.
    Route::post('/pedidos/{id}/reembolso', [ApiPedidoController::class, 'solicitarReembolso']);
    Route::put('/pedidos/{id}/reembolso/respuesta', [ApiPedidoController::class, 'responderReembolso'])->whereNumber('id');
    Route::get('/pedidos/{id}/reembolso/comprobante', [ApiPedidoController::class, 'comprobanteReembolso'])->whereNumber('id');
    Route::post('/pedidos/{id}/cancelar', [ApiPedidoController::class, 'cancelar']);
    // Transferencia: «Ya pagué» (cuenta elegida y comprobante opcional) y ver el comprobante.
    Route::post('/pedidos/{id}/pago', [ApiPedidoController::class, 'informarPago'])->whereNumber('id');
    Route::get('/pedidos/{id}/comprobante', [ApiPedidoController::class, 'comprobante'])->whereNumber('id');
    Route::put('/pedidos/{id}/ajuste', [PedidoIncidenciaController::class, 'ajustar']);
    Route::post('/pedidos/{id}/reporte', [PedidoReporteController::class, 'store']);
    // Bloquear al domiciliario de un pedido mío; ver y quitar mis bloqueos.
    Route::post('/pedidos/{id}/bloquear-domiciliario', [BloqueoDomiciliarioController::class, 'store'])->whereNumber('id');
    Route::get('/bloqueos', [BloqueoDomiciliarioController::class, 'index']);
    Route::delete('/bloqueos/{id}', [BloqueoDomiciliarioController::class, 'destroy'])->whereNumber('id');
    // Al terminar: ¿el negocio y el domiciliario cumplieron? (reputación).
    Route::post('/pedidos/{id}/calificacion', [ApiPedidoController::class, 'calificar']);
    // Estrellas y comentario públicos de la tienda y de lo que compró.
    Route::post('/pedidos/{id}/resenas', [ResenaController::class, 'guardar']);
    // Cualquier usuario reporta una reseña; el propietario responde una vez.
    Route::post('/resenas/{id}/reporte', [ResenaController::class, 'reportar'])->whereNumber('id');
    Route::post('/resenas/{id}/respuesta', [ResenaController::class, 'responder'])->whereNumber('id');

    // --- Zona del ADMINISTRADOR ---
    Route::middleware('role:administrador')->prefix('admin')->group(function () {
        Route::get('/stats', [AdminController::class, 'stats']);
        Route::get('/usuarios', [AdminController::class, 'usuarios']);
        Route::post('/usuarios', [AdminController::class, 'storeUsuario']);
        Route::put('/usuarios/{usuario}/rol', [AdminController::class, 'updateRol']);
        // Bloquear / desbloquear una cuenta (no puede iniciar sesión).
        Route::put('/usuarios/{usuario}/suspender', [AdminController::class, 'suspender']);
        Route::put('/usuarios/{usuario}/reactivar', [AdminController::class, 'reactivar']);
        Route::get('/negocios', [AdminController::class, 'negocios']);
        // Revisión de negocios nuevos: publicar o pedir que corrijan.
        Route::put('/negocios/{negocio}/aprobar', [AdminController::class, 'aprobarNegocio'])->whereNumber('negocio');
        Route::put('/negocios/{negocio}/rechazar', [AdminController::class, 'rechazarNegocio'])->whereNumber('negocio');
        // Conductores de Transporte: aprobarlos, pedir que corrijan o quitarles el permiso.
        Route::get('/conductores', [AdminConductorController::class, 'index']);
        Route::put('/conductores/{id}/aprobar', [AdminConductorController::class, 'aprobar'])->whereNumber('id');
        Route::put('/conductores/{id}/rechazar', [AdminConductorController::class, 'rechazar'])->whereNumber('id');
        Route::put('/conductores/{id}/documentos-revisados', [AdminConductorController::class, 'documentosRevisados'])->whereNumber('id');
        // Pedidos en curso y cierre manual de los que se atascan.
        Route::get('/pedidos', [AdminPedidoController::class, 'index']);
        Route::get('/reportes', [PedidoReporteController::class, 'index']);
        Route::put('/reportes/{id}/resolver', [PedidoReporteController::class, 'resolver']);
        Route::put('/pedidos/{id}/cerrar', [AdminPedidoController::class, 'cerrar']);
        // Mapa: dónde están los domiciliarios que reportaron su posición hace poco.
        Route::get('/mapa/domiciliarios', [AdminController::class, 'mapaDomiciliarios']);
        // Tarifa de domicilio (aplica a los pedidos nuevos).
        Route::put('/ajustes', [AjusteController::class, 'actualizar']);
        // Barrios sugeridos por clientes (aprobar → entra a la lista pública).
        Route::get('/barrios/pendientes', [BarrioController::class, 'pendientes']);
        // Categorías globales del catálogo (Comida, Bebidas...).
        Route::get('/categorias-catalogo', [AdminCategoriaController::class, 'index']);
        Route::post('/categorias-catalogo', [AdminCategoriaController::class, 'store']);
        Route::put('/categorias-catalogo/{id}', [AdminCategoriaController::class, 'update']);
        Route::delete('/categorias-catalogo/{id}', [AdminCategoriaController::class, 'destroy']);
        Route::put('/barrios/{id}/aprobar', [BarrioController::class, 'aprobar']);
        Route::delete('/barrios/{id}', [BarrioController::class, 'rechazar']);
        // Confiabilidad de domiciliarios y negocios: vetados, en riesgo, eventos.
        Route::get('/resenas', [AdminResenaController::class, 'index']);
        Route::put('/resenas/{id}/ocultar', [AdminResenaController::class, 'ocultar'])->whereNumber('id');
        Route::put('/resenas/{id}/restaurar', [AdminResenaController::class, 'restaurar'])->whereNumber('id');
        Route::put('/resenas/{id}/descartar-reportes', [AdminResenaController::class, 'descartarReportes'])->whereNumber('id');
        Route::get('/reputacion', [AdminReputacionController::class, 'index']);
        Route::get('/reputacion/{tipo}/{id}', [AdminReputacionController::class, 'show'])
            ->whereIn('tipo', ['negocio', 'domiciliario'])->whereNumber('id');
        Route::put('/reputacion/eventos/{id}/anular', [AdminReputacionController::class, 'anular']);
        Route::put('/reputacion/{tipo}/{id}/levantar-veto', [AdminReputacionController::class, 'levantarVeto'])
            ->whereIn('tipo', ['negocio', 'domiciliario'])->whereNumber('id');
        // Veto manual (sin importar el puntaje); se quita con levantar-veto.
        Route::put('/reputacion/{tipo}/{id}/suspender', [AdminReputacionController::class, 'suspender'])
            ->whereIn('tipo', ['negocio', 'domiciliario'])->whereNumber('id');
    });

    // --- Zona del DOMICILIARIO (pedidos) ---
    Route::middleware('role:domiciliario')->prefix('domiciliario')->group(function () {
        Route::get('/disponibles', [ApiDomiciliarioController::class, 'disponibles']);
        Route::get('/entregas', [ApiDomiciliarioController::class, 'entregas']);
        Route::get('/historial', [ApiDomiciliarioController::class, 'historial']);
        // Entrar / salir de turno (solo en turno llegan los avisos de pedidos).
        Route::put('/turno', [ApiDomiciliarioController::class, 'turno']);
        // Mi posición (GPS) para el mapa, cada pocos segundos en turno o en una entrega.
        Route::put('/ubicacion', [ApiDomiciliarioController::class, 'ubicacion'])->middleware('throttle:ubicacion');
        Route::get('/reputacion', [ApiDomiciliarioController::class, 'reputacion']);
        // Justificar una demora (lluvia, tráfico...) de una entrega en curso.
        Route::put('/pedidos/{id}/ocupado', [ApiDomiciliarioController::class, 'ocupado']);
        Route::put('/pedidos/{id}/novedad', [ApiDomiciliarioController::class, 'novedad']);
        Route::put('/pedidos/{id}/tomar', [ApiDomiciliarioController::class, 'tomar']);
        // Devolver un pedido tomado: solo antes de recogerlo.
        Route::put('/pedidos/{id}/soltar', [ApiDomiciliarioController::class, 'soltar']);
        // Por transferencia: al salir dice si el negocio le dio el domicilio.
        Route::put('/pedidos/{id}/en-camino', [ApiDomiciliarioController::class, 'enCamino']);
        // Dijo que no se lo dieron y luego el negocio se lo pagó.
        Route::put('/pedidos/{id}/domicilio-recibido', [ApiDomiciliarioController::class, 'domicilioRecibido']);
        Route::put('/pedidos/{id}/llegada', [ApiDomiciliarioController::class, 'llegada']);
        Route::put('/pedidos/{id}/cliente-no-encontrado', [ApiDomiciliarioController::class, 'clienteNoEncontrado']);
        // Se confirma con el código que le da el cliente.
        Route::put('/pedidos/{id}/entregado', [ApiDomiciliarioController::class, 'entregado'])->middleware('throttle:codigo-pedido');
    });
});
