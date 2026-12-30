<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Cita;
use App\Models\Conductor;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\PedidoReporte;
use App\Models\Producto;
use App\Models\RegistroDomiciliario;
use App\Models\Resena;
use App\Models\User;
use App\Models\ViajeEmergencia;
use App\Support\AprobacionNegocios;
use App\Support\Busqueda;
use App\Support\HorarioNegocio;
use App\Support\AprobacionDomiciliarios;
use App\Support\UbicacionDomiciliario;
use App\Support\CuentaPorAdmin;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * API del ADMINISTRADOR para la app móvil: estadísticas, gestión de usuarios
 * (por tipo, crear, cambiar rol) y visión global de negocios.
 */
class AdminController extends Controller
{
    /** Tipos de cuenta (ver User::TIPOS): el domiciliario también es cliente. */
    private const ROLES = ['administrador', 'usuario', 'domiciliario'];

    /** Números generales para el tablero. */
    public function stats(): JsonResponse
    {
        // Entregados: por fecha de entrega (los viejos sin ella, por la última actualización).
        $entregados = fn () => Pedido::where('estado', 'entregado');
        $fechaEntrega = DB::raw('COALESCE(entregado_at, updated_at)');
        $hoy = now()->startOfDay();
        $mes = now()->startOfMonth();

        return response()->json([
            // Ventas = lo que pagaron los clientes en pedidos entregados (con domicilio).
            'ventas_hoy' => (float) $entregados()->where($fechaEntrega, '>=', $hoy)->sum('total'),
            'ventas_mes' => (float) $entregados()->where($fechaEntrega, '>=', $mes)->sum('total'),
            'ventas_total' => (float) $entregados()->sum('total'),
            'entregados_hoy' => $entregados()->where($fechaEntrega, '>=', $hoy)->count(),
            'entregados_mes' => $entregados()->where($fechaEntrega, '>=', $mes)->count(),
            'entregados_total' => $entregados()->count(),
            'cancelados_hoy' => Pedido::where('estado', 'cancelado')->where('updated_at', '>=', $hoy)->count(),
            // Citas de hoy que siguen en pie o ya se atendieron (no canceladas ni vencidas).
            'citas_hoy' => Cita::whereBetween('inicio', [$hoy, now()->endOfDay()])
                ->whereIn('estado', ['pendiente', 'confirmada', 'completada'])->count(),
            'citas_por_confirmar' => Cita::where('estado', 'pendiente')->where('inicio', '>=', now())->count(),
            'citas_proximas' => Cita::where('estado', 'confirmada')->where('inicio', '>=', now())->count(),
            'citas_completadas' => Cita::where('estado', 'completada')->count(),
            'usuarios' => User::count(),
            // Las tiendas eliminadas no cuentan: tienen su propio apartado.
            'negocios' => Negocio::whereNull('eliminado_at')->count(),
            'negocios_activos' => Negocio::whereNull('eliminado_at')->where('activo', true)->count(),
            'productos' => Producto::whereHas('negocio', fn ($q) => $q->whereNull('eliminado_at'))->count(),
            // Pedidos vivos (revisar en Pedidos si alguno se atascó).
            'pedidos_en_curso' => Pedido::whereIn('estado', Pedido::EN_CURSO)->count(),
            'reportes_pendientes' => PedidoReporte::whereNull('resuelto_at')->count(),
            // Vetados por baja confiabilidad (revisar en Reputación).
            'domiciliarios_vetados' => User::whereNotNull('domiciliario_vetado_at')->count(),
            'negocios_vetados' => Negocio::whereNull('eliminado_at')->whereNotNull('vetado_at')->count(),
            // Negocios nuevos esperando revisión (revisar en Negocios).
            'negocios_por_aprobar' => Negocio::whereNull('aprobado_at')->whereNull('rechazado_at')->whereNull('archivado_at')->count(),
            // Conductores de Transporte esperando revisión (revisar en Conductores).
            'conductores_por_aprobar' => Conductor::porRevisar()->count(),
            // Quienes quieren ser domiciliarios (Pedidos y domicilios → Revisión de domiciliarios, en la web).
            'domiciliarios_por_aprobar' => RegistroDomiciliario::porRevisar()->count(),
            // «Llamar al 123» durante un viaje, sin seguimiento todavía (Emergencias, en el panel web).
            'emergencias_sin_atender' => ViajeEmergencia::sinAtender()->count(),
            // Reseñas con reportes sin atender (revisar en Reseñas).
            'resenas_reportadas' => Resena::reportadas()->count(),
        ]);
    }

