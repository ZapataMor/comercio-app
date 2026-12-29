<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\PedidoReporte;
use App\Models\User;
use App\Support\AprobacionDomiciliarios;
use App\Support\UbicacionDomiciliario;
use App\Support\CuentaPorAdmin;
use App\Support\Parcial;
use Illuminate\Contracts\View\View;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Response;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Vistas WEB del ADMINISTRADOR: visión global + gestión de usuarios y roles.
 */
class AdminController extends Controller
{
    public function reportes(Request $request): View|Response
    {
        $estado = $request->validate(['estado' => ['sometimes', Rule::in(['pendientes', 'resueltos', 'todos'])]])['estado'] ?? 'pendientes';
        $reportes = PedidoReporte::with(['pedido.cliente', 'pedido.negocio', 'pedido.domiciliario'])
            ->when($estado !== 'todos', fn ($q) => $estado === 'resueltos' ? $q->whereNotNull('resuelto_at') : $q->whereNull('resuelto_at'))
            ->oldest()->orderBy('id')->paginate(20)->withQueryString();

        $n = $reportes->total();
        $cuentaTexto = $n.' '.($n === 1 ? 'reporte' : 'reportes').(['pendientes' => $n === 1 ? ' pendiente' : ' pendientes', 'resueltos' => $n === 1 ? ' resuelto' : ' resueltos'][$estado] ?? '');

        // Las pestañas y la paginación cambian solo la zona «reportes» (panel-parcial.js).
        return Parcial::o($request, 'admin.reportes', compact('reportes', 'estado', 'cuentaTexto'), ['reportes' => 'admin._reportes-lista']);
    }

    public function resolverReporte(Request $request, int $id): RedirectResponse
    {
        $datos = $request->validate(['resolucion' => ['required', 'string', 'min:5', 'max:1000']]);
        PedidoReporte::findOrFail($id);
        $cambio = PedidoReporte::whereKey($id)->whereNull('resuelto_at')->update([
            'resuelto_at' => now(), 'resuelto_por' => $request->user()->id, 'resolucion' => trim($datos['resolucion']),
        ]);

        return $cambio ? back()->with('ok', 'Reporte atendido.') : back()->with('error', 'Este reporte ya fue atendido.');
    }

    private const ROLES = ['administrador', 'usuario', 'domiciliario'];

    /** Tablero con números generales. */
    public function index(Request $request): View|Response
    {
        $stats = app(\App\Http\Controllers\Api\AdminController::class)->stats()->getData(true);
        $stats['demorados'] = Pedido::whereIn('estado', Pedido::EN_CURSO)->where('updated_at', '<=', now()->subMinutes(30))->count();

        // «Actualizar» y los cambios en vivo vuelven a pedir solo los números.
        return Parcial::o($request, 'admin.index', compact('stats'), ['resumen' => 'admin._resumen']);
    }

    /** Órdenes de la lista de usuarios; el primero es el que sale sin elegir nada. */
    public const ORDENES_USUARIOS = [
        'recientes' => 'Más recientes',
        'antiguos' => 'Más antiguos',
        'entrada' => 'Última entrada',
        'pedidos' => 'Más pedidos',
        'nombre' => 'Nombre (A a Z)',
        'nombre_desc' => 'Nombre (Z a A)',
    ];

