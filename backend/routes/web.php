<?php

use App\Http\Controllers\Web\AccesoWebController;
use App\Http\Controllers\Web\AdminController;
use App\Http\Controllers\Web\AuthWebController;
use App\Http\Controllers\Web\CotizacionesController;
use App\Http\Controllers\Web\EnVivoWebController;
use App\Http\Controllers\Web\ClientesController;
use App\Http\Controllers\Web\GarantiasController;
use App\Http\Controllers\Web\GestionAdminController;
use App\Http\Controllers\Web\HerramientasController;
use App\Http\Controllers\Web\HistorialController;
use App\Http\Controllers\Web\InventarioController;
use App\Http\Controllers\Web\LugaresController;
use App\Http\Controllers\Web\ModelosController;
use App\Http\Controllers\Web\ModulosAppController;
use App\Http\Controllers\Web\OperacionController;
use App\Http\Controllers\Web\PanelNegocioController;
use App\Http\Controllers\Web\PantallaSedeController;
use App\Http\Controllers\Web\PreRegistroController;
use App\Http\Controllers\Web\ProbadoresController;
use App\Http\Controllers\Web\ProduccionController;
use App\Http\Controllers\Web\PublicoController;
use App\Http\Controllers\Web\SeguimientoViajeController;
use App\Http\Controllers\Web\ServiciosGeneralesController;
use App\Http\Controllers\Web\SitioController;
use App\Http\Controllers\Web\TrabajadoresController;
use App\Http\Controllers\Web\TrabajosController;
use App\Http\Controllers\Web\TransporteController;
use App\Http\Controllers\Web\VisitasController;
use App\Http\Middleware\AdminWeb;
use App\Http\Middleware\NegocioWeb;
use Illuminate\Support\Facades\Route;

// --- Sitio público de Vitrina (sin sesión) ---
Route::controller(SitioController::class)->name('sitio.')->group(function () {
    Route::get('/', 'inicio')->name('inicio');
    Route::get('/como-funciona', 'comoFunciona')->name('como-funciona');
    Route::get('/planes', 'planes')->name('planes');
    Route::get('/preguntas-frecuentes', 'preguntas')->name('preguntas');
    Route::get('/contacto', 'contacto')->name('contacto');
    // Acceso de los negocios al pago de su membresía (aún sin funcionalidad).
    Route::redirect('/cuenta/entrar', '/login')->name('entrar');
});

// --- Páginas legales (sin sesión). Play Store enlaza /privacidad y /eliminar-cuenta: no cambiarlas. ---
Route::get('/privacidad', [PublicoController::class, 'privacidad'])->name('privacidad');
Route::get('/aviso-de-privacidad', [PublicoController::class, 'avisoPrivacidad'])->name('aviso-privacidad');
Route::get('/terminos', [PublicoController::class, 'terminos'])->name('terminos');
Route::get('/condiciones-de-membresia', [PublicoController::class, 'membresia'])->name('membresia');
Route::get('/condiciones-de-gestion', [PublicoController::class, 'gestion'])->name('gestion');
Route::get('/cookies', [PublicoController::class, 'cookies'])->name('cookies');
Route::get('/cancelaciones', [PublicoController::class, 'cancelaciones'])->name('cancelaciones');
Route::get('/eliminar-cuenta', [PublicoController::class, 'eliminarCuentaForm'])->name('eliminar-cuenta');
Route::post('/eliminar-cuenta', [PublicoController::class, 'eliminarCuenta'])->middleware('throttle:eliminar-cuenta');

// --- Pre-registro de probadores (temporal, antes de publicar en Play Store) ---
// Transporte: la familia sigue el viaje en vivo con el enlace que le compartieron.
Route::controller(SeguimientoViajeController::class)->prefix('/viaje/{token}')->where(['token' => '[A-Za-z0-9]{32}(?:[a-f0-9]{16})?'])->group(function () {
    Route::get('/', 'ver')->middleware('throttle:30,1')->name('viaje.seguimiento');
    Route::get('/estado', 'estado')->middleware('throttle:30,1')->name('viaje.seguimiento.estado');
});
Route::get('/pre-registro', [PreRegistroController::class, 'formulario'])->name('pre-registro');
Route::post('/pre-registro', [PreRegistroController::class, 'guardar'])->middleware('throttle:pre-registro');

