<?php

namespace App\Support;

use App\Gestion\AccesosWeb;
use App\Http\Controllers\Api;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\CategoriaController;
use App\Http\Controllers\ListaSaboresController;
use App\Http\Controllers\NegocioController;
use App\Http\Controllers\ProductoController;
use App\Http\Controllers\ServicioController;
use App\Http\Controllers\Web;
use App\Models\Actividad;
use App\Models\Categoria;
use App\Models\Cita;
use App\Models\Cotizacion;
use App\Models\Empleo;
use App\Models\Herramienta;
use App\Models\InventarioArticulo;
use App\Models\InvitacionTrabajo;
use App\Models\ListaSabores;
use App\Models\ModeloProduccion;
use App\Models\Negocio;
use App\Models\NivelCliente;
use App\Models\Pedido;
use App\Models\Produccion;
use App\Models\Producto;
use App\Models\Propiedad;
use App\Models\Resena;
use App\Models\Salida;
use App\Models\Sede;
use App\Models\Servicio;
use App\Models\TareaTrabajo;
use App\Models\User;
use App\Models\VisitaMedida;
use Closure;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Historial de actividad del panel web (/admin/historial): cuándo entra cada
 * persona y qué hace, en la app y en el panel de su negocio.
 *
 * Lo escribe el middleware RegistrarHistorial con self::acciones(), donde cada
 * ruta que cambia datos tiene su entrada (lo exige un test). Los inicios de
 * sesión en la web se anotan donde se abre la sesión (self::entradaWeb).
 *
 * No guarda lo que la persona escribió, ni claves, direcciones, celulares o IP:
 * solo qué hizo, sobre qué, cuándo y desde dónde.
 */
class Historial
{
    /** Los tipos por los que se filtra. */
    public const GRUPOS = [
        'sesion' => 'Entradas y salidas',
        'cuenta' => 'Cuenta y perfil',
        'pedidos' => 'Pedidos',
        'domicilios' => 'Domicilios',
        'negocios' => 'Negocios',
        'catalogo' => 'Productos y servicios',
        'citas' => 'Citas',
        'transporte' => 'Transporte',
        'publicaciones' => 'Propiedades, empleos y actividades',
        'equipo' => 'Trabajadores',
        'gestion' => 'Vitrina Gestión',
        'admin' => 'Administración desde la API',
    ];

    public const ORIGENES = ['app' => 'App', 'web' => 'Web'];

    /** Lo más viejo se borra solo (historial:limpiar). Lo dice la política de privacidad. */
    public const MESES = 12;

    /** Acciones que abren la sesión: quién fue lo dice la respuesta, y solo si trae el token. */
    private const ENTRADAS = [
        AuthController::class.'@login',
        AuthController::class.'@confirmarCodigo',
        AuthController::class.'@register',
        Api\GoogleController::class.'@entrar',
        Api\GoogleController::class.'@restablecerClave',
        Api\RecuperarClaveController::class.'@restablecer',
    ];

    public static function registrar(int $userId, string $grupo, string $texto, string $origen, ?int $negocioId = null, ?string $dispositivo = null): void
    {
        try {
            DB::table('historial')->insert([
                'user_id' => $userId,
                'negocio_id' => $negocioId,
                'grupo' => $grupo,
                'texto' => Str::limit($texto, 250),
                'origen' => $origen,
                'dispositivo' => $dispositivo !== null ? Str::limit($dispositivo, 77) : null,
                'created_at' => now(),
            ]);
        } catch (Throwable $e) {
            // El historial nunca le daña la acción a la persona: ya quedó hecha.
            report($e);
        }
    }

    /** Alguien abrió sesión en el panel web. */
    public static function entradaWeb(Request $request, User $user, string $metodo): void
    {
        $con = ['qr' => 'con el código QR', 'whatsapp' => 'con WhatsApp', 'google' => 'con Google', 'clave' => 'con usuario y contraseña'][$metodo] ?? '';
        self::registrar($user->id, 'sesion', trim("Inició sesión en la web {$con}"), 'web', null, AccesosWeb::describirNavegador($request->userAgent()));
    }

    /**
     * Lo que se nombra en el texto, leído antes de la acción (si borra algo, después ya no está).
     *
     * @return array{0: ?string, 1: ?int} el nombre o código, y el negocio al que pertenece
     */
    public static function datoPrevio(Request $request, array $accion): array
    {
        $de = $accion[2] ?? null;
        if (! is_array($de)) {
            return [null, null];
        }
        [$modelo, $parametro, $columna] = $de;
        $valor = $request->route($parametro);

        return self::datoDe($valor instanceof Model ? $valor : ($valor ? $modelo::find((int) $valor) : null), $columna);
    }

    /** Anota una acción que salió bien. */
    public static function deAccion(Request $request, Response $response, array $accion, ?int $userId, array $dato): void
    {
        $dispositivo = null;
        if (in_array($request->route()->getActionName(), self::ENTRADAS, true)) {
            // Falta un paso (el código de WhatsApp o la clave): todavía no ha entrado.
            if (! self::json($response, 'token')) {
                return;
            }
            $userId = (int) self::json($response, 'user.id');
            $dispositivo = ClavePin::dispositivo(self::json($response, 'dispositivo'))?->nombre;
        }
        if (! $userId) {
            return;
        }

        [$grupo, $texto] = $accion;
        if (($accion[2] ?? null) instanceof Closure) {
            $dato = self::datoDe($accion[2]($request, $response), $accion[3]);
        }
        $texto = $texto instanceof Closure ? $texto($request, $response) : $texto;
        if ($texto === null) {
            return;
        }

        $nombre = $request->input('nombre') ?? $request->input('titulo');
        $nombre = is_string($nombre) && $nombre !== '' ? $nombre : $dato[0];
        $texto = str_replace('{dato}', Str::limit((string) $nombre, 120), $texto);
        // Sin nombre no quedan comillas vacías ni espacios de sobra.
        $texto = trim(preg_replace('/\s+/', ' ', str_replace('«»', '', $texto)));

        self::registrar($userId, $grupo, $texto, $request->is('api/*') ? 'app' : 'web', self::negocioDe($request) ?? $dato[1], $dispositivo);
    }

