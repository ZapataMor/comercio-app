<?php

namespace App\Support;

use App\Events\CambioEnVivo;
use App\Http\Controllers\Api;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\CategoriaController;
use App\Http\Controllers\ListaSaboresController;
use App\Http\Controllers\NegocioController;
use App\Http\Controllers\ProductoController;
use App\Http\Controllers\ServicioController;
use App\Http\Controllers\Web;
use App\Models\Actividad;
use App\Models\Cita;
use App\Models\Conductor;
use App\Models\Cotizacion;
use App\Models\Empleo;
use App\Models\InvitacionTrabajo;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\PedidoReporte;
use App\Models\RegistroDomiciliario;
use App\Models\ReputacionEvento;
use App\Models\Resena;
use App\Models\Solicitud;
use App\Models\TareaTrabajo;
use App\Models\User;
use App\Models\Salida;
use App\Models\Viaje;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Cambios en tiempo real: cuando alguien hace algo, los demás dispositivos lo
 * ven al instante (WebSockets con Laravel Reverb).
 *
 * El aviso solo dice QUÉ cambió (el «tema») y de quién; la app vuelve a pedir
 * a la API lo que tenga en pantalla. Canales:
 *  - catalogo            público: negocios, productos, reseñas, tarifa, barrios, propiedades,
 *                        actividades, empleos.
 *  - usuario.{id}        privado: mis pedidos, citas, invitaciones, perfil, negocios.
 *  - negocio.{id}        privado, del equipo: pedidos, citas, equipo, catálogo e
 *                        inventario (este último solo lo escucha el panel web).
 *  - domiciliarios       privado: pedidos disponibles para tomar.
 *  - conductores         privado: solicitudes de viaje (Transporte) para ofertar.
 *  - admin               privado: todo lo que ven los paneles del administrador.
 *
 * Los avisos se juntan durante la petición (o el comando) y salen al final,
 * sin repetidos y solo si la transacción se confirmó. Si Reverb no está
 * corriendo no pasa nada grave: la app sigue con su refresco de respaldo.
 *
 * Qué acción avisa a quién está en self::acciones(): cada ruta que cambia
 * datos tiene ahí su entrada (lo exige un test).
 */
class EnVivo
{
    public const CATALOGO = 'catalogo';

    public const ADMIN = 'admin';

    public const DOMICILIARIOS = 'domiciliarios';

    public const CONDUCTORES = 'conductores';

    /** @var array<string, array{0: list<string>, 1: string, 2: array}> */
    private static array $pendientes = [];

    private static bool $alTerminar = false;

    private static bool $avisoFallo = false;

    /**
     * Tras un fallo (Reverb caído) no se vuelve a intentar durante este rato:
     * cada intento espera hasta que se agota la conexión, y en local (`php
     * artisan serve`) la respuesta no sale hasta que terminan los avisos.
     */
    public const SEGUNDOS_CAIDO = 30;

    private const CLAVE_CAIDO = 'en-vivo:caido';

    public static function usuario(?int $id): ?string
    {
        return $id ? "usuario.{$id}" : null;
    }

    public static function negocio(?int $id): ?string
    {
        return $id ? "negocio.{$id}" : null;
    }

    /** Deja un aviso listo para salir al final de la petición. */
    public static function avisar(array|string|null $canales, string $tema, array $datos = []): void
    {
        $canales = array_values(array_unique(array_filter((array) $canales)));
        if (! $canales) {
            return;
        }

        // Dentro de una transacción espera a que se confirme (si se revierte, no avisa).
        DB::afterCommit(function () use ($canales, $tema, $datos) {
            sort($canales);
            self::$pendientes[$tema.'|'.implode(',', $canales).'|'.json_encode($datos)] = [$canales, $tema, $datos];

            if (! self::$alTerminar) {
                self::$alTerminar = true;
                app()->terminating(fn () => self::enviar());
            }
        });
    }

    /** Emite lo pendiente. Lo llama Laravel al terminar; los tests, a mano. */
    public static function enviar(): void
    {
        $pendientes = self::$pendientes;
        self::$pendientes = [];
        self::$alTerminar = false;

        // Reverb falló hace poco: la app y la web refrescan solas mientras tanto.
        if (! $pendientes || Cache::has(self::CLAVE_CAIDO)) {
            return;
        }

        foreach ($pendientes as [$canales, $tema, $datos]) {
            try {
                event(new CambioEnVivo($canales, $tema, $datos));
            } catch (Throwable $e) {
                // Sin Reverb la app sigue funcionando (refresca cada cierto tiempo).
                Cache::put(self::CLAVE_CAIDO, true, self::SEGUNDOS_CAIDO);
                if (! self::$avisoFallo) {
                    self::$avisoFallo = true;
                    Log::warning('No se pudo emitir un cambio en vivo (¿está corriendo reverb:start?): '.$e->getMessage());
                }

                return;
            }
        }
    }

    /** Lo que quedó pendiente (para los tests). */
    public static function pendientes(): array
    {
        return array_values(self::$pendientes);
    }

    public static function olvidar(): void
    {
        self::$pendientes = [];
        self::$alTerminar = false;
    }

    // ------------------------------------------------------------------
    // Avisos por tipo de dato
    // ------------------------------------------------------------------

    /** Un pedido cambió: cliente, equipo del negocio, domiciliario, admins y, si se puede tomar, domiciliarios. */
    public static function pedido(Pedido|int|null $pedido): void
    {
        $pedido = $pedido instanceof Pedido ? $pedido : ($pedido ? Pedido::find($pedido) : null);
        if (! $pedido) {
            return;
        }

        $datos = ['id' => $pedido->id, 'negocio_id' => $pedido->negocio_id];
        self::avisar([
            self::usuario($pedido->user_id),
            self::negocio($pedido->negocio_id),
            self::usuario($pedido->domiciliario_id),
            self::ADMIN,
        ], 'pedidos', $datos);

        // Lista de pedidos para tomar: cambia cuando uno queda listo sin
        // domiciliario, cuando alguien lo toma o cuando se cancela.
        $sinAsignar = ! $pedido->domiciliario_id && ! in_array($pedido->estado, ['pendiente', 'aceptado'], true);
        if ($sinAsignar || $pedido->estado === 'tomado') {
            self::avisar(self::DOMICILIARIOS, 'disponibles', $datos);
        }
    }

    /** Una cita cambió: cliente, profesional, equipo y la disponibilidad pública. */
    public static function cita(Cita|int|null $cita): void
    {
        $cita = $cita instanceof Cita ? $cita : ($cita ? Cita::find($cita) : null);
        if (! $cita) {
            return;
        }

        $datos = ['id' => $cita->id, 'negocio_id' => $cita->negocio_id];
        self::avisar([
            self::usuario($cita->cliente_id),
            self::usuario($cita->profesional_id),
            self::negocio($cita->negocio_id),
            self::ADMIN,
        ], 'citas', $datos);
        // Los demás clientes que miran la agenda ven el horario ocupado o libre.
        self::avisar(self::CATALOGO, 'agenda', ['negocio_id' => $cita->negocio_id]);
    }

    /** Los datos o el estado (abierto/cerrado) de un negocio cambiaron. */
    public static function datosNegocio(?int $negocioId): void
    {
        $datos = $negocioId ? ['negocio_id' => $negocioId] : [];
        self::avisar([self::CATALOGO, self::negocio($negocioId), self::ADMIN], 'negocio', $datos);
    }