// --- Archivos para buscadores e investigadores de seguridad ---
Route::get('/robots.txt', [SitioController::class, 'robots']);
Route::get('/sitemap.xml', [SitioController::class, 'sitemap']);
Route::get('/.well-known/security.txt', [SitioController::class, 'seguridad']);

// --- Pantalla de la sede: el equipo del taller muestra el código QR para marcar la llegada ---
// Se reconoce por su cookie (la pone el panel al abrirla); no da entrada al panel.
Route::get('/pantalla', [PantallaSedeController::class, 'ver'])->middleware('throttle:30,1')->name('pantalla');
Route::get('/pantalla/estado', [PantallaSedeController::class, 'estado'])->middleware('throttle:120,1')->name('pantalla.estado');

// --- Login web (sesión con cookies) ---
// Una sola puerta para el panel del negocio y el del administrador: QR desde
// la app, celular + clave + código por WhatsApp, o Google + clave. El
// administrador también puede entrar con usuario y contraseña (POST /login).
Route::controller(AccesoWebController::class)->prefix('login')->name('login')->group(function () {
    Route::get('/', 'entrar')->middleware('throttle:30,1');
    Route::get('/estado', 'estado')->middleware('throttle:90,1')->name('.estado');
    Route::get('/codigo', 'nuevoCodigo')->middleware('throttle:30,1')->name('.codigo');
    Route::post('/celular', 'celular')->middleware('throttle:acceso')->name('.celular');
    Route::post('/celular/codigo', 'codigoCelular')->middleware('throttle:acceso')->name('.celular.codigo');
    Route::post('/google', 'google')->middleware('throttle:acceso')->name('.google');
    Route::post('/google/clave', 'claveGoogle')->middleware('throttle:acceso')->name('.google.clave');
    Route::post('/cancelar', 'cancelar')->name('.cancelar');
});
Route::post('/login', [AuthWebController::class, 'login'])->middleware('throttle:acceso');
Route::post('/logout', [AuthWebController::class, 'logout'])->name('logout');

// --- Zona del ADMINISTRADOR (sesión + rol administrador) ---
// Cambios en vivo del panel: autoriza con la sesión el canal «admin». Va fuera
// del grupo de AdminWeb porque ese registra cada POST como acción del
// administrador, y suscribirse no es una acción (la suspensión la revisa el controlador).
Route::post('/admin/en-vivo/auth', [EnVivoWebController::class, 'autorizarAdmin'])
    ->middleware(['auth', 'auth.session', 'role:administrador'])->name('admin.envivo.auth');