    public static function limpiar(): int
    {
        return DB::table('historial')->where('created_at', '<', now()->subMonths(self::MESES))->delete();
    }

    /** @return array{0: ?string, 1: ?int} */
    private static function datoDe(?Model $modelo, string $columna): array
    {
        if (! $modelo) {
            return [null, null];
        }
        $negocio = $modelo instanceof Negocio ? $modelo->id : $modelo->getAttribute('negocio_id');

        return [(string) $modelo->getAttribute($columna), $negocio ? (int) $negocio : null];
    }

    private static function negocioDe(Request $request): ?int
    {
        $negocio = $request->attributes->get('negocio_web') ?? $request->route('negocio');

        return $negocio instanceof Negocio ? $negocio->id : ($negocio ? (int) $negocio : null);
    }

    private static function json(Response $response, string $clave): mixed
    {
        return data_get(json_decode((string) $response->getContent(), true), $clave);
    }

    /** La app reintenta el mismo pedido si se cae la conexión, y el servidor devuelve el que ya creó. */
    private static function pedidoYaAnotado(int $id): bool
    {
        $pedido = Pedido::find($id, ['id', 'user_id', 'codigo']);

        return $pedido && DB::table('historial')->where('user_id', $pedido->user_id)->where('grupo', 'pedidos')
            ->where('texto', 'Hizo el pedido '.$pedido->codigo)->exists();
    }

    /**
     * Acción del controlador => [grupo, texto, de dónde sale {dato}], o null si no va al historial.
     *
     * - El texto puede ser una función (petición, respuesta); si devuelve null, no se anota.
     * - {dato} es el «nombre» o «titulo» que llegó en la petición o, si no, el de la
     *   fila [modelo, parámetro de la ruta, columna]. Para lo recién creado, el tercer
     *   elemento es una función que busca la fila y el cuarto, la columna.
     *
     * @return array<string, array|null>
     */
    public static function acciones(): array
    {
        static $acciones = null;

        return $acciones ??= self::definir();
    }