    /** Lista de usuarios POR TIPO (rol), con pestañas, filtros y orden. */
    public function usuarios(Request $request): View|Response
    {
        $roles = self::ROLES;

        // Tipo seleccionado (por defecto el primero). Se valida contra la lista.
        $rolActual = $request->get('rol');
        if (! in_array($rolActual, $roles, true)) {
            $rolActual = $roles[0];
        }

        // Conteo por tipo (para las pestañas).
        $conteos = [];
        foreach ($roles as $rol) {
            $conteos[$rol] = User::deTipo($rol)->count();
        }

        // Solo los usuarios del tipo seleccionado.
        $filtros = array_filter($request->validate([
            'buscar' => ['nullable', 'string', 'max:100'],
            'desde' => ['nullable', 'date_format:Y-m-d'],
            'hasta' => ['nullable', 'date_format:Y-m-d'],
            'estado' => ['nullable', Rule::in(['activas', 'suspendidas'])],
            'cuentas' => ['nullable', Rule::in(['reales', 'prueba'])],
            'orden' => ['nullable', Rule::in(array_keys(self::ORDENES_USUARIOS))],
        ]), 'filled');
        $orden = $filtros['orden'] ?? array_key_first(self::ORDENES_USUARIOS);
        $filtrado = array_diff_key($filtros, ['orden' => 1]) !== [];

        $consulta = User::deTipo($rolActual)->when($request->buscar, fn ($q, $v) => $q->where(fn ($q) => $q->where('name', 'like', '%'.$v.'%')->orWhere('apellidos', 'like', '%'.$v.'%')->orWhere('username', 'like', '%'.$v.'%')->orWhere('email', 'like', '%'.$v.'%')->orWhere('telefono', 'like', '%'.$v.'%')))
            ->when($filtros['desde'] ?? null, fn ($q, $v) => $q->whereDate('users.created_at', '>=', $v))
            ->when($filtros['hasta'] ?? null, fn ($q, $v) => $q->whereDate('users.created_at', '<=', $v))
            ->when($filtros['estado'] ?? null, fn ($q, $v) => $q->whereNull('suspendido_at', 'and', $v === 'suspendidas'))
            // Las cuentas de prueba terminan en « - prueba» (en los apellidos o, si no tiene, en el nombre).
            ->when($filtros['cuentas'] ?? null, fn ($q, $v) => $v === 'prueba'
                ? $q->where(fn ($q) => $q->where('name', 'like', '%- prueba')->orWhere('apellidos', 'like', '%- prueba'))
                : $q->where('name', 'not like', '%- prueba')->where(fn ($q) => $q->whereNull('apellidos')->orWhere('apellidos', 'not like', '%- prueba')))
            ->withCount('pedidos')
            ->withMax('dispositivosConfianza as ultima_entrada', 'ultimo_uso_at');

        match ($orden) {
            'antiguos' => $consulta->orderBy('users.created_at')->orderBy('users.id'),
            'entrada' => $consulta->orderByDesc('ultima_entrada')->orderByDesc('users.id'),
            'pedidos' => $consulta->orderByDesc('pedidos_count')->orderByDesc('users.id'),
            'nombre' => $consulta->orderBy('name')->orderBy('apellidos')->orderBy('users.id'),
            'nombre_desc' => $consulta->orderByDesc('name')->orderByDesc('apellidos')->orderByDesc('users.id'),
            default => $consulta->orderByDesc('users.created_at')->orderByDesc('users.id'),
        };
        $usuarios = $consulta->paginate(25)->withQueryString();
        $tipos = User::TIPOS;

        $n = $usuarios->total();
        $cuentaTexto = $n.' '.($n === 1 ? 'cuenta' : 'cuentas').' de tipo «'.$tipos[$rolActual].'»';

        // La búsqueda, las pestañas por tipo y la paginación cambian solo la zona «usuarios».
        return Parcial::o($request, 'admin.usuarios', compact('usuarios', 'roles', 'rolActual', 'conteos', 'tipos', 'cuentaTexto', 'filtros', 'filtrado', 'orden') + ['ordenes' => self::ORDENES_USUARIOS], ['usuarios' => 'admin._usuarios-lista']);
    }

    /**
     * Crear un nuevo usuario con un rol asignado. Clientes y domiciliarios
     * entran a la app con su celular y una clave de 4 números (ver
     * CuentaPorAdmin); los administradores, a este panel con usuario y
     * contraseña.
     */
    public function storeUsuario(Request $request): RedirectResponse|JsonResponse
    {
        $rol = $request->validate(['rol' => ['required', Rule::in(self::ROLES)]])['rol'];

        if ($rol === 'administrador') {
            if (is_string($request->input('username'))) {
                $request->merge(['username' => strtolower(trim($request->input('username')))]);
            }
            $datos = $request->validate([
                'username' => ['required', 'string', 'min:3', 'max:50', 'regex:/\A[a-z0-9][a-z0-9_.-]*\z/', 'unique:users,username'],
                'password' => ['required', 'string', 'min:5'],
            ], [
                'username.required' => 'Escribe el usuario con que entrará al panel.',
                'password.required' => 'Escribe la contraseña con que entrará al panel.',
            ]);
            $user = User::create([
                'name' => $datos['username'],
                'username' => $datos['username'],
                'password' => $datos['password'], // se hashea solo (cast 'hashed')
            ]);
            $user->syncRoles(User::rolesDelTipo($rol));
        } else {
            $user = CuentaPorAdmin::deLaApp($request, $rol);
        }

        if ($request->expectsJson()) {
            return response()->json(['message' => 'Usuario creado.', 'user' => $user->only(['id', 'username', 'name', 'telefono'])], 201);
        }

        // Vuelve a la pestaña del tipo recién creado.
        return redirect()
            ->route('admin.usuarios', ['rol' => $rol])
            ->with('ok', "Usuario {$user->name} creado como ".User::TIPOS[$rol].'.');
    }