Route::middleware(['auth', 'auth.session', 'role:administrador', AdminWeb::class])->prefix('admin')->name('admin.')->group(function () {
    Route::get('/', [AdminController::class, 'index'])->name('panel');
    Route::get('/usuarios', [AdminController::class, 'usuarios'])->name('usuarios');
    Route::post('/usuarios', [AdminController::class, 'storeUsuario'])->name('usuarios.store');
    Route::put('/usuarios/{usuario}/rol', [AdminController::class, 'updateRol'])->name('usuarios.rol');
    Route::get('/negocios', [AdminController::class, 'negocios'])->name('negocios');
    Route::get('/reportes', [AdminController::class, 'reportes'])->name('reportes');
    Route::put('/reportes/{id}/resolver', [AdminController::class, 'resolverReporte'])->whereNumber('id')->name('reportes.resolver');
    Route::controller(OperacionController::class)->group(function () {
        Route::get('/pedidos', 'pedidos')->name('pedidos');
        Route::get('/pedidos/exportar', 'exportar')->name('exportar');
        Route::get('/pedidos/{pedido}', 'pedido')->whereNumber('pedido')->name('pedido');
        Route::get('/usuarios/{usuario}', 'usuario')->whereNumber('usuario')->name('usuario');
        Route::get('/negocios/eliminados', 'negociosEliminados')->name('negocios.eliminados');
        Route::get('/negocios/{negocio}', 'negocio')->whereNumber('negocio')->name('negocio');
        Route::get('/negocios/{negocio}/pedidos/exportar', 'negocioExportar')->whereNumber('negocio')->name('negocio.exportar');
        Route::get('/negocios/{negocio}/pedidos/{pedido}', 'negocioPedido')->whereNumber('negocio')->whereNumber('pedido')->name('negocio.pedido');
        Route::get('/domiciliarios', 'domiciliarios')->name('domiciliarios');
        Route::get('/conductores', 'conductores')->name('conductores');
        Route::get('/emergencias', 'emergencias')->name('emergencias');
        Route::get('/configuracion', 'configuracion')->name('configuracion');
        Route::get('/categorias', 'categorias')->name('categorias');
        Route::get('/mapa', 'mapa')->name('mapa');
        Route::get('/resenas', 'resenas')->name('resenas');
        Route::get('/reputacion', 'reputacion')->name('reputacion');
        Route::get('/reputacion/{tipo}/{id}', 'reputacionDetalle')->whereIn('tipo', ['negocio', 'domiciliario'])->whereNumber('id')->name('reputacion-detalle');
        Route::get('/auditoria', 'auditoria')->name('auditoria');
        Route::post('/acciones/{accion}/{id?}', 'accion')->whereNumber('id')->name('accion');
    });

    // Inicios de sesión y acciones de los usuarios (App\Support\Historial).
    Route::get('/historial', HistorialController::class)->name('historial');

    // Tarifas de Transporte, recargo nocturno y sitios que se piden con un toque.
    Route::controller(TransporteController::class)->prefix('transporte')->name('transporte')->group(function () {
        Route::get('/', 'index');
        Route::put('/tarifas', 'tarifas')->name('.tarifas');
        Route::put('/lugares', 'lugares')->name('.lugares');
    });

    // Módulos de la app móvil (Productos, Servicios, Transporte…): encender o apagar.
    Route::controller(ModulosAppController::class)->prefix('modulos')->name('modulos')->group(function () {
        Route::get('/', 'index');
        Route::put('/', 'update')->name('.guardar');
    });

    // Lugares sin cuenta en Vitrina (D1, ARA, gasolineras…) para el mapa de propiedades.
    Route::controller(LugaresController::class)->prefix('lugares')->name('lugares')->group(function () {
        Route::get('/', 'index');
        Route::post('/', 'store')->name('.crear');
        Route::put('/{lugar}', 'update')->whereNumber('lugar')->name('.guardar');
        Route::delete('/{lugar}', 'destroy')->whereNumber('lugar')->name('.eliminar');
    });

    // Servicios generales de la app (plomería, latonería…): «Servicios más pedidos» y «Más servicios».
    Route::controller(ServiciosGeneralesController::class)->prefix('servicios')->name('servicios')->group(function () {
        Route::get('/', 'index');
        Route::post('/', 'store')->name('.crear');
        Route::put('/{servicio}', 'update')->whereNumber('servicio')->name('.guardar');
        Route::delete('/{servicio}', 'destroy')->whereNumber('servicio')->name('.eliminar');
    });

    // Pre-registros del formulario público (temporal).
    Route::controller(PreRegistroController::class)->prefix('pre-registros')->name('pre-registros')->group(function () {
        Route::get('/', 'lista');
        Route::get('/exportar', 'exportar')->name('.exportar');
        Route::get('/{preRegistro}', 'ver')->whereNumber('preRegistro')->name('.ver');
        Route::get('/{preRegistro}/foto/{cual}', 'foto')->whereNumber('preRegistro')->name('.foto');
        Route::delete('/{preRegistro}', 'eliminar')->whereNumber('preRegistro')->name('.eliminar');
    });

    // Asistencia de los probadores de Google Play (temporal, App\Support\Probadores).
    Route::controller(ProbadoresController::class)->prefix('probadores')->name('probadores')->group(function () {
        Route::get('/', 'index');
        Route::post('/marcar', 'marcar')->name('.marcar');
        Route::post('/{usuario}/quitar', 'quitar')->whereNumber('usuario')->name('.quitar');
        Route::post('/{usuario}/volver', 'volver')->whereNumber('usuario')->name('.volver');
    });

    // --- Vitrina Gestión: configuración del super administrador (ADR-005) ---
    Route::controller(GestionAdminController::class)->prefix('gestion')->name('gestion')->group(function () {
        Route::get('/', 'index');
        Route::get('/negocios/{negocio}', 'negocio')->whereNumber('negocio')->name('.negocio');
        Route::post('/negocios/{negocio}/panel', 'panel')->whereNumber('negocio')->name('.panel');
        Route::post('/negocios/{negocio}/modulos', 'modulos')->whereNumber('negocio')->name('.modulos');
        Route::post('/negocios/{negocio}/plantilla', 'plantilla')->whereNumber('negocio')->name('.aplicar-plantilla');
        Route::post('/negocios/{negocio}/accesos/{acceso}/cerrar', 'cerrarAcceso')->whereNumber(['negocio', 'acceso'])->name('.cerrar-acceso');
        Route::get('/plantillas/nueva', 'nuevaPlantilla')->name('.plantilla-nueva');
        Route::post('/plantillas', 'guardarPlantilla')->name('.plantilla-crear');
        Route::get('/plantillas/{plantilla}', 'verPlantilla')->whereNumber('plantilla')->name('.plantilla');
        Route::put('/plantillas/{plantilla}', 'guardarPlantilla')->whereNumber('plantilla')->name('.plantilla-guardar');
    });
});