    /** Productos, servicios o categorías de un negocio. */
    public static function catalogo(?int $negocioId): void
    {
        self::avisar([self::CATALOGO, self::negocio($negocioId)], 'catalogo', ['negocio_id' => $negocioId]);
    }

    /** Alguien publicó, cambió u ocultó una propiedad: el listado, el mapa y sus «Mis propiedades». */
    public static function propiedades(?int $userId): void
    {
        self::avisar([self::CATALOGO, self::usuario($userId)], 'propiedades');
    }

    /** Alguien publicó, cambió o se unió a una actividad: el listado, el detalle y sus «Mis actividades». */
    public static function actividades(?int $userId): void
    {
        self::avisar([self::CATALOGO, self::usuario($userId)], 'actividades');
    }

    /**
     * Un viaje de Transporte cambió: su pasajero, su conductor, quienes le
     * ofertaron y los conductores (la lista de solicitudes cercanas).
     */
    public static function viaje(Viaje|int|null $viaje): void
    {
        $viaje = $viaje instanceof Viaje ? $viaje : ($viaje ? Viaje::find($viaje) : null);
        if (! $viaje) {
            return;
        }
        $ofertantes = $viaje->ofertas()->pluck('conductor_id')->map(fn ($id) => self::usuario((int) $id))->all();
        self::avisar([self::usuario($viaje->pasajero_id), self::usuario($viaje->conductor_id), ...$ofertantes, self::CONDUCTORES], 'viajes', ['id' => $viaje->id]);
    }

    /**
     * Un viaje programado cambió (cupos, salió, se canceló): su conductor,
     * quienes apartaron alguna vez y quien está mirando la lista.
     */
    public static function salida(?int $id): void
    {
        $salida = $id ? Salida::with('reservas')->find($id) : null;
        if ($salida) {
            self::avisar([self::CATALOGO, ...$salida->reservas->pluck('pasajero_id')->push($salida->conductor_id)->map(fn ($u) => self::usuario((int) $u))->all()], 'salidas', ['id' => $salida->id]);
        }
    }

    /**
     * Una consulta abierta cambió (nueva, oferta, elegida, cerrada): quien la
     * hizo y los negocios a los que les llegó (su bandeja y su Inicio).
     */
    public static function solicitud(Solicitud|int|null $solicitud): void
    {
        $solicitud = $solicitud instanceof Solicitud ? $solicitud : ($solicitud ? Solicitud::find($solicitud) : null);
        if (! $solicitud) {
            return;
        }
        $negocios = $solicitud->destinos()->pluck('negocio_id')->map(fn ($id) => self::negocio((int) $id))->all();
        self::avisar([self::usuario($solicitud->user_id), ...$negocios], 'solicitudes', ['id' => $solicitud->id]);
    }

    /** Alguien publicó, cambió o se postuló a una vacante: el listado, el detalle y sus «Mis vacantes». */
    public static function empleos(?int $userId): void
    {
        self::avisar([self::CATALOGO, self::usuario($userId)], 'empleos');
    }

    /** Miembros, permisos o invitaciones de un negocio; y la lista de negocios de cada afectado. */
    public static function equipo(?int $negocioId, array $usuarios = []): void
    {
        self::avisar(self::negocio($negocioId), 'equipo', ['negocio_id' => $negocioId]);
        foreach (array_unique(array_filter($usuarios)) as $id) {
            self::avisar(self::usuario($id), 'negocios', ['negocio_id' => $negocioId]);
        }
    }

    /** Tareas asignadas: le llega a cada trabajador (su Inicio) y al equipo. */
    public static function tareas(?int $negocioId, array $usuarios = []): void
    {
        self::avisar(self::negocio($negocioId), 'tareas', ['negocio_id' => $negocioId]);
        foreach (array_unique(array_filter($usuarios)) as $id) {
            self::avisar(self::usuario($id), 'tareas', ['negocio_id' => $negocioId]);
        }
    }

    /**
     * Materiales, herramientas, producción o modelos: solo el panel web los
     * muestra (las listas de Inventario y producción se refrescan solas).
     */
    public static function inventario(?int $negocioId): void
    {
        self::avisar(self::negocio($negocioId), 'inventario', ['negocio_id' => $negocioId]);
    }

    /** Pedidos a la medida (visitas, cotizaciones y trabajos): solo los ve el equipo del negocio. */
    public static function medida(?int $negocioId): void
    {
        self::avisar(self::negocio($negocioId), 'medida', ['negocio_id' => $negocioId]);
    }

    public static function resenas(?int $negocioId): void
    {
        self::avisar([self::CATALOGO, self::negocio($negocioId), self::ADMIN], 'resenas', ['negocio_id' => $negocioId]);
    }

    /** Roles, datos, turno o suspensión de una persona. */
    public static function perfil(?int $userId): void
    {
        self::avisar([self::usuario($userId), self::ADMIN], 'perfil', ['id' => $userId]);
    }

    public static function reputacion(string $tipo, ?int $id): void
    {
        $canal = $tipo === Reputacion::NEGOCIO ? self::negocio($id) : self::usuario($id);
        self::avisar([$canal, self::ADMIN], 'reputacion', ['tipo' => $tipo, 'id' => $id]);
        if ($tipo === Reputacion::NEGOCIO) {
            // Un negocio vetado deja de verse en el catálogo (y vuelve al levantarlo).
            self::datosNegocio($id);
        }
    }

    /** Ids de los miembros activos de un negocio (antes de que algo los cambie). */
    private static function miembros(?int $negocioId): array
    {
        return $negocioId ? DB::table('negocio_user')->where('negocio_id', $negocioId)->where('activo', true)->pluck('user_id')->all() : [];
    }

    /** Ids de los negocios donde la persona es miembro activo. */
    private static function negociosDe(?int $userId): array
    {
        return $userId ? DB::table('negocio_user')->where('user_id', $userId)->where('activo', true)->pluck('negocio_id')->all() : [];
    }

    // ------------------------------------------------------------------
    // Qué avisa cada ruta (lo aplica el middleware AvisarEnVivo)
    // ------------------------------------------------------------------