    /** Cambiar el rol de un usuario. */
    public function updateRol(Request $request, User $usuario): RedirectResponse|JsonResponse
    {
        $datos = $request->validate([
            'rol' => ['required', Rule::in(self::ROLES)],
            'motivo' => ['required', 'string', 'max:255'],
        ]);

        // Salvaguarda: un admin no puede quitarse a sí mismo el rol de admin
        // (evita quedarse sin ningún administrador por accidente).
        if ($usuario->id === $request->user()->id && $datos['rol'] !== 'administrador') {
            if ($request->expectsJson()) {
                return response()->json(['message' => 'No puedes quitarte tu propio rol de administrador.'], 422);
            }

            return back()->with('error', 'No puedes quitarte tu propio rol de administrador.');
        }

        $bloqueado = DB::transaction(function () use ($usuario, $datos, $request) {
            $usuario = User::lockForUpdate()->findOrFail($usuario->id);
            if ($datos['rol'] !== 'domiciliario' && UbicacionDomiciliario::tieneEntregaEnCurso($usuario)) {
                return true;
            }
            $usuario->syncRoles(User::rolesDelTipo($datos['rol']));
            AprobacionDomiciliarios::alCambiarTipo($usuario, $datos['rol'] === 'domiciliario', $request->user());
            if ($datos['rol'] !== 'domiciliario') {
                $usuario->forceFill(['en_turno' => false])->save();
                UbicacionDomiciliario::borrar($usuario);
            }

            return false;
        });
        if ($bloqueado) {
            $mensaje = 'Tiene una recogida, entrega o devolución en curso. Debe terminarla antes de quitar el rol.';

            return $request->expectsJson() ? response()->json(['message' => $mensaje], 409) : back()->with('error', $mensaje);
        }

        if ($request->expectsJson()) {
            return response()->json(['message' => 'Rol actualizado.']);
        }

        return back()->with('ok', "{$usuario->name} ahora es ".User::TIPOS[$datos['rol']].'.');
    }

    /** Vista global de todos los negocios. */
    public function negocios(Request $request): View|Response
    {
        $request->validate(['buscar' => ['nullable', 'string', 'max:100']]);
        $query = Negocio::whereNull('eliminado_at')
            ->when($request->boolean('abiertos'), fn ($q) => $q->where('activo', true))
            ->when($request->buscar, fn ($q, $v) => $q->where('nombre', 'like', '%'.$v.'%'));
        // El mapa incluye todos los resultados, no solo la página de tarjetas.
        $ubicaciones = (clone $query)->whereNotNull('lat')->whereNotNull('lng')
            ->whereBetween('lat', [-90, 90])->whereBetween('lng', [-180, 180])
            ->orderBy('nombre')->get(['id', 'nombre', 'direccion', 'activo', 'lat', 'lng'])
            ->map(fn ($n) => [
                'id' => $n->id, 'nombre' => $n->nombre, 'direccion' => $n->direccion,
                'activo' => $n->activo, 'lat' => $n->lat, 'lng' => $n->lng,
                'url' => route('admin.negocio', $n),
            ]);
        $negocios = $query->with('user')->withCount('productos')->orderBy('nombre')
            ->paginate(25)->withQueryString();

        // Revisión: los nuevos esperan al administrador (los más viejos primero)
        // y los rechazados, a que el dueño corrija y pida otra revisión.
        $porAprobar = Negocio::whereNull('aprobado_at')->whereNull('archivado_at')
            ->with(['user', 'tiposNegocio'])->withCount('productos')
            ->orderByRaw('rechazado_at is not null')->oldest()->get();

        $filtrado = filled($request->buscar) || $request->boolean('abiertos');
        $n = $negocios->total();
        $cuentaTexto = $n.' '.($n === 1 ? 'negocio' : 'negocios');

        // Los filtros cambian la zona «resultados»: tarjetas, paginación y los puntos del mapa.
        return Parcial::o($request, 'admin.negocios', compact('negocios', 'ubicaciones', 'filtrado', 'cuentaTexto', 'porAprobar'), ['resultados' => 'admin._negocios-resultados']);
    }
}