    private static function definir(): array
    {
        $si = fn (string $campo, string $si, string $no) => fn (Request $r) => $r->boolean($campo) ? $si : $no;
        // Crear y editar usan la misma acción en el panel web: editar trae el id en la ruta.
        $guarda = fn (string $parametro, string $crea, string $edita) => fn (Request $r) => $r->route($parametro) ? $edita : $crea;
        $segun = fn (string $campo, array $textos, string $otro) => fn (Request $r) => $textos[(string) $r->input($campo)] ?? $otro;

        $pedido = fn (string $texto, string $grupo = 'pedidos') => [$grupo, $texto.' {dato}', [Pedido::class, 'id', 'codigo']];
        $domicilio = fn (string $texto) => $pedido($texto, 'domicilios');
        $cita = fn (string|Closure $texto) => ['citas', $texto, [Cita::class, 'id', 'servicio_nombre']];
        $viaje = fn (string $texto) => ['transporte', $texto];
        $salida = fn (string $texto) => ['transporte', $texto.' a {dato}', [Salida::class, 'id', 'destino']];
        $persona = fn (string $texto) => ['admin', $texto.' «{dato}»', [User::class, 'usuario', 'name']];

        $estadosCita = ['confirmada' => 'Confirmó la cita de «{dato}»', 'rechazada' => 'Rechazó la cita de «{dato}»', 'cancelada' => 'Canceló la cita de «{dato}»', 'completada' => 'Completó la cita de «{dato}»'];
        $estadoCita = $cita($segun('estado', $estadosCita, 'Actualizó la cita de «{dato}»'));

        return [
            // --- Entrar y salir ---
            AuthController::class.'@login' => ['sesion', 'Inició sesión en la app'],
            AuthController::class.'@confirmarCodigo' => ['sesion', 'Inició sesión en la app en un teléfono nuevo'],
            AuthController::class.'@register' => ['sesion', 'Creó su cuenta y entró a la app'],
            Api\GoogleController::class.'@entrar' => ['sesion', fn (Request $r, Response $res) => $res->getStatusCode() === 201
                ? 'Creó su cuenta con Google y entró a la app' : 'Inició sesión en la app con Google'],
            Api\GoogleController::class.'@restablecerClave' => ['sesion', 'Creó una clave nueva con Google y entró a la app'],
            Api\RecuperarClaveController::class.'@restablecer' => ['sesion', 'Creó una clave nueva por WhatsApp y entró a la app'],
            AuthController::class.'@logout' => ['sesion', 'Cerró sesión en la app'],
            Web\AuthWebController::class.'@logout' => ['sesion', 'Cerró sesión en la web'],
            Web\AccesoWebController::class.'@salir' => ['sesion', 'Cerró sesión en la web'],
            Api\AccesoWebController::class.'@aprobar' => ['sesion', 'Aprobó desde la app una entrada a la web'],
            Api\AccesoWebController::class.'@cerrar' => ['sesion', 'Cerró desde la app una sesión de la web'],
            Api\AccesoWebController::class.'@cerrarTodas' => ['sesion', 'Cerró desde la app todas sus sesiones de la web'],
            // Los anota Historial::entradaWeb cuando la sesión de verdad se abre.
            Web\AuthWebController::class.'@login' => null,
            Web\AccesoWebController::class.'@codigoCelular' => null,
            Web\AccesoWebController::class.'@claveGoogle' => null,

            // --- Pasos intermedios y lo que hace la app sola: no son acciones de la persona ---
            Web\AccesoWebController::class.'@celular' => null,
            Web\AccesoWebController::class.'@google' => null,
            Web\AccesoWebController::class.'@cancelar' => null,
            Api\AccesoWebController::class.'@consultar' => null,
            Api\ClaveController::class.'@comprobar' => null,
            Api\RecuperarClaveController::class.'@enviarCodigo' => null,
            Api\TelefonoController::class.'@codigoRegistro' => null,
            Api\TelefonoController::class.'@verificarRegistro' => null,
            Api\TelefonoController::class.'@codigoPerfil' => null,
            Api\DeviceTokenController::class.'@store' => null,
            Api\DeviceTokenController::class.'@destroy' => null,
            Api\CarritoController::class.'@actualizar' => null,
            Api\RutaController::class => null,
            Api\VisitaNegocioController::class.'@registrar' => null,
            Api\ViajeController::class.'@cotizar' => null,
            Api\ConductorController::class.'@ubicacion' => null,
            Api\DomiciliarioController::class.'@ubicacion' => null,
            Api\TrabajadorController::class.'@resolverCodigo' => null,
            Web\TrabajadoresController::class.'@resolverCodigo' => null,
            Web\EnVivoWebController::class.'@autorizar' => null,
            Web\EnVivoWebController::class.'@autorizarAdmin' => null,
            Web\PanelNegocioController::class.'@cambiar' => null,
            // Sin cuenta: queda en Pre-registros.
            Web\PreRegistroController::class.'@guardar' => null,
            // La persona no tiene sesión: lo anota el controlador.
            Web\PublicoController::class.'@eliminarCuenta' => null,

            // --- Cuenta y perfil ---
            AuthController::class.'@actualizarPerfil' => ['cuenta', 'Editó su información personal'],
            Api\ClaveController::class.'@guardar' => ['cuenta', 'Cambió su clave'],
            Api\TelefonoController::class.'@verificarPerfil' => ['cuenta', 'Verificó su celular'],
            Api\GoogleController::class.'@conectar' => ['cuenta', 'Conectó su cuenta de Google'],
            Api\GoogleController::class.'@desconectar' => ['cuenta', 'Desconectó su cuenta de Google'],
            Api\CuentaController::class.'@destroy' => ['cuenta', 'Eliminó su cuenta'],
            Api\ClienteDireccionController::class.'@store' => ['cuenta', 'Agregó una dirección'],
            Api\ClienteDireccionController::class.'@update' => ['cuenta', 'Editó una dirección'],
            Api\ClienteDireccionController::class.'@principal' => ['cuenta', 'Cambió su dirección principal'],
            Api\ClienteDireccionController::class.'@destroy' => ['cuenta', 'Eliminó una dirección'],

            // --- Pedidos: el cliente ---
            Api\PedidoController::class.'@store' => ['pedidos', fn (Request $r, Response $res) => self::pedidoYaAnotado((int) self::json($res, 'id')) ? null : 'Hizo el pedido {dato}', fn (Request $r, Response $res) => Pedido::find((int) self::json($res, 'id')), 'codigo'],
            Api\PedidoController::class.'@cancelar' => $pedido('Canceló su pedido'),
            Api\PedidoController::class.'@informarPago' => $pedido('Avisó que pagó el pedido'),
            Api\PedidoController::class.'@calificar' => $pedido('Calificó el pedido'),
            Api\PedidoController::class.'@solicitarReembolso' => $pedido('Pidió la devolución del dinero del pedido'),
            Api\PedidoController::class.'@responderReembolso' => $pedido('Respondió la devolución del dinero del pedido'),
            Api\PedidoIncidenciaController::class.'@ajustar' => $pedido('Ajustó los productos del pedido'),
            Api\PedidoReporteController::class.'@store' => $pedido('Reportó un problema con el pedido'),
            Api\BloqueoDomiciliarioController::class.'@store' => $pedido('Bloqueó al domiciliario del pedido'),
            Api\BloqueoDomiciliarioController::class.'@destroy' => ['pedidos', 'Desbloqueó a un domiciliario'],
            Api\ResenaController::class.'@guardar' => $pedido('Escribió una reseña del pedido'),
            Api\ResenaController::class.'@reportar' => ['pedidos', 'Reportó una reseña', [Resena::class, 'id', 'id']],
            // Consultas a varios negocios (lista de mercado).
            Api\SolicitudController::class.'@store' => ['pedidos', 'Envió una consulta a los negocios cercanos'],
            Api\SolicitudController::class.'@elegir' => ['pedidos', 'Eligió una oferta de su consulta'],
            Api\SolicitudController::class.'@reportar' => ['pedidos', 'Reportó una oferta de su consulta'],
            Api\SolicitudController::class.'@cancelar' => ['pedidos', 'Canceló su consulta a los negocios'],

            // --- Pedidos: el negocio ---
            Api\ComercioPedidoController::class.'@aceptar' => $pedido('Aceptó el pedido'),
            Api\ComercioPedidoController::class.'@marcarListo' => $pedido('Marcó listo el pedido'),
            Api\ComercioPedidoController::class.'@masTiempo' => $pedido('Pidió más tiempo para el pedido'),
            Api\ComercioPedidoController::class.'@volverAOfrecer' => $pedido('Volvió a ofrecer a los domiciliarios el pedido'),
            Api\ComercioPedidoController::class.'@avisarSinDomiciliario' => $pedido('Avisó al cliente que no hay domiciliario para el pedido'),
            Api\ComercioPedidoController::class.'@recogido' => $pedido('Entregó al domiciliario el pedido'),
            Api\ComercioPedidoController::class.'@entregarEnTienda' => $pedido('Entregó en la tienda el pedido'),
            Api\ComercioPedidoController::class.'@cancelar' => $pedido('Canceló, como negocio, el pedido'),
            Api\ComercioPedidoController::class.'@confirmarDinero' => $pedido('Actualizó el dinero en efectivo del pedido'),
            Api\ComercioPedidoController::class.'@pago' => ['pedidos', $segun('estado', ['confirmado' => 'Confirmó el pago del pedido {dato}', 'no_llego' => 'Avisó que no llegó el pago del pedido {dato}'], 'Actualizó el pago del pedido {dato}'), [Pedido::class, 'id', 'codigo']],
            Api\ComercioPedidoController::class.'@reembolso' => ['pedidos', $segun('estado', ['devuelto' => 'Devolvió el dinero del pedido {dato}', 'rechazado' => 'Rechazó devolver el dinero del pedido {dato}'], 'Actualizó la devolución del pedido {dato}'), [Pedido::class, 'id', 'codigo']],
            Api\PedidoIncidenciaController::class.'@faltante' => $pedido('Avisó que faltan productos del pedido'),
            Api\PedidoIncidenciaController::class.'@devolucion' => $pedido('Confirmó que volvió a la tienda el pedido'),
            Api\SolicitudNegocioController::class.'@ofertar' => ['pedidos', 'Ofertó en la consulta de un cliente'],
            Api\SolicitudNegocioController::class.'@retirar' => ['pedidos', 'Retiró su oferta de la consulta de un cliente'],
            Api\SolicitudNegocioController::class.'@descartar' => ['pedidos', 'Descartó la consulta de un cliente'],

            // --- Domicilios ---
            Api\RegistroDomiciliarioController::class.'@guardar' => ['domicilios', 'Envió sus datos para ser domiciliario'],
            AuthController::class.'@dejarDeSerDomiciliario' => ['domicilios', 'Dejó de ser domiciliario o retiró su solicitud'],
            Api\DomiciliarioController::class.'@turno' => ['domicilios', $si('en_turno', 'Empezó su turno de domiciliario', 'Terminó su turno de domiciliario')],
            Api\DomiciliarioController::class.'@tomar' => $domicilio('Tomó para llevar el pedido'),
            Api\DomiciliarioController::class.'@soltar' => $domicilio('Soltó el pedido'),
            Api\DomiciliarioController::class.'@ocupado' => $domicilio('Dijo que está ocupado para llevar el pedido'),
            Api\DomiciliarioController::class.'@enCamino' => $domicilio('Salió a entregar el pedido'),
            Api\DomiciliarioController::class.'@llegada' => $domicilio('Llegó a la dirección del pedido'),
            Api\DomiciliarioController::class.'@novedad' => $domicilio('Reportó una novedad del pedido'),
            Api\DomiciliarioController::class.'@clienteNoEncontrado' => $domicilio('No encontró al cliente del pedido'),
            Api\DomiciliarioController::class.'@entregado' => $domicilio('Entregó el pedido'),
            Api\DomiciliarioController::class.'@domicilioRecibido' => $domicilio('Respondió si recibió el pago del domicilio del pedido'),

            // --- Negocios ---
            NegocioController::class.'@store' => ['negocios', 'Creó el negocio «{dato}»', fn (Request $r, Response $res) => Negocio::find((int) self::json($res, 'negocio.id')), 'nombre'],
            NegocioController::class.'@update' => ['negocios', fn (Request $r) => $r->exists('activo') && ! array_diff(array_keys($r->all()), ['activo', '_method'])
                ? ($r->boolean('activo') ? 'Abrió el negocio «{dato}»' : 'Cerró el negocio «{dato}»')
                : 'Editó el negocio «{dato}»', [Negocio::class, 'negocio', 'nombre']],
            NegocioController::class.'@destroy' => ['negocios', 'Eliminó el negocio «{dato}»', [Negocio::class, 'negocio', 'nombre']],
            NegocioController::class.'@desactivacion' => ['negocios', $si('desactivado', 'Desactivó el negocio «{dato}»', 'Volvió a activar el negocio «{dato}»'), [Negocio::class, 'negocio', 'nombre']],
            NegocioController::class.'@pedirRevision' => ['negocios', 'Pidió otra revisión del negocio «{dato}»', [Negocio::class, 'negocio', 'nombre']],
            NegocioController::class.'@confirmarCierre' => ['negocios', 'Respondió a qué hora cierra el negocio «{dato}»', [Negocio::class, 'negocio', 'nombre']],
            Web\PanelNegocioController::class.'@guardarTienda' => ['negocios', 'Editó el negocio «{dato}»'],
            Web\PanelNegocioController::class.'@guardarSede' => ['negocios', $guarda('sede', 'Agregó la sede «{dato}»', 'Editó la sede «{dato}»'), [Sede::class, 'sede', 'nombre']],
            Api\CuentaPagoController::class.'@store' => ['negocios', 'Agregó una cuenta para recibir transferencias'],
            Api\CuentaPagoController::class.'@update' => ['negocios', 'Editó una cuenta para recibir transferencias'],
            Api\CuentaPagoController::class.'@destroy' => ['negocios', 'Eliminó una cuenta para recibir transferencias'],
            Web\PanelNegocioController::class.'@guardarCuenta' => ['negocios', fn (Request $r) => $r->route('cuenta') ? 'Editó una cuenta para recibir transferencias' : 'Agregó una cuenta para recibir transferencias'],
            Web\PanelNegocioController::class.'@eliminarCuenta' => ['negocios', 'Eliminó una cuenta para recibir transferencias'],
            Api\ResenaController::class.'@responder' => ['negocios', 'Respondió una reseña', [Resena::class, 'id', 'id']],
            Web\PanelNegocioController::class.'@responderResena' => ['negocios', 'Respondió una reseña'],

            // --- Productos y servicios ---
            ProductoController::class.'@store' => ['catalogo', 'Agregó el producto «{dato}»'],
            ProductoController::class.'@update' => ['catalogo', 'Editó el producto «{dato}»', [Producto::class, 'id', 'nombre']],
            ProductoController::class.'@destroy' => ['catalogo', 'Eliminó el producto «{dato}»', [Producto::class, 'id', 'nombre']],
            Web\PanelNegocioController::class.'@guardarProducto' => ['catalogo', $guarda('producto', 'Agregó el producto «{dato}»', 'Editó el producto «{dato}»')],
            Web\PanelNegocioController::class.'@disponibilidadProducto' => ['catalogo', 'Cambió si está disponible el producto «{dato}»', [Producto::class, 'producto', 'nombre']],
            Web\PanelNegocioController::class.'@eliminarProducto' => ['catalogo', 'Eliminó el producto «{dato}»', [Producto::class, 'producto', 'nombre']],
            ServicioController::class.'@store' => ['catalogo', 'Agregó el servicio «{dato}»'],
            ServicioController::class.'@update' => ['catalogo', 'Editó el servicio «{dato}»', [Servicio::class, 'id', 'nombre']],
            ServicioController::class.'@destroy' => ['catalogo', 'Eliminó el servicio «{dato}»', [Servicio::class, 'id', 'nombre']],
            Web\PanelNegocioController::class.'@guardarServicio' => ['catalogo', $guarda('servicio', 'Agregó el servicio «{dato}»', 'Editó el servicio «{dato}»')],
            Web\PanelNegocioController::class.'@disponibilidadServicio' => ['catalogo', 'Cambió si está disponible el servicio «{dato}»', [Servicio::class, 'servicio', 'nombre']],
            Web\PanelNegocioController::class.'@eliminarServicio' => ['catalogo', 'Eliminó el servicio «{dato}»', [Servicio::class, 'servicio', 'nombre']],
            CategoriaController::class.'@store' => ['catalogo', 'Agregó la sección «{dato}»'],
            CategoriaController::class.'@update' => ['catalogo', 'Editó la sección «{dato}»', [Categoria::class, 'id', 'nombre']],
            CategoriaController::class.'@destroy' => ['catalogo', 'Eliminó la sección «{dato}»', [Categoria::class, 'id', 'nombre']],
            ListaSaboresController::class.'@store' => ['catalogo', 'Agregó la lista de sabores «{dato}»'],
            ListaSaboresController::class.'@update' => ['catalogo', 'Editó la lista de sabores «{dato}»', [ListaSabores::class, 'id', 'nombre']],
            ListaSaboresController::class.'@disponible' => ['catalogo', $si('disponible', 'Marcó que hay del sabor «{dato}»', 'Marcó que se acabó el sabor «{dato}»')],
            ListaSaboresController::class.'@destroy' => ['catalogo', 'Eliminó la lista de sabores «{dato}»', [ListaSabores::class, 'id', 'nombre']],
            Web\PanelNegocioController::class.'@guardarSabores' => ['catalogo', $guarda('lista', 'Agregó la lista de sabores «{dato}»', 'Editó la lista de sabores «{dato}»')],
            Web\PanelNegocioController::class.'@eliminarSabores' => ['catalogo', 'Eliminó la lista de sabores «{dato}»', [ListaSabores::class, 'lista', 'nombre']],

            // --- Citas ---
            Api\CitaController::class.'@store' => ['citas', 'Pidió una cita de «{dato}»', fn (Request $r, Response $res) => Cita::find((int) self::json($res, 'cita.id')), 'servicio_nombre'],
            Api\CitaController::class.'@presencial' => ['citas', 'Agendó a un cliente una cita de «{dato}»', fn (Request $r, Response $res) => Cita::find((int) self::json($res, 'cita.id')), 'servicio_nombre'],
            Api\CitaController::class.'@cancelar' => $cita('Canceló su cita de «{dato}»'),
            Api\CitaController::class.'@reprogramar' => $cita('Cambió la hora de su cita de «{dato}»'),
            Api\CitaController::class.'@actualizar' => $estadoCita,
            Api\CitaController::class.'@llegada' => $cita('Marcó que llegó el cliente de la cita de «{dato}»'),
            Api\CitaController::class.'@reasignar' => $cita('Pasó a otra persona la cita de «{dato}»'),
            Web\PanelNegocioController::class.'@crearCita' => ['citas', 'Agendó a un cliente una cita de «{dato}»', fn (Request $r) => Cita::find((int) $r->attributes->get('cita_id')), 'servicio_nombre'],
            Web\PanelNegocioController::class.'@estadoCita' => $estadoCita,
            Web\PanelNegocioController::class.'@llegadaCita' => $cita('Marcó que llegó el cliente de la cita de «{dato}»'),
            Web\PanelNegocioController::class.'@reasignarCita' => $cita('Pasó a otra persona la cita de «{dato}»'),

            // --- Transporte (sin decir de dónde a dónde: es la ubicación de la persona) ---
            Api\ViajeController::class.'@store' => $viaje('Pidió un viaje'),
            Api\ViajeController::class.'@precio' => $viaje('Cambió el precio que ofrece por su viaje'),
            Api\ViajeController::class.'@aceptarOferta' => $viaje('Aceptó la oferta de un conductor'),
            Api\ViajeController::class.'@rechazarOferta' => $viaje('Rechazó la oferta de un conductor'),
            Api\ViajeController::class.'@cancelar' => $viaje('Canceló un viaje'),
            Api\ViajeController::class.'@calificar' => $viaje('Calificó un viaje'),
            Api\ViajeController::class.'@emergencia' => $viaje('Envió un aviso de emergencia en un viaje'),
            Api\ConductorController::class.'@guardar' => $viaje('Guardó sus datos de conductor'),
            Api\ConductorController::class.'@destroy' => $viaje('Dejó de ser conductor'),
            Api\ConductorController::class.'@enLinea' => ['transporte', $si('en_linea', 'Se puso en línea como conductor', 'Salió de línea como conductor')],
            Api\ConductorController::class.'@ofertar' => $viaje('Ofertó en la solicitud de un viaje'),
            Api\ConductorController::class.'@retirarOferta' => $viaje('Retiró su oferta de un viaje'),
            Api\ConductorController::class.'@llegue' => $viaje('Llegó a recoger a un pasajero'),
            Api\ConductorController::class.'@iniciar' => $viaje('Empezó un viaje'),
            Api\ConductorController::class.'@terminar' => $viaje('Terminó un viaje'),
            Api\ConductorController::class.'@tomarAgendado' => $viaje('Tomó un viaje pedido para más tarde'),
            Api\ConductorController::class.'@salirAgendado' => $viaje('Salió a recoger a un pasajero que pidió con tiempo'),
            Api\SalidaController::class.'@store' => ['transporte', 'Publicó un viaje programado a {dato}', fn (Request $r, Response $res) => Salida::find((int) self::json($res, 'salida.id')), 'destino'],
            Api\SalidaController::class.'@reservar' => $salida('Apartó cupos en el viaje programado'),
            Api\SalidaController::class.'@soltar' => $salida('Soltó sus cupos del viaje programado'),
            Api\SalidaController::class.'@cancelar' => $salida('Canceló el viaje programado'),
            Api\SalidaController::class.'@salir' => $salida('Empezó el viaje programado'),
            Api\SalidaController::class.'@terminar' => $salida('Terminó el viaje programado'),
            Api\SalidaController::class.'@calificar' => $salida('Calificó el viaje programado'),
            Api\SalidaController::class.'@pararSerie' => $viaje('Dejó de repetir un viaje programado'),
            Api\SalidaController::class.'@avisarme' => $viaje('Pidió que le avisen cuando salga un viaje programado'),
            Api\SalidaController::class.'@quitarAviso' => $viaje('Quitó un aviso de viajes programados'),

            // --- Propiedades, empleos y actividades ---
            Api\PropiedadController::class.'@store' => ['publicaciones', 'Publicó la propiedad «{dato}»'],
            Api\PropiedadController::class.'@update' => ['publicaciones', 'Editó la propiedad «{dato}»', [Propiedad::class, 'id', 'titulo']],
            // Las fotos suben una por una justo después de publicar o editar: no son otra acción.
            Api\PropiedadController::class.'@agregarFoto' => null,
            Api\PropiedadController::class.'@disponibilidad' => ['publicaciones', $si('disponible', 'Volvió a mostrar la propiedad «{dato}»', 'Marcó como no disponible la propiedad «{dato}»'), [Propiedad::class, 'id', 'titulo']],
            Api\PropiedadController::class.'@destroy' => ['publicaciones', 'Eliminó la propiedad «{dato}»', [Propiedad::class, 'id', 'titulo']],
            Api\ActividadController::class.'@store' => ['publicaciones', 'Publicó la actividad «{dato}»'],
            Api\ActividadController::class.'@update' => ['publicaciones', 'Editó la actividad «{dato}»', [Actividad::class, 'id', 'titulo']],
            Api\ActividadController::class.'@estado' => ['publicaciones', $si('activa', 'Volvió a mostrar la actividad «{dato}»', 'Ocultó la actividad «{dato}»'), [Actividad::class, 'id', 'titulo']],
            Api\ActividadController::class.'@destroy' => ['publicaciones', 'Eliminó la actividad «{dato}»', [Actividad::class, 'id', 'titulo']],
            Api\ActividadController::class.'@unirme' => ['publicaciones', 'Se unió a la actividad «{dato}»', [Actividad::class, 'id', 'titulo']],
            Api\ActividadController::class.'@salir' => ['publicaciones', 'Se salió de la actividad «{dato}»', [Actividad::class, 'id', 'titulo']],
            Api\EmpleoController::class.'@store' => ['publicaciones', 'Publicó la vacante «{dato}»'],
            Api\EmpleoController::class.'@update' => ['publicaciones', 'Editó la vacante «{dato}»', [Empleo::class, 'id', 'titulo']],
            Api\EmpleoController::class.'@estado' => ['publicaciones', $si('activa', 'Volvió a mostrar la vacante «{dato}»', 'Cerró la vacante «{dato}»'), [Empleo::class, 'id', 'titulo']],
            Api\EmpleoController::class.'@destroy' => ['publicaciones', 'Eliminó la vacante «{dato}»', [Empleo::class, 'id', 'titulo']],
            Api\EmpleoController::class.'@postular' => ['publicaciones', 'Se postuló a la vacante «{dato}»', [Empleo::class, 'id', 'titulo']],
            Api\EmpleoController::class.'@retirar' => ['publicaciones', 'Retiró su postulación a la vacante «{dato}»', [Empleo::class, 'id', 'titulo']],

            // --- Trabajadores ---
            Api\TrabajadorController::class.'@invitar' => ['equipo', 'Invitó a una persona a trabajar en el negocio'],
            Api\TrabajadorController::class.'@cancelarInvitacion' => ['equipo', 'Canceló una invitación a trabajar'],
            Api\TrabajadorController::class.'@actualizarPermisos' => ['equipo', 'Cambió los permisos de {dato}', [User::class, 'userId', 'name']],
            Api\TrabajadorController::class.'@quitarMiembro' => ['equipo', 'Quitó del negocio a {dato}', [User::class, 'userId', 'name']],
            Api\TrabajadorController::class.'@salir' => ['equipo', 'Dejó de trabajar en el negocio'],
            Api\InvitacionController::class.'@aceptar' => ['equipo', 'Aceptó la invitación a trabajar en el negocio', [InvitacionTrabajo::class, 'id', 'id']],
            Api\InvitacionController::class.'@rechazar' => ['equipo', 'Rechazó la invitación a trabajar en el negocio', [InvitacionTrabajo::class, 'id', 'id']],
            Api\TareaController::class.'@estado' => ['equipo', 'Actualizó la tarea «{dato}»', [TareaTrabajo::class, 'id', 'titulo']],
            Api\LlegadaController::class.'@llegada' => ['equipo', 'Marcó su llegada al trabajo'],
            Api\LlegadaController::class.'@conCodigo' => ['equipo', 'Marcó su llegada o salida con el código de la sede'],
            Api\LlegadaController::class.'@salida' => ['equipo', 'Marcó su salida del trabajo'],
            Api\LlegadaController::class.'@salidaOlvidada' => ['equipo', 'Anotó una salida que se le olvidó marcar'],
            Web\TrabajadoresController::class.'@invitar' => ['equipo', 'Invitó a una persona a trabajar en el negocio'],
            Web\TrabajadoresController::class.'@cancelarInvitacion' => ['equipo', 'Canceló una invitación a trabajar'],
            Web\TrabajadoresController::class.'@guardar' => ['equipo', 'Editó los datos de trabajo de {dato}', [User::class, 'miembro', 'name']],
            Web\TrabajadoresController::class.'@quitar' => ['equipo', 'Quitó del negocio a {dato}', [User::class, 'miembro', 'name']],
            Web\TrabajadoresController::class.'@crearTarea' => ['equipo', 'Creó la tarea «{dato}»'],
            Web\TrabajadoresController::class.'@guardarTarea' => ['equipo', 'Editó la tarea «{dato}»', [TareaTrabajo::class, 'tarea', 'titulo']],
            Web\TrabajadoresController::class.'@estadoTarea' => ['equipo', 'Actualizó la tarea «{dato}»', [TareaTrabajo::class, 'tarea', 'titulo']],
            Web\TrabajadoresController::class.'@eliminarTarea' => ['equipo', 'Eliminó la tarea «{dato}»', [TareaTrabajo::class, 'tarea', 'titulo']],
            Web\TrabajadoresController::class.'@corregirLlegada' => ['equipo', 'Corrigió la llegada de un trabajador'],
            Web\TrabajadoresController::class.'@avisoLlegadas' => ['equipo', 'Cambió el aviso de quién no ha llegado'],
            Web\TrabajadoresController::class.'@crearNovedad' => ['equipo', 'Anotó una novedad de un trabajador'],
            Web\TrabajadoresController::class.'@quitarNovedad' => ['equipo', 'Quitó una novedad de un trabajador'],
            Web\PantallaSedeController::class.'@abrir' => ['equipo', 'Abrió la pantalla de llegadas de una sede'],
            Web\PantallaSedeController::class.'@quitar' => ['equipo', 'Quitó la pantalla de llegadas de una sede'],
            Web\PantallaSedeController::class.'@pedirCodigo' => ['equipo', 'Cambió si se pide el código al llegar a la sede «{dato}»', [Sede::class, 'sede', 'nombre']],

            // --- Vitrina Gestión: inventario, producción, clientes y pedidos a la medida ---
            Web\InventarioController::class.'@guardar' => ['gestion', $guarda('articulo', 'Agregó al inventario «{dato}»', 'Editó en el inventario «{dato}»'), [InventarioArticulo::class, 'articulo', 'nombre']],
            Web\InventarioController::class.'@mover' => ['gestion', 'Cambió las existencias de «{dato}»', [InventarioArticulo::class, 'articulo', 'nombre']],
            Web\InventarioController::class.'@eliminar' => ['gestion', 'Eliminó del inventario «{dato}»', [InventarioArticulo::class, 'articulo', 'nombre']],
            Web\HerramientasController::class.'@agregar' => ['gestion', 'Agregó una herramienta de «{dato}»', [InventarioArticulo::class, 'articulo', 'nombre']],
            Web\HerramientasController::class.'@guardar' => ['gestion', 'Editó la herramienta {dato}', [Herramienta::class, 'herramienta', 'codigo']],
            Web\HerramientasController::class.'@estado' => ['gestion', 'Cambió el estado de la herramienta {dato}', [Herramienta::class, 'herramienta', 'codigo']],
            Web\HerramientasController::class.'@asignar' => ['gestion', 'Cambió el responsable de la herramienta {dato}', [Herramienta::class, 'herramienta', 'codigo']],
            Web\HerramientasController::class.'@mantenimiento' => ['gestion', 'Anotó un mantenimiento de la herramienta {dato}', [Herramienta::class, 'herramienta', 'codigo']],
            Web\HerramientasController::class.'@nota' => ['gestion', 'Escribió una nota de la herramienta {dato}', [Herramienta::class, 'herramienta', 'codigo']],
            Web\HerramientasController::class.'@borrarEvento' => ['gestion', 'Borró una anotación de la herramienta {dato}', [Herramienta::class, 'herramienta', 'codigo']],
            Api\ProduccionController::class.'@crear' => ['gestion', 'Creó la producción «{dato}»'],
            Api\ProduccionController::class.'@guardar' => ['gestion', 'Actualizó la producción «{dato}»', [Produccion::class, 'produccion', 'nombre']],
            Api\ProduccionController::class.'@cancelar' => ['gestion', 'Canceló la producción «{dato}»', [Produccion::class, 'produccion', 'nombre']],
            Web\ProduccionController::class.'@crear' => ['gestion', 'Creó la producción «{dato}»'],
            Web\ProduccionController::class.'@guardar' => ['gestion', 'Actualizó la producción «{dato}»', [Produccion::class, 'produccion', 'nombre']],
            Web\ProduccionController::class.'@cancelar' => ['gestion', 'Canceló la producción «{dato}»', [Produccion::class, 'produccion', 'nombre']],
            Web\ProduccionController::class.'@nombrar' => ['gestion', 'Completó los datos de la producción «{dato}»', [Produccion::class, 'produccion', 'nombre']],
            Web\ProduccionController::class.'@anular' => ['gestion', 'Anuló la producción «{dato}»', [Produccion::class, 'produccion', 'nombre']],
            Web\ModelosController::class.'@guardar' => ['gestion', $guarda('modelo', 'Agregó el modelo «{dato}»', 'Editó el modelo «{dato}»'), [ModeloProduccion::class, 'modelo', 'nombre']],
            Web\ModelosController::class.'@eliminar' => ['gestion', 'Eliminó el modelo «{dato}»', [ModeloProduccion::class, 'modelo', 'nombre']],
            Web\ClientesController::class.'@guardarNivel' => ['gestion', $guarda('nivel', 'Agregó el nivel de clientes «{dato}»', 'Editó el nivel de clientes «{dato}»'), [NivelCliente::class, 'nivel', 'nombre']],
            Web\ClientesController::class.'@borrarNivel' => ['gestion', 'Eliminó el nivel de clientes «{dato}»', [NivelCliente::class, 'nivel', 'nombre']],
            Web\ClientesController::class.'@asignar' => ['gestion', 'Cambió el nivel de un cliente'],
            Web\CotizacionesController::class.'@guardar' => ['gestion', $guarda('cotizacion', 'Creó la cotización «{dato}»', 'Editó la cotización «{dato}»'), [Cotizacion::class, 'cotizacion', 'titulo']],
            Web\CotizacionesController::class.'@estado' => ['gestion', 'Cambió el estado de la cotización «{dato}»', [Cotizacion::class, 'cotizacion', 'titulo']],
            Web\CotizacionesController::class.'@eliminar' => ['gestion', 'Eliminó la cotización «{dato}»', [Cotizacion::class, 'cotizacion', 'titulo']],
            Api\CotizacionClienteController::class.'@aprobar' => ['gestion', 'Aprobó la cotización «{dato}»', [Cotizacion::class, 'id', 'titulo']],
            Api\CotizacionClienteController::class.'@rechazar' => ['gestion', 'Rechazó la cotización «{dato}»', [Cotizacion::class, 'id', 'titulo']],
            Web\VisitasController::class.'@guardar' => ['gestion', $guarda('visita', 'Agendó la visita «{dato}»', 'Editó la visita «{dato}»'), [VisitaMedida::class, 'visita', 'titulo']],
            Web\VisitasController::class.'@anotar' => ['gestion', 'Anotó las medidas de la visita «{dato}»', [VisitaMedida::class, 'visita', 'titulo']],
            Web\VisitasController::class.'@estado' => ['gestion', 'Cambió el estado de la visita «{dato}»', [VisitaMedida::class, 'visita', 'titulo']],
            Web\VisitasController::class.'@cotizar' => ['gestion', 'Pasó a cotización la visita «{dato}»', [VisitaMedida::class, 'visita', 'titulo']],
            Web\TrabajosController::class.'@mover' => ['gestion', 'Cambió el estado del trabajo «{dato}»', [Cotizacion::class, 'trabajo', 'titulo']],
            Web\TrabajosController::class.'@planear' => ['gestion', 'Planeó el trabajo «{dato}»', [Cotizacion::class, 'trabajo', 'titulo']],
            Web\TrabajosController::class.'@produccion' => ['gestion', 'Mandó a producción el trabajo «{dato}»', [Cotizacion::class, 'trabajo', 'titulo']],
            Web\TrabajosController::class.'@garantia' => ['gestion', 'Cambió la garantía del trabajo «{dato}»', [Cotizacion::class, 'trabajo', 'titulo']],
            Web\GarantiasController::class.'@registrar' => ['gestion', 'Registró un reclamo de garantía'],
            Web\GarantiasController::class.'@guardar' => ['gestion', 'Editó un reclamo de garantía'],
            Web\GarantiasController::class.'@estado' => ['gestion', 'Cambió el estado de un reclamo de garantía'],

            // --- El administrador por la API (lo del panel web queda en «Registro de acciones») ---
            Api\AdminController::class.'@storeUsuario' => ['admin', 'Creó una cuenta'],
            Api\AdminController::class.'@updateRol' => $persona('Cambió el tipo de cuenta de'),
            Api\AdminController::class.'@suspender' => $persona('Suspendió la cuenta de'),
            Api\AdminController::class.'@reactivar' => $persona('Reactivó la cuenta de'),
            Api\AdminController::class.'@aprobarNegocio' => ['admin', 'Aprobó el negocio «{dato}»', [Negocio::class, 'negocio', 'nombre']],
            Api\AdminController::class.'@rechazarNegocio' => ['admin', 'Rechazó el negocio «{dato}»', [Negocio::class, 'negocio', 'nombre']],
            Api\AdminConductorController::class.'@aprobar' => ['admin', 'Aprobó a un conductor'],
            Api\AdminConductorController::class.'@rechazar' => ['admin', 'Rechazó a un conductor'],
            Api\AdminConductorController::class.'@documentosRevisados' => ['admin', 'Revisó los documentos de un conductor'],
            Api\PedidoReporteController::class.'@resolver' => ['admin', 'Resolvió un reporte'],
            Api\AdminPedidoController::class.'@cerrar' => $pedido('Cerró, como administrador, el pedido', 'admin'),
            Api\AjusteController::class.'@actualizar' => ['admin', 'Cambió los ajustes de la app'],
            Api\AdminCategoriaController::class.'@store' => ['admin', 'Agregó la categoría «{dato}»'],
            Api\AdminCategoriaController::class.'@update' => ['admin', 'Editó la categoría «{dato}»'],
            Api\AdminCategoriaController::class.'@destroy' => ['admin', 'Eliminó una categoría'],
            Api\BarrioController::class.'@aprobar' => ['admin', 'Aprobó un barrio'],
            Api\BarrioController::class.'@rechazar' => ['admin', 'Rechazó un barrio'],
            Api\AdminResenaController::class.'@ocultar' => ['admin', 'Ocultó una reseña'],
            Api\AdminResenaController::class.'@restaurar' => ['admin', 'Restauró una reseña'],
            Api\AdminResenaController::class.'@descartarReportes' => ['admin', 'Descartó los reportes de una reseña'],
            Api\AdminReputacionController::class.'@anular' => ['admin', 'Anuló un evento de reputación'],
            Api\AdminReputacionController::class.'@levantarVeto' => ['admin', 'Levantó una suspensión por reputación'],
            Api\AdminReputacionController::class.'@suspender' => ['admin', 'Suspendió por reputación'],
        ];
    }
}