    /**
     * Acción del controlador => qué avisar si respondió bien.
     * `despues` recibe la petición, la respuesta y lo que devolvió `antes`
     * (para los datos que la acción borra, como los miembros de un negocio).
     *
     * @return array<string, array{despues: Closure, antes?: Closure}|null>
     */
    public static function acciones(): array
    {
        $id = fn (Request $r) => (int) $r->route('id');
        $negocioRuta = function (Request $r): ?int {
            $negocio = $r->route('negocio');

            return $negocio instanceof Negocio ? $negocio->id : ($negocio ? (int) $negocio : null);
        };
        $yo = fn (Request $r) => ($r->user() ?? $r->user('sanctum'))?->id;
        $json = fn (Response $res, string ...$claves) => data_get(json_decode((string) $res->getContent(), true), implode('.', $claves));
        $pedido = ['despues' => fn (Request $r) => self::pedido($id($r))];
        $viaje = ['despues' => fn (Request $r) => self::viaje($id($r))];
        $salida = ['despues' => fn (Request $r) => self::salida($id($r))];
        // Web: el negocio que se mira; app: el de la ruta.
        $medida = ['despues' => fn (Request $r) => self::medida($r->attributes->get('negocio_web')?->id)];
        $inventario = ['despues' => fn (Request $r) => self::inventario($r->attributes->get('negocio_web')?->id ?? $negocioRuta($r))];
        // Terminar una producción de un trabajo a la medida lo deja listo: avisa también a esa página.
        $produccionYMedida = ['despues' => function (Request $r) use ($negocioRuta) {
            $negocioId = $r->attributes->get('negocio_web')?->id ?? $negocioRuta($r);
            self::inventario($negocioId);
            self::medida($negocioId);
        }];

        return [
            // --- Sesión, dispositivos y lectura: no cambian lo que ven otros ---
            AuthController::class.'@login' => null,
            AuthController::class.'@confirmarCodigo' => null,
            AuthController::class.'@logout' => null,
            Api\ClaveController::class.'@comprobar' => null,
            Api\GoogleController::class.'@restablecerClave' => null,
            Api\DeviceTokenController::class.'@store' => null,
            Api\DeviceTokenController::class.'@destroy' => null,
            // Bloquear domiciliarios: el bloqueado nunca se entera.
            Api\BloqueoDomiciliarioController::class.'@store' => null,
            Api\BloqueoDomiciliarioController::class.'@destroy' => null,
            Api\RecuperarClaveController::class.'@enviarCodigo' => null,
            Api\RecuperarClaveController::class.'@restablecer' => null,
            Api\TelefonoController::class.'@codigoRegistro' => null,
            Api\TelefonoController::class.'@verificarRegistro' => null,
            Api\TelefonoController::class.'@codigoPerfil' => null,
            Api\TrabajadorController::class.'@resolverCodigo' => null,
            // El carrito vive en el teléfono; esto solo recalcula precios.
            Api\CarritoController::class.'@actualizar' => null,
            // «Cómo llegar»: solo calcula la ruta (va por POST para no dejar la posición en los logs).
            Api\RutaController::class => null,
            // Visita a la tienda: «Mi tienda» pide el conteo al abrirse; avisar con
            // cada cliente que entra solo haría ruido en el canal del negocio.
            Api\VisitaNegocioController::class.'@registrar' => null,
            Web\AuthWebController::class.'@login' => null,
            Web\AuthWebController::class.'@logout' => null,
            // Vitrina Gestión (ADR-005): la app todavía no muestra nada de esto en
            // vivo; la opción «Entrar a la web» se consulta al abrir la pantalla.
            Web\AccesoWebController::class.'@salir' => null,
            Web\AccesoWebController::class.'@celular' => null,
            Web\AccesoWebController::class.'@codigoCelular' => null,
            Web\AccesoWebController::class.'@google' => null,
            Web\AccesoWebController::class.'@claveGoogle' => null,
            Web\AccesoWebController::class.'@cancelar' => null,
            Api\AccesoWebController::class.'@consultar' => null,
            Api\AccesoWebController::class.'@aprobar' => null,
            Api\AccesoWebController::class.'@cerrar' => null,
            Api\AccesoWebController::class.'@cerrarTodas' => null,
            Web\GestionAdminController::class.'@panel' => null,
            Web\GestionAdminController::class.'@modulos' => null,
            Web\GestionAdminController::class.'@plantilla' => null,
            Web\GestionAdminController::class.'@cerrarAcceso' => null,
            Web\GestionAdminController::class.'@guardarPlantilla' => null,
            Web\PanelNegocioController::class.'@cambiar' => null,
            Web\TrabajadoresController::class.'@resolverCodigo' => null,
            Web\TrabajadoresController::class.'@invitar' => ['despues' => function (Request $r) {
                $negocioId = $r->attributes->get('negocio_web')?->id;
                self::equipo($negocioId);
                self::avisar(self::usuario(InvitacionTrabajo::where('negocio_id', $negocioId)->latest('id')->value('user_id')), 'invitaciones');
            }],
            Web\TrabajadoresController::class.'@cancelarInvitacion' => [
                'antes' => fn (Request $r) => InvitacionTrabajo::whereKey((int) $r->route('invitacion'))->value('user_id'),
                'despues' => function (Request $r, Response $res, ?int $invitado) {
                    self::equipo($r->attributes->get('negocio_web')?->id);
                    self::avisar(self::usuario($invitado), 'invitaciones');
                },
            ],
            Web\TrabajadoresController::class.'@guardar' => ['despues' => fn (Request $r) => self::equipo($r->attributes->get('negocio_web')?->id, [(int) $r->route('miembro')])],
            Web\TrabajadoresController::class.'@quitar' => ['despues' => fn (Request $r) => self::equipo($r->attributes->get('negocio_web')?->id, [(int) $r->route('miembro')])],
            // «Mis tareas» del Inicio de la app: al trabajador (y al anterior, si se reasignó).
            Web\TrabajadoresController::class.'@crearTarea' => ['despues' => fn (Request $r) => self::tareas($r->attributes->get('negocio_web')?->id, [(int) $r->input('user_id')])],
            Web\TrabajadoresController::class.'@guardarTarea' => [
                'antes' => fn (Request $r) => TareaTrabajo::whereKey((int) $r->route('tarea'))->value('user_id'),
                'despues' => fn (Request $r, Response $res, ?int $antes) => self::tareas($r->attributes->get('negocio_web')?->id, [$antes, (int) $r->input('user_id')]),
            ],
            Web\TrabajadoresController::class.'@estadoTarea' => ['despues' => fn (Request $r) => self::tareas($r->attributes->get('negocio_web')?->id, [TareaTrabajo::whereKey((int) $r->route('tarea'))->value('user_id')])],
            Web\TrabajadoresController::class.'@eliminarTarea' => [
                'antes' => fn (Request $r) => TareaTrabajo::whereKey((int) $r->route('tarea'))->value('user_id'),
                'despues' => fn (Request $r, Response $res, ?int $antes) => self::tareas($r->attributes->get('negocio_web')?->id, [$antes]),
            ],
            Api\TareaController::class.'@index' => null,
            // Producción en la app: no cambia el catálogo (eso pasa al publicar en la web),
            // pero sí lo que el panel web muestra en Inventario y producción.
            Api\ProduccionController::class.'@index' => null,
            Api\ProduccionController::class.'@crear' => $inventario,
            Api\ProduccionController::class.'@guardar' => $produccionYMedida,
            Api\ProduccionController::class.'@cancelar' => $inventario,
            Api\TareaController::class.'@estado' => ['despues' => fn (Request $r) => self::tareas($negocioRuta($r), [$yo($r)])],
            // Mi llegada: solo la ve quien marca; el tablero de la web se lee al abrir la pestaña.
            Api\LlegadaController::class.'@llegada' => null,
            Api\LlegadaController::class.'@salida' => null,
            Api\LlegadaController::class.'@salidaOlvidada' => null,
            Api\LlegadaController::class.'@conCodigo' => null,
            Web\TrabajadoresController::class.'@corregirLlegada' => null,
            Web\TrabajadoresController::class.'@crearNovedad' => null,
            Web\TrabajadoresController::class.'@avisoLlegadas' => null,
            Web\PantallaSedeController::class.'@abrir' => null,
            Web\PantallaSedeController::class.'@quitar' => null,
            Web\PantallaSedeController::class.'@pedirCodigo' => null,
            // Clientes preferenciales: el cliente lo ve la próxima vez que abre la tienda.
            Web\ClientesController::class.'@guardarNivel' => null,
            Web\ClientesController::class.'@borrarNivel' => null,
            Web\ClientesController::class.'@asignar' => null,
            Web\TrabajadoresController::class.'@quitarNovedad' => null,
            Web\PanelNegocioController::class.'@guardarSede' => null,
            // Materiales, herramientas (con su hoja de vida), producción y modelos: la
            // app no los muestra; el panel web refresca sus listas en las demás pestañas.
            Web\InventarioController::class.'@guardar' => $inventario,
            Web\InventarioController::class.'@mover' => $inventario,
            Web\InventarioController::class.'@eliminar' => $inventario,
            Web\HerramientasController::class.'@agregar' => $inventario,
            Web\HerramientasController::class.'@guardar' => $inventario,
            Web\HerramientasController::class.'@estado' => $inventario,
            Web\HerramientasController::class.'@asignar' => $inventario,
            Web\HerramientasController::class.'@mantenimiento' => $inventario,
            Web\HerramientasController::class.'@nota' => $inventario,
            Web\HerramientasController::class.'@borrarEvento' => $inventario,
            Web\ProduccionController::class.'@crear' => $inventario,
            Web\ProduccionController::class.'@guardar' => $produccionYMedida,
            Web\ProduccionController::class.'@cancelar' => $inventario,
            // Publicar (o anular algo publicado) cambia también las unidades del catálogo.
            Web\ProduccionController::class.'@nombrar' => ['despues' => function (Request $r) {
                self::catalogo($r->attributes->get('negocio_web')?->id);
                self::inventario($r->attributes->get('negocio_web')?->id);
            }],
            Web\ProduccionController::class.'@anular' => ['despues' => function (Request $r) {
                self::catalogo($r->attributes->get('negocio_web')?->id);
                self::inventario($r->attributes->get('negocio_web')?->id);
            }],
            Web\ModelosController::class.'@guardar' => $inventario,
            Web\ModelosController::class.'@eliminar' => $inventario,
            // Pedidos a la medida: las cotizaciones.
            Web\CotizacionesController::class.'@guardar' => $medida,
            Web\CotizacionesController::class.'@estado' => $medida,
            Web\CotizacionesController::class.'@eliminar' => $medida,
            Web\VisitasController::class.'@guardar' => $medida,
            Web\VisitasController::class.'@anotar' => $medida,
            Web\VisitasController::class.'@estado' => $medida,
            Web\VisitasController::class.'@cotizar' => $medida,
            Web\GarantiasController::class.'@registrar' => $medida,
            Web\GarantiasController::class.'@guardar' => $medida,
            Web\GarantiasController::class.'@estado' => $medida,
            Web\TrabajosController::class.'@garantia' => $medida,
            Web\TrabajosController::class.'@mover' => $medida,
            Web\TrabajosController::class.'@planear' => $medida,
            Web\TrabajosController::class.'@produccion' => $produccionYMedida,
            // La autorización del canal en vivo del panel web no cambia nada.
            Web\EnVivoWebController::class.'@autorizar' => null,
            Web\EnVivoWebController::class.'@autorizarAdmin' => null,
            // Lo que se cambia en el panel web lo ven al instante la app y las demás pestañas.
            Web\PanelNegocioController::class.'@guardarTienda' => ['despues' => fn (Request $r) => self::datosNegocio($r->attributes->get('negocio_web')?->id)],
            Web\PanelNegocioController::class.'@guardarCuenta' => null,
            Web\PanelNegocioController::class.'@eliminarCuenta' => null,
            Web\PanelNegocioController::class.'@guardarProducto' => ['despues' => fn (Request $r) => self::catalogo($r->attributes->get('negocio_web')?->id)],
            Web\PanelNegocioController::class.'@disponibilidadProducto' => ['despues' => fn (Request $r) => self::catalogo($r->attributes->get('negocio_web')?->id)],
            Web\PanelNegocioController::class.'@eliminarProducto' => ['despues' => fn (Request $r) => self::catalogo($r->attributes->get('negocio_web')?->id)],
            Web\PanelNegocioController::class.'@guardarSabores' => ['despues' => fn (Request $r) => self::catalogo($r->attributes->get('negocio_web')?->id)],
            Web\PanelNegocioController::class.'@eliminarSabores' => ['despues' => fn (Request $r) => self::catalogo($r->attributes->get('negocio_web')?->id)],
            Web\PanelNegocioController::class.'@guardarServicio' => ['despues' => fn (Request $r) => self::catalogo($r->attributes->get('negocio_web')?->id)],
            Web\PanelNegocioController::class.'@disponibilidadServicio' => ['despues' => fn (Request $r) => self::catalogo($r->attributes->get('negocio_web')?->id)],
            Web\PanelNegocioController::class.'@eliminarServicio' => ['despues' => fn (Request $r) => self::catalogo($r->attributes->get('negocio_web')?->id)],
            Web\PanelNegocioController::class.'@responderResena' => ['despues' => fn (Request $r) => self::resenas($r->attributes->get('negocio_web')?->id)],
            // La agenda web usa las reglas de Api\CitaController; avisa igual que la app.
            Web\PanelNegocioController::class.'@crearCita' => ['despues' => fn (Request $r) => self::cita((int) $r->attributes->get('cita_id'))],
            Web\PanelNegocioController::class.'@estadoCita' => ['despues' => fn (Request $r) => self::cita($id($r))],
            Web\PanelNegocioController::class.'@llegadaCita' => ['despues' => fn (Request $r) => self::cita($id($r))],
            Web\PanelNegocioController::class.'@reasignarCita' => ['despues' => fn (Request $r) => self::cita($id($r))],

            // --- Cuenta y perfil ---
            AuthController::class.'@register' => ['despues' => fn () => self::avisar(self::ADMIN, 'usuarios')],
            // Entrar con Google: solo la cuenta nueva (201) cambia la lista del admin.
            Api\GoogleController::class.'@entrar' => ['despues' => function (Request $r, Response $res) {
                if ($res->getStatusCode() === 201) {
                    self::avisar(self::ADMIN, 'usuarios');
                }
            }],
            Api\GoogleController::class.'@conectar' => ['despues' => fn (Request $r) => self::perfil($yo($r))],
            // La clave nueva llega a sus otros teléfonos (dejan de pedir crearla).
            Api\ClaveController::class.'@guardar' => ['despues' => fn (Request $r) => self::perfil($yo($r))],
            Api\GoogleController::class.'@desconectar' => ['despues' => fn (Request $r) => self::perfil($yo($r))],
            AuthController::class.'@actualizarPerfil' => ['despues' => fn (Request $r) => self::perfil($yo($r))],
            Api\RegistroDomiciliarioController::class.'@guardar' => ['despues' => fn (Request $r) => self::perfil($yo($r))],
            // Verificar el celular cambia el número que ven negocios y domiciliarios.
            Api\TelefonoController::class.'@verificarPerfil' => ['despues' => fn (Request $r) => self::perfil($yo($r))],
            AuthController::class.'@dejarDeSerDomiciliario' => ['despues' => fn (Request $r) => self::perfil($yo($r))],
            Api\ClienteDireccionController::class.'@principal' => ['despues' => function (Request $r) use ($yo) {
                self::avisar(self::usuario($yo($r)), 'direcciones');
                self::perfil($yo($r));
            }],
            Api\ClienteDireccionController::class.'@destroy' => ['despues' => function (Request $r) use ($yo) {
                self::avisar(self::usuario($yo($r)), 'direcciones');
                self::perfil($yo($r));
            }],
            Api\ClienteDireccionController::class.'@store' => ['despues' => function (Request $r) use ($yo) {
                self::avisar(self::usuario($yo($r)), 'direcciones');
                self::avisar(self::ADMIN, 'barrios');
            }],
            Api\ClienteDireccionController::class.'@update' => ['despues' => function (Request $r) use ($yo) {
                self::avisar(self::usuario($yo($r)), 'direcciones');
                self::avisar(self::ADMIN, 'barrios');
            }],
            Api\CuentaController::class.'@destroy' => [
                'antes' => fn (Request $r) => self::negociosDe($yo($r)),
                'despues' => function (Request $r, Response $res, array $negocios) {
                    self::avisar(self::ADMIN, 'usuarios');
                    // Sus propiedades, actividades y vacantes dejan de publicarse.
                    self::avisar(self::CATALOGO, 'propiedades');
                    self::avisar(self::CATALOGO, 'actividades');
                    self::avisar(self::CATALOGO, 'empleos');
                    foreach ($negocios ?: [null] as $negocioId) {
                        self::datosNegocio($negocioId);
                    }
                },
            ],
            Web\PublicoController::class.'@eliminarCuenta' => ['despues' => function () {
                self::avisar(self::ADMIN, 'usuarios');
                self::datosNegocio(null);
            }],

            // --- Mis negocios: datos, estado (abierto/cerrado), equipo ---
            NegocioController::class.'@store' => ['despues' => function (Request $r, Response $res) use ($yo, $json) {
                self::datosNegocio($json($res, 'negocio', 'id'));
                self::avisar(self::usuario($yo($r)), 'negocios');
            }],
            NegocioController::class.'@update' => ['despues' => fn (Request $r) => self::datosNegocio($negocioRuta($r))],
            NegocioController::class.'@confirmarCierre' => ['despues' => fn (Request $r) => self::datosNegocio($negocioRuta($r))],
            NegocioController::class.'@pedirRevision' => ['despues' => fn (Request $r) => self::datosNegocio($negocioRuta($r))],
            NegocioController::class.'@desactivacion' => [
                'antes' => fn (Request $r) => self::miembros($negocioRuta($r)),
                'despues' => function (Request $r, Response $res, array $miembros) use ($negocioRuta) {
                    self::datosNegocio($negocioRuta($r));
                    self::equipo($negocioRuta($r), $miembros);
                },
            ],
            NegocioController::class.'@destroy' => [
                'antes' => fn (Request $r) => self::miembros($negocioRuta($r)),
                'despues' => function (Request $r, Response $res, array $miembros) use ($negocioRuta) {
                    self::datosNegocio($negocioRuta($r));
                    self::equipo($negocioRuta($r), $miembros);
                },
            ],
            Api\TrabajadorController::class.'@invitar' => ['despues' => function (Request $r) use ($negocioRuta) {
                $invitado = InvitacionTrabajo::where('negocio_id', $negocioRuta($r))->latest('id')->value('user_id');
                self::equipo($negocioRuta($r));
                self::avisar(self::usuario($invitado), 'invitaciones');
            }],
            Api\TrabajadorController::class.'@cancelarInvitacion' => [
                'antes' => fn (Request $r) => InvitacionTrabajo::whereKey($id($r))->value('user_id'),
                'despues' => function (Request $r, Response $res, ?int $invitado) use ($negocioRuta) {
                    self::equipo($negocioRuta($r));
                    self::avisar(self::usuario($invitado), 'invitaciones');
                },
            ],
            Api\TrabajadorController::class.'@actualizarPermisos' => ['despues' => fn (Request $r) => self::equipo($negocioRuta($r), [(int) $r->route('userId')])],
            Api\TrabajadorController::class.'@quitarMiembro' => ['despues' => fn (Request $r) => self::equipo($negocioRuta($r), [(int) $r->route('userId')])],
            Api\TrabajadorController::class.'@salir' => ['despues' => fn (Request $r) => self::equipo($negocioRuta($r), [$yo($r)])],
            Api\InvitacionController::class.'@aceptar' => ['despues' => function (Request $r) use ($id, $yo) {
                $negocioId = InvitacionTrabajo::whereKey($id($r))->value('negocio_id');
                self::equipo($negocioId, [$yo($r)]);
                self::avisar(self::usuario($yo($r)), 'invitaciones');
            }],
            Api\InvitacionController::class.'@rechazar' => ['despues' => function (Request $r) use ($id, $yo) {
                self::equipo(InvitacionTrabajo::whereKey($id($r))->value('negocio_id'));
                self::avisar(self::usuario($yo($r)), 'invitaciones');
            }],

            // --- Catálogo del negocio ---
            ProductoController::class.'@store' => ['despues' => fn (Request $r) => self::catalogo($negocioRuta($r))],
            ProductoController::class.'@update' => ['despues' => fn (Request $r) => self::catalogo($negocioRuta($r))],
            ProductoController::class.'@destroy' => ['despues' => fn (Request $r) => self::catalogo($negocioRuta($r))],
            ServicioController::class.'@store' => ['despues' => fn (Request $r) => self::catalogo($negocioRuta($r))],
            ServicioController::class.'@update' => ['despues' => fn (Request $r) => self::catalogo($negocioRuta($r))],
            ServicioController::class.'@destroy' => ['despues' => fn (Request $r) => self::catalogo($negocioRuta($r))],
            ListaSaboresController::class.'@store' => ['despues' => fn (Request $r) => self::catalogo($negocioRuta($r))],
            ListaSaboresController::class.'@update' => ['despues' => fn (Request $r) => self::catalogo($negocioRuta($r))],
            ListaSaboresController::class.'@disponible' => ['despues' => fn (Request $r) => self::catalogo($negocioRuta($r))],
            ListaSaboresController::class.'@destroy' => ['despues' => fn (Request $r) => self::catalogo($negocioRuta($r))],
            CategoriaController::class.'@store' => ['despues' => fn (Request $r) => self::catalogo($negocioRuta($r))],
            CategoriaController::class.'@update' => ['despues' => fn (Request $r) => self::catalogo($negocioRuta($r))],
            CategoriaController::class.'@destroy' => ['despues' => fn (Request $r) => self::catalogo($negocioRuta($r))],

            // --- Propiedades (casas y patios que publica una persona) ---
            Api\PropiedadController::class.'@store' => ['despues' => fn (Request $r) => self::propiedades($yo($r))],
            Api\PropiedadController::class.'@update' => ['despues' => fn (Request $r) => self::propiedades($yo($r))],
            Api\PropiedadController::class.'@disponibilidad' => ['despues' => fn (Request $r) => self::propiedades($yo($r))],
            Api\PropiedadController::class.'@agregarFoto' => ['despues' => fn (Request $r) => self::propiedades($yo($r))],
            Api\PropiedadController::class.'@destroy' => ['despues' => fn (Request $r) => self::propiedades($yo($r))],

            // --- Actividades (planes para reunirse que publica una persona) ---
            Api\ActividadController::class.'@store' => ['despues' => fn (Request $r) => self::actividades($yo($r))],
            Api\ActividadController::class.'@update' => ['despues' => fn (Request $r) => self::actividades($yo($r))],
            Api\ActividadController::class.'@estado' => ['despues' => fn (Request $r) => self::actividades($yo($r))],
            Api\ActividadController::class.'@destroy' => ['despues' => fn (Request $r) => self::actividades($yo($r))],
            // Quien organiza ve al instante quién se une o se baja.
            Api\ActividadController::class.'@unirme' => ['despues' => fn (Request $r) => self::actividades(Actividad::whereKey($id($r))->value('user_id'))],
            Api\ActividadController::class.'@salir' => ['despues' => fn (Request $r) => self::actividades(Actividad::whereKey($id($r))->value('user_id'))],

            // --- Transporte (viajes estilo «propón tu precio») ---
            Api\ViajeController::class.'@cotizar' => null,
            Api\ViajeController::class.'@store' => ['despues' => fn (Request $r, Response $res) => self::viaje($json($res, 'viaje', 'id'))],
            Api\ViajeController::class.'@precio' => $viaje,
            Api\ViajeController::class.'@aceptarOferta' => $viaje,
            Api\ViajeController::class.'@rechazarOferta' => $viaje,
            Api\ViajeController::class.'@cancelar' => $viaje,
            Api\ViajeController::class.'@calificar' => $viaje,
            Api\ViajeController::class.'@emergencia' => ['despues' => fn () => self::avisar(self::ADMIN, 'emergencias')],
            Api\SalidaController::class.'@store' => ['despues' => fn (Request $r, Response $res) => self::salida($json($res, 'salida', 'id'))],
            // Los conductores ven cuánta gente espera viaje; basta con su refresco.
            Api\SalidaController::class.'@avisarme' => null,
            Api\SalidaController::class.'@quitarAviso' => null,
            Api\SalidaController::class.'@pararSerie' => ['despues' => fn (Request $r) => self::avisar([self::CATALOGO, self::usuario($yo($r))], 'salidas')],
            Api\SalidaController::class.'@reservar' => $salida,
            Api\SalidaController::class.'@soltar' => $salida,
            Api\SalidaController::class.'@cancelar' => $salida,
            Api\SalidaController::class.'@salir' => $salida,
            Api\SalidaController::class.'@terminar' => $salida,
            Api\SalidaController::class.'@calificar' => $salida,
            Api\ConductorController::class.'@guardar' => ['despues' => fn (Request $r) => self::perfil($yo($r))],
            Api\ConductorController::class.'@destroy' => ['despues' => fn (Request $r) => self::perfil($yo($r))],
            Api\ConductorController::class.'@enLinea' => ['despues' => fn (Request $r) => self::perfil($yo($r))],
            Api\ConductorController::class.'@ofertar' => $viaje,
            Api\ConductorController::class.'@retirarOferta' => $viaje,
            Api\ConductorController::class.'@tomarAgendado' => $viaje,
            Api\ConductorController::class.'@salirAgendado' => $viaje,
            Api\ConductorController::class.'@llegue' => $viaje,
            Api\ConductorController::class.'@iniciar' => $viaje,
            Api\ConductorController::class.'@terminar' => $viaje,
            // La misma posición del domiciliario: lo de sus pedidos y, si conduce, su pasajero.
            Api\ConductorController::class.'@ubicacion' => ['despues' => function (Request $r) use ($yo) {
                Pedido::where('domiciliario_id', $yo($r))->whereIn('estado', Pedido::EN_RUTA)
                    ->get(['id', 'user_id', 'negocio_id'])
                    ->each(fn (Pedido $p) => self::avisar(
                        [self::usuario($p->user_id), self::negocio($p->negocio_id)],
                        'ubicacion',
                        ['id' => $p->id, 'negocio_id' => $p->negocio_id],
                    ));
                $viaje = Viaje::where('conductor_id', $yo($r))->whereIn('estado', Viaje::CON_CONDUCTOR)->latest('id')->first();
                if ($viaje) {
                    self::avisar(self::usuario($viaje->pasajero_id), 'viajes', ['id' => $viaje->id]);
                }
                self::avisar(self::ADMIN, 'mapa');
            }],

            // --- Consultas abiertas (droguerías): la persona y los negocios a los que les llegó ---
            Api\SolicitudController::class.'@store' => ['despues' => fn (Request $r, Response $res) => self::solicitud($json($res, 'solicitud', 'id'))],
            Api\SolicitudController::class.'@elegir' => ['despues' => function (Request $r, Response $res) use ($id, $json) {
                self::solicitud($id($r));
                self::pedido($json($res, 'pedido_id'));
            }],
            Api\SolicitudController::class.'@reportar' => ['despues' => fn (Request $r) => self::solicitud($id($r))],
            Api\SolicitudController::class.'@cancelar' => ['despues' => fn (Request $r) => self::solicitud($id($r))],
            Api\SolicitudNegocioController::class.'@ofertar' => ['despues' => fn (Request $r) => self::solicitud($id($r))],
            Api\SolicitudNegocioController::class.'@retirar' => ['despues' => fn (Request $r) => self::solicitud($id($r))],
            // «No lo tengo»: solo cambia su bandeja (y el contador de la persona).
            Api\SolicitudNegocioController::class.'@descartar' => ['despues' => fn (Request $r) => self::solicitud($id($r))],

            // --- Empleos (vacantes que publica una persona o un negocio) ---
            Api\EmpleoController::class.'@store' => ['despues' => fn (Request $r) => self::empleos($yo($r))],
            Api\EmpleoController::class.'@update' => ['despues' => fn (Request $r) => self::empleos($yo($r))],
            Api\EmpleoController::class.'@estado' => ['despues' => fn (Request $r) => self::empleos($yo($r))],
            Api\EmpleoController::class.'@destroy' => ['despues' => fn (Request $r) => self::empleos($yo($r))],
            // Quien publica ve al instante quién se postula o se retira.
            Api\EmpleoController::class.'@postular' => ['despues' => fn (Request $r) => self::empleos(Empleo::whereKey($id($r))->value('user_id'))],
            Api\EmpleoController::class.'@retirar' => ['despues' => fn (Request $r) => self::empleos(Empleo::whereKey($id($r))->value('user_id'))],

            // --- Pedidos: cliente ---
            Api\PedidoController::class.'@store' => ['despues' => fn (Request $r, Response $res) => self::pedido($json($res, 'id'))],
            Api\PedidoController::class.'@cancelar' => $pedido,
            Api\PedidoController::class.'@solicitarReembolso' => $pedido,
            Api\PedidoController::class.'@responderReembolso' => $pedido,
            Api\PedidoController::class.'@comprobanteReembolso' => null,
            Api\PedidoController::class.'@informarPago' => $pedido,
            // Solo lee la foto.
            Api\PedidoController::class.'@comprobante' => null,
            Api\PedidoController::class.'@calificar' => ['despues' => function (Request $r) use ($id) {
                $p = Pedido::find($id($r));
                self::pedido($p);
                self::reputacion(Reputacion::NEGOCIO, $p?->negocio_id);
                if ($p?->domiciliario_id) {
                    self::reputacion(Reputacion::DOMICILIARIO, $p->domiciliario_id);
                }
            }],
            Api\PedidoIncidenciaController::class.'@ajustar' => $pedido,
            Api\PedidoReporteController::class.'@store' => ['despues' => function (Request $r) use ($id) {
                self::pedido($id($r));
                self::avisar(self::ADMIN, 'reportes');
            }],
            Api\ResenaController::class.'@guardar' => ['despues' => function (Request $r) use ($id) {
                $p = Pedido::find($id($r));
                self::pedido($p);
                self::resenas($p?->negocio_id);
            }],
            Api\ResenaController::class.'@responder' => ['despues' => fn (Request $r) => self::resenas(Resena::whereKey($id($r))->value('negocio_id'))],
            Api\ResenaController::class.'@reportar' => ['despues' => fn () => self::avisar(self::ADMIN, 'resenas')],

            // --- Pedidos: negocio ---
            Api\ComercioPedidoController::class.'@aceptar' => $pedido,
            Api\ComercioPedidoController::class.'@marcarListo' => $pedido,
            Api\ComercioPedidoController::class.'@volverAOfrecer' => $pedido,
            Api\ComercioPedidoController::class.'@masTiempo' => $pedido,
            Api\ComercioPedidoController::class.'@avisarSinDomiciliario' => $pedido,
            Api\ComercioPedidoController::class.'@recogido' => $pedido,
            Api\ComercioPedidoController::class.'@entregarEnTienda' => $pedido,
            Api\ComercioPedidoController::class.'@cancelar' => $pedido,
            Api\ComercioPedidoController::class.'@pago' => $pedido,
            Api\ComercioPedidoController::class.'@reembolso' => $pedido,
            // Cuentas de pago: el cliente las ve al abrir su pedido; no hay nada que avisar.
            Api\CuentaPagoController::class.'@store' => null,
            Api\CuentaPagoController::class.'@update' => null,
            Api\CuentaPagoController::class.'@destroy' => null,
            Api\ComercioPedidoController::class.'@confirmarDinero' => ['despues' => function (Request $r) use ($id) {
                $p = Pedido::find($id($r));
                self::pedido($p);
                self::reputacion(Reputacion::DOMICILIARIO, $p?->domiciliario_id);
            }],
            Api\PedidoIncidenciaController::class.'@faltante' => $pedido,
            Api\PedidoIncidenciaController::class.'@devolucion' => $pedido,

            // --- Pedidos: domiciliario ---
            Api\DomiciliarioController::class.'@tomar' => $pedido,
            Api\DomiciliarioController::class.'@soltar' => $pedido,
            Api\DomiciliarioController::class.'@ocupado' => $pedido,
            Api\DomiciliarioController::class.'@enCamino' => $pedido,
            Api\DomiciliarioController::class.'@domicilioRecibido' => $pedido,
            Api\DomiciliarioController::class.'@llegada' => $pedido,
            Api\DomiciliarioController::class.'@clienteNoEncontrado' => $pedido,
            Api\DomiciliarioController::class.'@entregado' => $pedido,
            Api\DomiciliarioController::class.'@novedad' => $pedido,
            Api\DomiciliarioController::class.'@turno' => ['despues' => function (Request $r) use ($yo) {
                self::perfil($yo($r));
                self::avisar(self::ADMIN, 'mapa');
            }],
            // Posición del domiciliario: la ven el cliente y el negocio de lo que lleva, y el mapa del admin.
            Api\DomiciliarioController::class.'@ubicacion' => ['despues' => function (Request $r) use ($yo) {
                Pedido::where('domiciliario_id', $yo($r))->whereIn('estado', Pedido::EN_RUTA)
                    ->get(['id', 'user_id', 'negocio_id'])
                    ->each(fn (Pedido $p) => self::avisar(
                        [self::usuario($p->user_id), self::negocio($p->negocio_id)],
                        'ubicacion',
                        ['id' => $p->id, 'negocio_id' => $p->negocio_id],
                    ));
                self::avisar(self::ADMIN, 'mapa');
            }],

            // --- Citas ---
            Api\CitaController::class.'@store' => ['despues' => fn (Request $r, Response $res) => self::cita($json($res, 'cita', 'id'))],
            Api\CitaController::class.'@presencial' => ['despues' => fn (Request $r, Response $res) => self::cita($json($res, 'cita', 'id'))],
            Api\CitaController::class.'@actualizar' => ['despues' => fn (Request $r) => self::cita($id($r))],
            Api\CitaController::class.'@reasignar' => ['despues' => fn (Request $r) => self::cita($id($r))],
            Api\CitaController::class.'@llegada' => ['despues' => fn (Request $r) => self::cita($id($r))],
            Api\CitaController::class.'@cancelar' => ['despues' => fn (Request $r) => self::cita($id($r))],
            Api\CitaController::class.'@reprogramar' => ['despues' => fn (Request $r) => self::cita($id($r))],

            // --- Mis cotizaciones: el cliente responde desde la app (a él le avisa Cotizacion::booted) ---
            Api\CotizacionClienteController::class.'@aprobar' => ['despues' => fn (Request $r) => self::medida(Cotizacion::whereKey($id($r))->value('negocio_id'))],
            Api\CotizacionClienteController::class.'@rechazar' => ['despues' => fn (Request $r) => self::medida(Cotizacion::whereKey($id($r))->value('negocio_id'))],

            // --- Administración ---
            Web\OperacionController::class.'@accion' => ['antes' => fn (Request $r) => str_ends_with((string) $r->route('accion'), '-negocio') ? self::miembros((int) $r->route('id')) : [], 'despues' => function (Request $r, Response $res, array $miembros) {
                if (! $r->attributes->get('admin_accion_ok')) {
                    return;
                }
                $id = (int) $r->route('id');
                switch ($r->route('accion')) {
                    case 'suspender': case 'reactivar':
                        self::perfil($id);
                        self::datosNegocio(null);
                        break;
                    case 'cerrar': self::pedido($id);
                        break;
                    case 'tarifa': self::avisar([self::CATALOGO, self::ADMIN], 'ajustes');
                        break;
                    case 'atender-emergencia': self::avisar(self::ADMIN, 'emergencias');
                        break;
                    case 'aprobar-negocio': case 'rechazar-negocio': self::datosNegocio($id);
                        break;
                    case 'eliminar-negocio': case 'descartar-negocio': case 'restaurar-negocio': case 'borrar-negocio':
                        self::datosNegocio($id);
                        self::equipo($id, $miembros);
                        break;
                    case 'aprobar-conductor': case 'rechazar-conductor': case 'documentos-conductor': self::perfil(Conductor::whereKey($id)->value('user_id'));
                        break;
                    case 'aprobar-domiciliario': case 'rechazar-domiciliario': self::perfil(RegistroDomiciliario::whereKey($id)->value('user_id'));
                        break;
                    case 'crear-barrio': case 'aprobar-barrio': case 'rechazar-barrio': self::avisar([self::CATALOGO, self::ADMIN], 'barrios');
                        break;
                    case 'ocultar': case 'restaurar': self::resenas(Resena::whereKey($id)->value('negocio_id'));
                        break;
                    case 'descartar-reportes': self::avisar(self::ADMIN, 'resenas');
                        break;
                    case 'vetar': case 'levantar-veto': self::reputacion($r->input('tipo'), $id);
                        break;
                    case 'anular-evento':
                        $evento = ReputacionEvento::find($id);
                        if ($evento) {
                            self::reputacion($evento->tipo, $evento->sujeto_id);
                        }
                        break;
                }
            }],

            Web\TransporteController::class.'@tarifas' => ['despues' => fn () => self::avisar([self::CATALOGO, self::ADMIN], 'ajustes')],
            Web\TransporteController::class.'@lugares' => ['despues' => fn () => self::avisar([self::CATALOGO, self::ADMIN], 'ajustes')],
            // Módulos de la app encendidos o apagados: la barra de Explorar se rehace.
            Web\ModulosAppController::class.'@update' => ['despues' => fn () => self::avisar([self::CATALOGO, self::ADMIN], 'ajustes')],
            // Lugares cercanos (D1, ARA…): la app los pide al abrir «¿Qué hay cerca?»; solo se refresca el panel.
            // Servicios generales de la app: la cuadrícula de Servicios se pone al día sola.
            Web\ServiciosGeneralesController::class.'@store' => ['despues' => fn () => self::avisar([self::CATALOGO, self::ADMIN], 'ajustes')],
            Web\ServiciosGeneralesController::class.'@update' => ['despues' => fn () => self::avisar([self::CATALOGO, self::ADMIN], 'ajustes')],
            Web\ServiciosGeneralesController::class.'@destroy' => ['despues' => fn () => self::avisar([self::CATALOGO, self::ADMIN], 'ajustes')],
            Web\LugaresController::class.'@store' => ['despues' => fn () => self::avisar(self::ADMIN, 'lugares')],
            Web\LugaresController::class.'@update' => ['despues' => fn () => self::avisar(self::ADMIN, 'lugares')],
            Web\LugaresController::class.'@destroy' => ['despues' => fn () => self::avisar(self::ADMIN, 'lugares')],
            // Pre-registro público (temporal): la lista del administrador no se refresca en vivo.
            Web\PreRegistroController::class.'@guardar' => null,
            Web\PreRegistroController::class.'@eliminar' => null,
            // Asistencia de los probadores (temporal): solo la ve quien la marca.
            Web\ProbadoresController::class.'@marcar' => null,
            Web\ProbadoresController::class.'@quitar' => null,
            Web\ProbadoresController::class.'@volver' => null,

            Api\AdminController::class.'@storeUsuario' => ['despues' => fn () => self::avisar(self::ADMIN, 'usuarios')],
            Api\AdminController::class.'@updateRol' => ['despues' => fn (Request $r) => self::perfil(self::idUsuarioRuta($r))],
            Api\AdminController::class.'@suspender' => ['despues' => function (Request $r) {
                self::perfil(self::idUsuarioRuta($r));
                // Sus negocios dejan de verse mientras esté suspendido.
                self::datosNegocio(null);
            }],
            Api\AdminController::class.'@reactivar' => ['despues' => function (Request $r) {
                self::perfil(self::idUsuarioRuta($r));
                self::datosNegocio(null);
            }],
            // Aprobación de negocios: el catálogo, el equipo del negocio y el panel.
            Api\AdminController::class.'@aprobarNegocio' => ['despues' => fn (Request $r) => self::datosNegocio($negocioRuta($r))],
            Api\AdminController::class.'@rechazarNegocio' => ['despues' => fn (Request $r) => self::datosNegocio($negocioRuta($r))],
            // Revisión de conductores de Transporte: él y los administradores.
            Api\AdminConductorController::class.'@aprobar' => ['despues' => fn (Request $r) => self::perfil(Conductor::whereKey($id($r))->value('user_id'))],
            Api\AdminConductorController::class.'@rechazar' => ['despues' => fn (Request $r) => self::perfil(Conductor::whereKey($id($r))->value('user_id'))],
            Api\AdminConductorController::class.'@documentosRevisados' => ['despues' => fn (Request $r) => self::perfil(Conductor::whereKey($id($r))->value('user_id'))],
            Web\AdminController::class.'@storeUsuario' => ['despues' => fn () => self::avisar(self::ADMIN, 'usuarios')],
            Web\AdminController::class.'@updateRol' => ['despues' => fn (Request $r) => self::perfil(self::idUsuarioRuta($r))],
            Api\AdminPedidoController::class.'@cerrar' => $pedido,
            Api\PedidoReporteController::class.'@resolver' => ['despues' => function (Request $r) use ($id) {
                self::pedido(PedidoReporte::whereKey($id($r))->value('pedido_id'));
                self::avisar(self::ADMIN, 'reportes');
            }],
            Web\AdminController::class.'@resolverReporte' => ['despues' => function (Request $r) use ($id) {
                self::pedido(PedidoReporte::whereKey($id($r))->value('pedido_id'));
                self::avisar(self::ADMIN, 'reportes');
            }],
            Api\AjusteController::class.'@actualizar' => ['despues' => fn () => self::avisar([self::CATALOGO, self::ADMIN], 'ajustes')],
            Api\BarrioController::class.'@aprobar' => ['despues' => fn () => self::avisar([self::CATALOGO, self::ADMIN], 'barrios')],
            Api\BarrioController::class.'@rechazar' => ['despues' => fn () => self::avisar([self::CATALOGO, self::ADMIN], 'barrios')],
            // Categorías globales: cambian los filtros de la búsqueda.
            Api\AdminCategoriaController::class.'@store' => ['despues' => fn () => self::avisar([self::CATALOGO, self::ADMIN], 'catalogo')],
            Api\AdminCategoriaController::class.'@update' => ['despues' => fn () => self::avisar([self::CATALOGO, self::ADMIN], 'catalogo')],
            Api\AdminCategoriaController::class.'@destroy' => ['despues' => fn () => self::avisar([self::CATALOGO, self::ADMIN], 'catalogo')],
            Api\AdminResenaController::class.'@ocultar' => ['despues' => fn (Request $r) => self::resenas(Resena::whereKey($id($r))->value('negocio_id'))],
            Api\AdminResenaController::class.'@restaurar' => ['despues' => fn (Request $r) => self::resenas(Resena::whereKey($id($r))->value('negocio_id'))],
            Api\AdminResenaController::class.'@descartarReportes' => ['despues' => fn () => self::avisar(self::ADMIN, 'resenas')],
            Api\AdminReputacionController::class.'@anular' => ['despues' => function (Request $r) use ($id) {
                $evento = ReputacionEvento::find($id($r));
                if ($evento) {
                    self::reputacion($evento->tipo, $evento->sujeto_id);
                }
            }],
            Api\AdminReputacionController::class.'@suspender' => ['despues' => fn (Request $r) => self::reputacion((string) $r->route('tipo'), $id($r))],
            Api\AdminReputacionController::class.'@levantarVeto' => ['despues' => fn (Request $r) => self::reputacion((string) $r->route('tipo'), $id($r))],
        ];
    }

    private static function idUsuarioRuta(Request $r): ?int
    {
        $usuario = $r->route('usuario');

        return $usuario instanceof User ? $usuario->id : ($usuario ? (int) $usuario : null);
    }
}