// --- Vitrina Gestión: panel web del negocio (ADR-005) ---
// Se entra por /login (QR, WhatsApp o Google). /negocio/entrar queda por las
// apps que ya mostraban esa dirección.
Route::prefix('negocio')->name('negocio.')->group(function () {
    Route::redirect('/entrar', '/login')->name('entrar');
    Route::post('/salir', [AccesoWebController::class, 'salir'])->name('salir');
    // Cambios en vivo: autoriza con la sesión el canal privado del negocio que se mira.
    Route::post('/en-vivo/auth', [EnVivoWebController::class, 'autorizar'])->middleware(NegocioWeb::class)->name('envivo.auth');
    Route::middleware(NegocioWeb::class)->controller(PanelNegocioController::class)->group(function () {
        Route::get('/elegir', 'elegir')->name('elegir');
        Route::post('/elegir', 'cambiar')->name('cambiar');
        Route::get('/', 'inicio')->name('inicio');
        Route::get('/tienda', 'tienda')->name('tienda');
        Route::put('/tienda', 'guardarTienda')->name('tienda.guardar');
        Route::post('/tienda/cuentas', 'guardarCuenta')->name('cuentas.crear');
        Route::put('/tienda/cuentas/{cuenta}', 'guardarCuenta')->whereNumber('cuenta')->name('cuentas.guardar');
        Route::delete('/tienda/cuentas/{cuenta}', 'eliminarCuenta')->whereNumber('cuenta')->name('cuentas.eliminar');
        Route::get('/catalogo', 'catalogo')->name('catalogo');
        Route::post('/catalogo/productos', 'guardarProducto')->name('productos.crear');
        Route::put('/catalogo/productos/{producto}', 'guardarProducto')->whereNumber('producto')->name('productos.guardar');
        Route::patch('/catalogo/productos/{producto}/disponible', 'disponibilidadProducto')->whereNumber('producto')->name('productos.disponible');
        Route::delete('/catalogo/productos/{producto}', 'eliminarProducto')->whereNumber('producto')->name('productos.eliminar');
        Route::post('/catalogo/sabores', 'guardarSabores')->name('sabores.crear');
        Route::put('/catalogo/sabores/{lista}', 'guardarSabores')->whereNumber('lista')->name('sabores.guardar');
        Route::delete('/catalogo/sabores/{lista}', 'eliminarSabores')->whereNumber('lista')->name('sabores.eliminar');
        Route::post('/catalogo/servicios', 'guardarServicio')->name('servicios.crear');
        Route::put('/catalogo/servicios/{servicio}', 'guardarServicio')->whereNumber('servicio')->name('servicios.guardar');
        Route::patch('/catalogo/servicios/{servicio}/disponible', 'disponibilidadServicio')->whereNumber('servicio')->name('servicios.disponible');
        Route::delete('/catalogo/servicios/{servicio}', 'eliminarServicio')->whereNumber('servicio')->name('servicios.eliminar');
        // Lo fabricado que espera sus datos para entrar al catálogo.
        Route::get('/pedidos', 'pedidos')->name('pedidos');
        Route::get('/pedidos/exportar', 'exportarPedidos')->name('pedidos.exportar');
        Route::get('/agenda', 'agenda')->name('agenda');
        // Las acciones de la agenda pasan por las mismas reglas de la app (Api\CitaController).
        Route::post('/agenda/citas', 'crearCita')->name('citas.crear');
        Route::post('/agenda/citas/{id}/estado', 'estadoCita')->whereNumber('id')->name('citas.estado');
        Route::post('/agenda/citas/{id}/llegada', 'llegadaCita')->whereNumber('id')->name('citas.llegada');
        Route::post('/agenda/citas/{id}/reasignar', 'reasignarCita')->whereNumber('id')->name('citas.reasignar');
        Route::get('/resenas', 'resenas')->name('resenas');
        Route::post('/resenas/{resena}/respuesta', 'responderResena')->whereNumber('resena')->name('resenas.responder');
        Route::get('/sedes', 'sedes')->name('sedes');
        Route::post('/sedes', 'guardarSede')->name('sedes.crear');
        Route::put('/sedes/{sede}', 'guardarSede')->whereNumber('sede')->name('sedes.guardar');
        Route::get('/modulos/{modulo}', 'modulo')->name('modulo');
    });
    // Pantalla de la sede (módulo «personal», pestaña Llegadas): abrirla en el equipo del taller,
    // quitarla y decidir si la sede pide el código para marcar.
    Route::middleware(NegocioWeb::class)->controller(PantallaSedeController::class)->group(function () {
        Route::post('/trabajadores/pantallas', 'abrir')->name('pantallas.abrir');
        Route::delete('/trabajadores/pantallas/{pantalla}', 'quitar')->whereNumber('pantalla')->name('pantallas.quitar');
        Route::put('/trabajadores/sedes/{sede}/codigo', 'pedirCodigo')->whereNumber('sede')->name('pantallas.pedir');
    });
    // Trabajadores (módulo «equipo» del núcleo): asociar con el código, sede,
    // días y horas, permisos y tareas. /equipo queda por los enlaces viejos.
    Route::middleware(NegocioWeb::class)->controller(TrabajadoresController::class)->group(function () {
        Route::redirect('/equipo', '/negocio/trabajadores');
        Route::get('/trabajadores', 'index')->name('equipo');
        Route::post('/trabajadores/codigo', 'resolverCodigo')->name('equipo.codigo');
        Route::post('/trabajadores/invitar', 'invitar')->name('equipo.invitar');
        Route::delete('/trabajadores/invitaciones/{invitacion}', 'cancelarInvitacion')->whereNumber('invitacion')->name('equipo.invitacion.cancelar');
        Route::post('/trabajadores/tareas', 'crearTarea')->name('equipo.tareas.crear');
        Route::put('/trabajadores/tareas/{tarea}', 'guardarTarea')->whereNumber('tarea')->name('equipo.tareas.guardar');
        Route::patch('/trabajadores/tareas/{tarea}/estado', 'estadoTarea')->whereNumber('tarea')->name('equipo.tareas.estado');
        Route::delete('/trabajadores/tareas/{tarea}', 'eliminarTarea')->whereNumber('tarea')->name('equipo.tareas.eliminar');
        // Llegadas (módulo Personal): agregar o corregir una, con motivo.
        Route::post('/trabajadores/llegadas', 'corregirLlegada')->name('equipo.llegadas.corregir');
        Route::put('/trabajadores/llegadas/aviso', 'avisoLlegadas')->name('equipo.llegadas.aviso');
        // El mes en Excel (pestaña Días trabajados): resumen, detalle y novedades.
        Route::get('/trabajadores/dias/exportar', 'exportarDias')->name('equipo.dias.exportar');
        // Novedades: permiso, incapacidad o vacaciones (pestaña Días trabajados).
        Route::post('/trabajadores/novedades', 'crearNovedad')->name('equipo.novedades.crear');
        Route::delete('/trabajadores/novedades/{novedad}', 'quitarNovedad')->whereNumber('novedad')->name('equipo.novedades.quitar');
        Route::put('/trabajadores/{miembro}', 'guardar')->whereNumber('miembro')->name('equipo.guardar');
        Route::delete('/trabajadores/{miembro}', 'quitar')->whereNumber('miembro')->name('equipo.quitar');
    });
    // Inventario y producción (módulo opcional «inventario»): materiales y
    // herramientas con características libres, existencias y movimientos.
    Route::middleware(NegocioWeb::class)->controller(InventarioController::class)->group(function () {
        Route::get('/inventario', 'index')->name('inventario');
        Route::post('/inventario', 'guardar')->name('inventario.crear');
        Route::put('/inventario/{articulo}', 'guardar')->whereNumber('articulo')->name('inventario.guardar');
        Route::delete('/inventario/{articulo}', 'eliminar')->whereNumber('articulo')->name('inventario.eliminar');
        Route::post('/inventario/{articulo}/movimientos', 'mover')->whereNumber('articulo')->name('inventario.mover');
    });
    // Herramientas con hoja de vida: cada una (PUL-03) con su estado,
    // responsable, mantenimientos y lo que le ha pasado.
    Route::middleware(NegocioWeb::class)->controller(HerramientasController::class)->group(function () {
        Route::post('/inventario/{articulo}/herramientas', 'agregar')->whereNumber('articulo')->name('inventario.herramientas.agregar');
        Route::get('/inventario/herramientas/{herramienta}', 'ver')->whereNumber('herramienta')->name('inventario.herramienta');
        Route::put('/inventario/herramientas/{herramienta}', 'guardar')->whereNumber('herramienta')->name('inventario.herramienta.guardar');
        Route::post('/inventario/herramientas/{herramienta}/estado', 'estado')->whereNumber('herramienta')->name('inventario.herramienta.estado');
        Route::post('/inventario/herramientas/{herramienta}/responsable', 'asignar')->whereNumber('herramienta')->name('inventario.herramienta.asignar');
        Route::post('/inventario/herramientas/{herramienta}/mantenimientos', 'mantenimiento')->whereNumber('herramienta')->name('inventario.herramienta.mantenimiento');
        Route::post('/inventario/herramientas/{herramienta}/notas', 'nota')->whereNumber('herramienta')->name('inventario.herramienta.nota');
        Route::delete('/inventario/herramientas/{herramienta}/eventos/{evento}', 'borrarEvento')->whereNumber(['herramienta', 'evento'])->name('inventario.herramienta.evento.borrar');
    });
    // La producción por etapas del mismo módulo: por hacer (con sus
    // materiales), terminada (ponerle nombre) y al catálogo.
    Route::middleware(NegocioWeb::class)->controller(ProduccionController::class)->group(function () {
        Route::get('/inventario/produccion', 'index')->name('inventario.produccion');
        Route::post('/inventario/produccion', 'crear')->name('inventario.produccion.crear');
        Route::put('/inventario/produccion/{produccion}', 'guardar')->whereNumber('produccion')->name('inventario.produccion.guardar');
        Route::delete('/inventario/produccion/{produccion}', 'cancelar')->whereNumber('produccion')->name('inventario.produccion.cancelar');
        Route::put('/inventario/produccion/{produccion}/nombre', 'nombrar')->whereNumber('produccion')->name('inventario.produccion.nombrar');
        Route::post('/inventario/produccion/{produccion}/anular', 'anular')->whereNumber('produccion')->name('inventario.produccion.anular');
    });
    // Pedidos a la medida (módulo opcional «medida»): por ahora, las cotizaciones.
    // La ruta se llama negocio.medida para que el menú la encuentre.
    Route::middleware(NegocioWeb::class)->controller(CotizacionesController::class)->group(function () {
        Route::get('/cotizaciones', 'index')->name('medida');
        Route::post('/cotizaciones', 'guardar')->name('medida.crear');
        Route::put('/cotizaciones/{cotizacion}', 'guardar')->whereNumber('cotizacion')->name('medida.guardar');
        Route::post('/cotizaciones/{cotizacion}/estado', 'estado')->whereNumber('cotizacion')->name('medida.estado');
        Route::delete('/cotizaciones/{cotizacion}', 'eliminar')->whereNumber('cotizacion')->name('medida.eliminar');
        Route::get('/cotizaciones/{cotizacion}/imprimir', 'imprimir')->whereNumber('cotizacion')->name('medida.imprimir');
    });
    // Visitas para medir: van antes de la cotización.
    Route::middleware(NegocioWeb::class)->controller(VisitasController::class)->group(function () {
        Route::get('/visitas', 'index')->name('medida.visitas');
        Route::post('/visitas', 'guardar')->name('medida.visitas.crear');
        Route::put('/visitas/{visita}', 'guardar')->whereNumber('visita')->name('medida.visitas.guardar');
        Route::post('/visitas/{visita}/medidas', 'anotar')->whereNumber('visita')->name('medida.visitas.anotar');
        Route::post('/visitas/{visita}/estado', 'estado')->whereNumber('visita')->name('medida.visitas.estado');
        Route::post('/visitas/{visita}/cotizar', 'cotizar')->whereNumber('visita')->name('medida.visitas.cotizar');
    });
    // Trabajos en curso: las cotizaciones aprobadas.
    Route::middleware(NegocioWeb::class)->controller(TrabajosController::class)->group(function () {
        Route::get('/trabajos', 'index')->name('medida.trabajos');
        Route::post('/trabajos/{trabajo}/estado', 'mover')->whereNumber('trabajo')->name('medida.trabajos.mover');
        Route::post('/trabajos/{trabajo}/plan', 'planear')->whereNumber('trabajo')->name('medida.trabajos.planear');
        Route::post('/trabajos/{trabajo}/produccion', 'produccion')->whereNumber('trabajo')->name('medida.trabajos.produccion');
        Route::post('/trabajos/{trabajo}/garantia', 'garantia')->whereNumber('trabajo')->name('medida.trabajos.garantia');
    });
    // Clientes preferenciales: niveles con su porcentaje y el nivel de cada cliente.
    Route::middleware(NegocioWeb::class)->controller(ClientesController::class)->group(function () {
        Route::get('/clientes', 'index')->name('clientes');
        Route::post('/clientes/niveles', 'guardarNivel')->name('clientes.niveles.crear');
        Route::put('/clientes/niveles/{nivel}', 'guardarNivel')->whereNumber('nivel')->name('clientes.niveles.guardar');
        Route::delete('/clientes/niveles/{nivel}', 'borrarNivel')->whereNumber('nivel')->name('clientes.niveles.borrar');
        Route::put('/clientes/{cliente}/nivel', 'asignar')->whereNumber('cliente')->name('clientes.asignar');
    });
    // Garantías: los reclamos de los trabajos entregados.
    Route::middleware(NegocioWeb::class)->controller(GarantiasController::class)->group(function () {
        Route::get('/garantias', 'index')->name('medida.garantias');
        Route::post('/garantias', 'registrar')->name('medida.garantias.crear');
        Route::put('/garantias/{reclamo}', 'guardar')->whereNumber('reclamo')->name('medida.garantias.guardar');
        Route::post('/garantias/{reclamo}/estado', 'estado')->whereNumber('reclamo')->name('medida.garantias.estado');
    });
    // Modelos: la base de lo que se hace, con sus materiales predeterminados.
    Route::middleware(NegocioWeb::class)->controller(ModelosController::class)->group(function () {
        Route::get('/inventario/modelos', 'index')->name('inventario.modelos');
        Route::post('/inventario/modelos', 'guardar')->name('inventario.modelos.crear');
        Route::put('/inventario/modelos/{modelo}', 'guardar')->whereNumber('modelo')->name('inventario.modelos.guardar');
        Route::delete('/inventario/modelos/{modelo}', 'eliminar')->whereNumber('modelo')->name('inventario.modelos.eliminar');
    });
});