    /**
     * Usuarios filtrados por tipo (rol), con conteos por tipo. 30 por página
     * (`?page=`) y búsqueda por nombre, apellidos o correo (`?buscar=`).
     */
    public function usuarios(Request $request): JsonResponse
    {
        $rol = $request->get('rol');
        if (! in_array($rol, self::ROLES, true)) {
            $rol = self::ROLES[0];
        }

        $conteos = [];
        foreach (self::ROLES as $r) {
            $conteos[$r] = User::deTipo($r)->count();
        }

        $buscar = trim((string) $request->get('buscar', ''));
        $pagina = User::deTipo($rol)
            ->when($buscar !== '', fn ($q) => $q->where(fn ($qq) => $qq
                ->tap(fn ($b) => Busqueda::orWhereLiteral($b, 'name', $buscar))
                ->tap(fn ($b) => Busqueda::orWhereLiteral($b, 'apellidos', $buscar))
                ->tap(fn ($b) => Busqueda::orWhereLiteral($b, 'username', $buscar))
                ->tap(fn ($b) => Busqueda::orWhereLiteral($b, 'email', $buscar))))
            ->orderBy('name')
            ->paginate(30);

        $usuarios = $pagina->getCollection()->map(fn ($u) => [
            'id' => $u->id,
            'name' => $u->nombre_completo,
            'email' => $u->email,
            'username' => $u->username,
            'rol' => $u->tipoCuenta(),
            'suspendido' => $u->suspendido_at !== null,
            'motivo_suspension' => $u->motivo_suspension,
        ])->values();

        return response()->json([
            'roles' => self::ROLES,
            'rol_actual' => $rol,
            'conteos' => $conteos,
            'usuarios' => $usuarios,
            'pagina' => $pagina->currentPage(),
            'ultima_pagina' => $pagina->lastPage(),
        ]);
    }

    /**
     * Suspender una cuenta (cliente abusivo, pedidos falsos…): no puede
     * iniciar sesión y sus sesiones abiertas se cierran. Para negocios y
     * domiciliarios por mal servicio está el veto de Reputación.
     */
    public function suspender(Request $request, User $usuario): JsonResponse
    {
        $datos = $request->validate([
            'motivo' => ['required', 'string', 'max:255'],
        ]);

        if ($usuario->id === $request->user()->id) {
            return response()->json(['message' => 'No puedes suspender tu propia cuenta.'], 422);
        }

        DB::transaction(function () use ($usuario, $datos) {
            $usuario = User::lockForUpdate()->findOrFail($usuario->id);
            abort_if(UbicacionDomiciliario::tieneEntregaEnCurso($usuario), 409, 'Tiene una recogida, entrega o devolución en curso. Debe terminarla antes de suspender la cuenta.');
            $usuario->forceFill(['suspendido_at' => now(), 'motivo_suspension' => $datos['motivo'], 'en_turno' => false])->save();
            $usuario->tokens()->delete();
            $usuario->deviceTokens()->delete();
            UbicacionDomiciliario::borrar($usuario);
        });

        return response()->json(['message' => "Cuenta de {$usuario->nombre_completo} suspendida."]);
    }

    /** Quitar la suspensión: puede volver a iniciar sesión. */
    public function reactivar(User $usuario): JsonResponse
    {
        $usuario->forceFill(['suspendido_at' => null, 'motivo_suspension' => null])->save();

        return response()->json(['message' => "Cuenta de {$usuario->nombre_completo} reactivada."]);
    }

    /**
     * Crear un usuario con rol. Clientes y domiciliarios: nombre, celular y
     * clave de 4 números (ver CuentaPorAdmin). Administradores: nombre, correo
     * y contraseña, para el panel web.
     */
    public function storeUsuario(Request $request): JsonResponse
    {
        $rol = $request->validate(['rol' => ['required', Rule::in(self::ROLES)]])['rol'];

        if ($rol === 'administrador') {
            $datos = $request->validate([
                'name' => ['required', 'string', 'max:255'],
                'email' => ['required', 'email', 'max:255', 'unique:users,email'],
                'password' => ['present', 'string', 'min:5'],
            ]);
            $user = User::create(['name' => $datos['name'], 'email' => $datos['email'], 'password' => $datos['password']]);
            $user->syncRoles(User::rolesDelTipo($rol));
        } else {
            $user = CuentaPorAdmin::deLaApp($request, $rol);
        }

        return response()->json([
            'usuario' => ['id' => $user->id, 'name' => $user->nombre_completo, 'email' => $user->email, 'telefono' => $user->telefono, 'rol' => $rol],
        ], 201);
    }

    /** Cambiar el tipo de cuenta de un usuario (domiciliario = cliente que reparte). */
    public function updateRol(Request $request, User $usuario): JsonResponse
    {
        $datos = $request->validate([
            'rol' => ['required', Rule::in(self::ROLES)],
        ]);

        // El admin no puede quitarse a sí mismo el rol de administrador.
        if ($usuario->id === $request->user()->id && $datos['rol'] !== 'administrador') {
            return response()->json(['message' => 'No puedes quitarte tu propio rol de administrador.'], 422);
        }

        // Con entregas en curso no se le quita el rol: esos pedidos quedarían
        // sin nadie que los pueda terminar.
        DB::transaction(function () use ($usuario, $datos, $request) {
            $usuario = User::lockForUpdate()->findOrFail($usuario->id);
            abort_if($datos['rol'] !== 'domiciliario' && UbicacionDomiciliario::tieneEntregaEnCurso($usuario), 409, 'Tiene una recogida, entrega o devolución en curso. Debe terminarla antes de quitar el rol.');
            $usuario->syncRoles(User::rolesDelTipo($datos['rol']));
            AprobacionDomiciliarios::alCambiarTipo($usuario, $datos['rol'] === 'domiciliario', $request->user());
            if ($datos['rol'] !== 'domiciliario') {
                $usuario->forceFill(['en_turno' => false])->save();
                UbicacionDomiciliario::borrar($usuario);
            }
        });
        $tipo = User::TIPOS[$datos['rol']];

        return response()->json(['message' => "{$usuario->nombre_completo} ahora es {$tipo}."]);
    }

    /**
     * Domiciliarios en el mapa: los que reportaron su posición hace poco
     * (en turno o con una entrega), y si en este momento llevan un pedido.
     */
    public function mapaDomiciliarios(): JsonResponse
    {
        $domiciliarios = User::role('domiciliario')
            ->where('ubicacion_at', '>=', now()->subMinutes(UbicacionDomiciliario::VIGENCIA_MINUTOS))
            ->withCount(['entregas as en_ruta' => fn ($q) => $q->whereIn('estado', Pedido::EN_RUTA)])
            ->get()
            ->map(fn (User $u) => [
                'id' => $u->id,
                'nombre' => $u->nombre_completo,
                'en_turno' => (bool) $u->en_turno,
                'en_entrega' => $u->en_ruta > 0,
                'ubicacion' => UbicacionDomiciliario::de($u),
            ])
            ->filter(fn ($d) => $d['ubicacion'] !== null)
            ->values();

        return response()->json(['domiciliarios' => $domiciliarios]);
    }

    /**
     * Todos los negocios (visión global): 30 por página y `?buscar=` por nombre.
     * `?aprobacion=pendiente|rechazado|aprobado` filtra por la revisión; los
     * pendientes salen del más antiguo al más nuevo (el que más lleva esperando).
     */
    public function negocios(Request $request): JsonResponse
    {
        $request->validate(['aprobacion' => ['nullable', 'in:pendiente,rechazado,aprobado']]);
        $buscar = trim((string) $request->get('buscar', ''));
        $aprobacion = $request->get('aprobacion');
        $pagina = Negocio::with('user')
            ->whereNull('eliminado_at')
            ->withCount('productos')
            ->when($buscar !== '', fn ($q) => Busqueda::contieneTodos($q, 'negocios.busqueda', Busqueda::terminos($buscar)))
            ->when($aprobacion === 'pendiente', fn ($q) => $q->whereNull('aprobado_at')->whereNull('rechazado_at')->whereNull('archivado_at')->oldest())
            ->when($aprobacion === 'rechazado', fn ($q) => $q->whereNull('aprobado_at')->whereNotNull('rechazado_at'))
            ->when($aprobacion === 'aprobado', fn ($q) => $q->whereNotNull('aprobado_at'))
            ->orderBy('nombre')
            ->paginate(30);

        $negocios = $pagina->getCollection()->map(fn ($n) => [
            'id' => $n->id,
            'nombre' => $n->nombre,
            'dueno' => $n->user?->nombre_completo,
            'productos' => $n->productos_count,
            'activo' => $n->activo,
            'estado_texto' => HorarioNegocio::estadoTexto($n),
            'vetado' => $n->vetado_at !== null,
            'archivado' => $n->archivado_at !== null,
            'aprobacion' => $n->estadoAprobacion(),
            'rechazo_motivo' => $n->aprobado_at === null ? $n->rechazo_motivo : null,
            'creado' => $n->created_at?->format('d/m/Y H:i'),
            'direccion' => $n->direccion,
            'barrio' => $n->barrio,
            'telefono' => $n->telefono,
            'categoria' => $n->categoria,
            'imagen' => $n->imagen ? '/storage/'.$n->imagen : null,
        ])->values();

        return response()->json([
            'negocios' => $negocios,
            'pagina' => $pagina->currentPage(),
            'ultima_pagina' => $pagina->lastPage(),
            'por_aprobar' => Negocio::whereNull('aprobado_at')->whereNull('rechazado_at')->whereNull('archivado_at')->count(),
        ]);
    }

    /** Publica un negocio nuevo después de revisarlo. */
    public function aprobarNegocio(Request $request, Negocio $negocio): JsonResponse
    {
        AprobacionNegocios::aprobar($negocio, $request->user());

        return response()->json(['message' => "«{$negocio->nombre}» quedó publicado. Le avisamos al dueño."]);
    }

    /** No se publica: el dueño recibe el motivo para corregir y pedir otra revisión. */
    public function rechazarNegocio(Request $request, Negocio $negocio): JsonResponse
    {
        $motivo = $request->validate(['motivo' => ['required', 'string', 'min:5', 'max:255']], [
            'motivo.required' => 'Escribe qué debe corregir el dueño.',
            'motivo.min' => 'Explica un poco más qué debe corregir.',
        ])['motivo'];
        AprobacionNegocios::rechazar($negocio, trim($motivo));

        return response()->json(['message' => "Le pedimos al dueño de «{$negocio->nombre}» que lo corrija."]);
    }
}
