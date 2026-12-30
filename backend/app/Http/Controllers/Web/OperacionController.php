<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\Ajuste;
use App\Models\Barrio;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\Resena;
use App\Models\User;
use App\Models\ViajeEmergencia;
use App\Support\AprobacionNegocios;
use App\Support\EliminarNegocio;
use App\Support\ModeracionResenas;
use App\Support\Parcial;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpKernel\Exception\HttpException;

class OperacionController extends Controller
{
    public function pedidosQuery(Request $request)
    {
        $d = $request->validate([
            'estado' => ['nullable', Rule::in(['todos', 'en_curso', ...array_keys(Pedido::ESTADO_LABEL)])],
            'buscar' => ['nullable', 'string', 'max:100'],
            'desde' => ['nullable', 'date_format:Y-m-d'],
            'hasta' => ['nullable', 'date_format:Y-m-d', Rule::when($request->filled('desde'), 'after_or_equal:desde')],
            'negocio' => ['nullable', 'integer'],
            'demorados' => ['nullable', 'boolean'],
            'fecha' => ['nullable', Rule::in(['creacion', 'resultado'])],
            'entrega' => ['nullable', Rule::in(Pedido::TIPOS_ENTREGA)],
        ]);
        $estado = $d['estado'] ?? 'en_curso';
        $fecha = ($d['fecha'] ?? 'creacion') === 'resultado'
            ? DB::raw("CASE WHEN estado = 'entregado' THEN COALESCE(entregado_at, updated_at) WHEN estado = 'cancelado' THEN COALESCE(cancelado_at, updated_at) ELSE created_at END")
            : 'created_at';

        return Pedido::with(['cliente', 'negocio', 'domiciliario'])
            ->when($estado === 'en_curso', fn ($q) => $q->whereIn('estado', Pedido::EN_CURSO))
            ->when(! in_array($estado, ['todos', 'en_curso']), fn ($q) => $q->where('estado', $estado))
            ->when($d['buscar'] ?? null, fn ($q, $v) => $q->where('codigo', strtoupper(trim($v))))
            ->when($d['desde'] ?? null, fn ($q, $v) => $q->whereDate($fecha, '>=', $v))
            ->when($d['hasta'] ?? null, fn ($q, $v) => $q->whereDate($fecha, '<=', $v))
            ->when($d['demorados'] ?? false, fn ($q) => $q->whereIn('estado', Pedido::EN_CURSO)->where('updated_at', '<=', now()->subMinutes(30)))
            ->when($d['entrega'] ?? null, fn ($q, $v) => $q->where('tipo_entrega', $v))
            ->when($d['negocio'] ?? null, fn ($q, $v) => $q->where('negocio_id', $v));
    }

    /** Conductores de Transporte: los que esperan revisión, los aprobados y los demás. */
    public function conductores(Request $request)
    {
        $conductores = Api\AdminConductorController::listar($request);
        $estado = $request->input('estado', 'pendientes');
        $n = $conductores->total();
        $cuentaTexto = $n.' '.($n === 1 ? 'conductor' : 'conductores');

        // Las pestañas y la paginación cambian solo la zona «conductores» (panel-parcial.js).
        return Parcial::o($request, 'admin.conductores', compact('conductores', 'estado', 'cuentaTexto'), ['conductores' => 'admin._conductores-lista']);
    }

    /** Quienes quieren ser domiciliarios: por revisar, aprobados y los que deben corregir. */
    public function domiciliarios(Request $request)
    {
        $registros = Api\AdminDomiciliarioController::listar($request);
        $estado = $request->input('estado', 'pendientes');
        $n = $registros->total();
        $cuentaTexto = $n.' '.($n === 1 ? 'persona' : 'personas');

        return Parcial::o($request, 'admin.domiciliarios', compact('registros', 'estado', 'cuentaTexto'), ['domiciliarios' => 'admin._domiciliarios-lista']);
    }

    /** Quién tocó «Llamar al 123» durante un viaje, con los teléfonos para hacer seguimiento. */
    public function emergencias(Request $request)
    {
        $emergencias = ViajeEmergencia::with(['user', 'conductor.conductor', 'viaje.pasajero'])
            ->orderByRaw('atendida_at is not null')->latest('id')->paginate(20);

        return Parcial::o($request, 'admin.emergencias', compact('emergencias'), ['emergencias' => 'admin._emergencias-lista']);
    }

    private function atenderEmergencia(Request $request, int $id)
    {
        $datos = $request->validate(['motivo' => ['required', 'string', 'max:255']], ['motivo.required' => 'Escribe qué pasó y qué hiciste.']);
        $emergencia = ViajeEmergencia::findOrFail($id);
        abort_if($emergencia->atendida_at !== null, 409, 'Otro administrador ya la atendió.');
        $emergencia->update(['atendida_at' => now(), 'atendida_por' => $request->user()->id, 'nota' => $datos['motivo']]);

        return response()->json(['message' => 'Emergencia marcada como atendida.']);
    }

    public function pedidos(Request $request)
    {
        $query = $this->pedidosQuery($request);
        $total = (clone $query)->count();
        $ventas = (clone $query)->where('estado', 'entregado')->sum('total');
        $pedidos = $query->oldest()->orderBy('id')->paginate(25)->withQueryString();

        // Con ?parcial=resultados llega solo la lista (panel-parcial.js), con los mismos datos.
        return Parcial::o($request, 'admin.pedidos', compact('pedidos', 'total', 'ventas') + $this->resumenPedidos($request, $total, 'en_curso'),
            ['resultados' => 'admin._pedidos-resultados']);
    }

    /**
     * Si hay filtros puestos (para «Quitar filtros» y el vacío que lo ofrece)
     * y el contador que se anuncia. El estado por defecto cambia: en curso en
     * la lista global, todos en la ficha del negocio.
     *
     * @return array{filtrado: bool, cuentaTexto: string}
     */
    private function resumenPedidos(Request $request, int $total, string $estadoPorDefecto): array
    {
        $filtrado = filled($request->input('buscar')) || filled($request->input('desde')) || filled($request->input('hasta'))
            || filled($request->input('entrega')) || $request->boolean('demorados') || $request->input('fecha') === 'resultado'
            || ($request->input('estado') ?: $estadoPorDefecto) !== $estadoPorDefecto;

        return ['filtrado' => $filtrado, 'cuentaTexto' => $total.' '.($total === 1 ? 'pedido' : 'pedidos')];
    }

    public function pedido(Pedido $pedido)
    {
        $pedido->load(['cliente', 'negocio', 'domiciliario', 'items']);

        return view('admin.pedido', compact('pedido'));
    }

    public function exportar(Request $request)
    {
        $query = $this->pedidosQuery($request);

        return response()->streamDownload(function () use ($query) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Código', 'Fecha de creación', 'Estado', 'Entrega', 'Negocio', 'Cliente', 'Domiciliario', 'Total COP', 'Pago'], ';', '"', '');
            foreach ($query->lazyById(500) as $p) {
                $row = [$p->codigo, $p->created_at, $p->estadoLabelAdmin(), Pedido::TIPO_ENTREGA_LABEL[$p->tipo_entrega], $p->nombreNegocio(), $p->cliente?->nombre_completo, $p->domiciliario?->nombre_completo, $p->total, $p->metodo_pago];
                $row = array_map(fn ($v) => preg_match('/^[\s]*[=+@-]/u', (string) $v) ? "'".$v : $v, $row);
                fputcsv($out, $row, ';', '"', '');
            }
            fclose($out);
        }, 'pedidos-'.now()->format('Y-m-d').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function usuario(Request $request, User $usuario)
    {
        $pedidos = Pedido::where(fn ($q) => $q->where('user_id', $usuario->id)->orWhere('domiciliario_id', $usuario->id))->latest()->latest('id')->paginate(20);

        // La paginación de sus pedidos cambia solo esa lista.
        return Parcial::o($request, 'admin.usuario', compact('usuario', 'pedidos'), ['pedidos' => 'admin._usuario-pedidos']);
    }

    /** Las tiendas que el administrador eliminó o rechazó, de la más reciente a la más vieja. */
    public function negociosEliminados(Request $request)
    {
        $request->validate(['buscar' => ['nullable', 'string', 'max:100']]);
        $negocios = Negocio::whereNotNull('eliminado_at')
            ->when($request->buscar, fn ($q, $v) => $q->where('nombre', 'like', '%'.$v.'%'))
            ->with(['user', 'eliminadoPor'])->withCount('productos')
            ->orderByDesc('eliminado_at')->orderByDesc('id')->paginate(25)->withQueryString();
        $n = $negocios->total();
        $cuentaTexto = $n.' '.($n === 1 ? 'tienda' : 'tiendas');

        return Parcial::o($request, 'admin.negocios-eliminados', compact('negocios', 'cuentaTexto'), ['resultados' => 'admin._negocios-eliminados-lista']);
    }

    public function negocio(Request $request, Negocio $negocio)
    {
        $datos = $request->validate(['seccion' => ['nullable', Rule::in(['informacion', 'productos', 'servicios', 'pedidos', 'resenas', 'reputacion', 'equipo'])]]);
        $seccion = $datos['seccion'] ?? 'informacion';
        $negocio->load(['user', 'miembros', 'tiposNegocio'])->loadCount(['productos', 'servicios', 'pedidos']);
        $contextoNegocio = $negocio;
        $data = compact('negocio', 'contextoNegocio', 'seccion') + ['enCurso' => $negocio->pedidos()->whereIn('estado', Pedido::EN_CURSO)->count()];
        if ($seccion === 'productos') {
            $data['productos'] = $negocio->productos()->with('categoria')->orderBy('nombre')->paginate(12)->withQueryString();
        } elseif ($seccion === 'servicios') {
            $data['servicios'] = $negocio->servicios()->orderBy('nombre')->paginate(12)->withQueryString();
        } elseif ($seccion === 'pedidos') {
            $request->merge(['negocio' => $negocio->id, 'estado' => $request->input('estado') ?: 'todos']);
            $query = $this->pedidosQuery($request);
            $data['total'] = (clone $query)->count();
            $data['ventas'] = (clone $query)->where('estado', 'entregado')->sum('total');
            $data['pedidos'] = $query->latest()->orderByDesc('id')->paginate(20)->withQueryString();
            $data += $this->resumenPedidos($request, $data['total'], 'todos');
        } elseif ($seccion === 'resenas') {
            $filtro = $request->validate(['filtro' => ['nullable', Rule::in(['todas', 'reportadas', 'ocultas'])]])['filtro'] ?? 'todas';
            $query = Resena::where('negocio_id', $negocio->id)->with(['user', 'negocio', 'producto' => fn ($q) => $q->withTrashed(), 'moderaciones.admin', 'reportes']);
            if ($filtro === 'reportadas') {
                $query->reportadas();
            }
            if ($filtro === 'ocultas') {
                $query->whereNotNull('oculta_at');
            }
            $pagina = $query->latest()->orderByDesc('id')->paginate(20);
            $data += ['filtro' => $filtro, 'resenas' => $pagina->getCollection()->map(fn ($r) => ModeracionResenas::paraAdmin($r))->all(), 'pagina' => $pagina->currentPage(), 'ultima_pagina' => $pagina->lastPage(),
                'cuentaTexto' => self::cuentaResenas($pagina->total(), $filtro)];
        } elseif ($seccion === 'reputacion') {
            $data += app(Api\AdminReputacionController::class)->show('negocio', $negocio->id)->getData(true);
            $data += ['tipo' => 'negocio', 'id' => $negocio->id];
        }

        // Las pestañas cambian la zona «seccion»; los filtros de Pedidos y Reseñas, su «resultados».
        $pedazos = ['seccion' => 'admin._negocio-seccion'] + match ($seccion) {
            'pedidos' => ['resultados' => 'admin._pedidos-resultados'],
            'resenas' => ['resultados' => 'admin._resenas-resultados'],
            default => [],
        };

        return Parcial::o($request, 'admin.negocio', $data, $pedazos);
    }

    public function negocioPedido(Negocio $negocio, Pedido $pedido)
    {
        abort_unless($pedido->negocio_id === $negocio->id, 404);
        $pedido->load(['cliente', 'negocio', 'domiciliario', 'items']);

        return view('admin.pedido', ['pedido' => $pedido, 'contextoNegocio' => $negocio]);
    }

    public function negocioExportar(Request $request, Negocio $negocio)
    {
        $request->merge(['negocio' => $negocio->id, 'estado' => $request->input('estado') ?: 'todos']);

        return $this->exportar($request);
    }

    public function configuracion(Request $request)
    {
        // La paginación de los barrios cambia solo esa tabla; la tarifa queda como está.
        return Parcial::o($request, 'admin.configuracion', ['tarifa' => Ajuste::tarifaDomicilio(), 'barrios' => Barrio::with('creador')->orderBy('aprobado')->orderBy('nombre')->orderBy('id')->paginate(30)],
            ['barrios' => 'admin._barrios']);
    }

    /** Categorías globales del catálogo: crear, renombrar, ocultar y borrar. */
    public function categorias()
    {
        return view('admin.categorias', app(Api\AdminCategoriaController::class)->index()->getData(true));
    }

    public function mapa()
    {
        return view('admin.mapa', app(Api\AdminController::class)->mapaDomiciliarios()->getData(true));
    }

    public function resenas(Request $request)
    {
        $data = app(Api\AdminResenaController::class)->index($request)->getData(true);
        // El contador de la lista que se ve (la API ya trae cuántas hay reportadas y ocultas).
        $total = match ($data['filtro']) {
            'reportadas' => $data['reportadas'],
            'ocultas' => $data['ocultas'],
            default => Resena::count(),
        };
        $data['cuentaTexto'] = self::cuentaResenas($total, $data['filtro']);

        return Parcial::o($request, 'admin.resenas', $data, ['resultados' => 'admin._resenas-resultados']);
    }

    /** «3 reseñas reportadas», «1 reseña oculta», «12 reseñas». */
    private static function cuentaResenas(int $total, string $filtro): string
    {
        $texto = $total.' '.($total === 1 ? 'reseña' : 'reseñas');

        return $texto.match ($filtro) {
            'reportadas' => $total === 1 ? ' reportada' : ' reportadas',
            'ocultas' => $total === 1 ? ' oculta' : ' ocultas',
            default => '',
        };
    }

    public function reputacion(Request $request)
    {
        $data = app(Api\AdminReputacionController::class)->index($request)->getData(true);
        $n = count($data['sujetos']);
        $data['cuentaTexto'] = $n.' '.($data['tipo'] === 'negocio' ? ($n === 1 ? 'negocio' : 'negocios') : ($n === 1 ? 'domiciliario' : 'domiciliarios'));

        return Parcial::o($request, 'admin.reputacion', $data, ['resultados' => 'admin._reputacion-lista']);
    }

    public function reputacionDetalle(string $tipo, int $id)
    {
        $response = app(Api\AdminReputacionController::class)->show($tipo, $id);
        abort_if($response->getStatusCode() !== 200, 404);

        return view('admin.reputacion-detalle', $response->getData(true) + compact('tipo', 'id'));
    }

    public function auditoria(Request $request)
    {
        $request->validate(['buscar' => ['nullable', 'string', 'max:100']]);
        $acciones = DB::table('admin_acciones')->leftJoin('users', 'users.id', '=', 'admin_acciones.admin_id')
            ->select('admin_acciones.*', 'users.name as administrador')
            ->when($request->buscar, fn ($q, $v) => $q->where(fn ($q) => $q->where('accion', 'like', '%'.$v.'%')->orWhere('recurso', 'like', '%'.$v.'%')->orWhere('users.name', 'like', '%'.$v.'%')))
            ->orderByDesc('admin_acciones.id')->paginate(30)->withQueryString();
        $n = $acciones->total();
        $cuentaTexto = $n.' '.($n === 1 ? 'acción' : 'acciones');

        return Parcial::o($request, 'admin.auditoria', compact('acciones', 'cuentaTexto'), ['resultados' => 'admin._auditoria-lista']);
    }

    // Adaptador web: todas las mutaciones conservan las reglas de la API.
    public function accion(Request $request, string $accion, int $id = 0)
    {
        $request->validate(['motivo' => ['nullable', 'string', 'max:255']]);
        try {
            $response = $this->ejecutar($request, $accion, $id);
        } catch (HttpException $e) {
            // Otro administrador se adelantó (p. ej. ya aprobó el negocio).
            if ($e->getStatusCode() !== 409) {
                throw $e;
            }

            return back()->with('error', $e->getMessage());
        }
        $request->attributes->set('admin_accion_ok', $response->getStatusCode() < 400);
        // Eliminar, rechazar o borrar una tienda lleva a «Tiendas eliminadas»; restaurarla, a su ficha.
        $destino = match ($accion) {
            'eliminar-negocio', 'descartar-negocio', 'borrar-negocio' => route('admin.negocios.eliminados'),
            'restaurar-negocio' => route('admin.negocio', $id),
            default => null,
        };
        if ($destino) {
            return redirect($destino)->with('ok', $response->getData(true)['message']);
        }

        return back()->with($response->getStatusCode() < 400 ? 'ok' : 'error', $response->getData(true)['message'] ?? 'Guardado.');
    }

    private function ejecutar(Request $request, string $accion, int $id)
    {
        return match ($accion) {
            'suspender' => app(Api\AdminController::class)->suspender($request, User::findOrFail($id)),
            'reactivar' => app(Api\AdminController::class)->reactivar(User::findOrFail($id)),
            'cerrar' => app(Api\AdminPedidoController::class)->cerrar($request, $id),
            'tarifa' => app(Api\AjusteController::class)->actualizar($request),
            'crear-barrio' => app(Api\BarrioController::class)->crear($request),
            'aprobar-barrio' => app(Api\BarrioController::class)->aprobar($id),
            'rechazar-barrio' => app(Api\BarrioController::class)->rechazar($id),
            'aprobar-negocio' => app(Api\AdminController::class)->aprobarNegocio($request, Negocio::findOrFail($id)),
            'rechazar-negocio' => app(Api\AdminController::class)->rechazarNegocio($request, Negocio::findOrFail($id)),
            'eliminar-negocio', 'descartar-negocio', 'restaurar-negocio', 'borrar-negocio' => $this->tienda($request, $accion, Negocio::findOrFail($id)),
            'aprobar-conductor' => app(Api\AdminConductorController::class)->aprobar($request, $id),
            'rechazar-conductor' => app(Api\AdminConductorController::class)->rechazar($request, $id),
            'documentos-conductor' => app(Api\AdminConductorController::class)->documentosRevisados($id),
            'aprobar-domiciliario' => app(Api\AdminDomiciliarioController::class)->aprobar($request, $id),
            'rechazar-domiciliario' => app(Api\AdminDomiciliarioController::class)->rechazar($request, $id),
            'atender-emergencia' => $this->atenderEmergencia($request, $id),
            'crear-categoria' => app(Api\AdminCategoriaController::class)->store($request),
            'editar-categoria' => app(Api\AdminCategoriaController::class)->update($request, $id),
            'eliminar-categoria' => app(Api\AdminCategoriaController::class)->destroy($id),
            'ocultar' => app(Api\AdminResenaController::class)->ocultar($request, $id),
            'restaurar' => app(Api\AdminResenaController::class)->restaurar($request, $id),
            'descartar-reportes' => app(Api\AdminResenaController::class)->descartarReportes($request, $id),
            'anular-evento' => app(Api\AdminReputacionController::class)->anular($request, $id),
            'vetar', 'levantar-veto' => $this->veto($request, $accion, $id),
            default => abort(404),
        };
    }

    /** Eliminar una tienda, rechazarla al revisarla, restaurarla o borrarla para siempre. */
    private function tienda(Request $request, string $accion, Negocio $negocio)
    {
        // El registro de acciones dice de cuál tienda se trataba, aunque ya no exista.
        $request->attributes->set('admin_detalle', ['nombre' => $negocio->nombre]);
        if ($accion === 'restaurar-negocio') {
            $negocio = EliminarNegocio::restaurar($negocio);

            return response()->json(['message' => '«'.$negocio->nombre.'» se restauró'.($negocio->aprobado_at === null ? ' y espera tu revisión.' : ' tal como estaba.')]);
        }
        if ($accion === 'borrar-negocio') {
            return $this->borrarNegocio($request, $negocio);
        }
        $motivo = trim($request->validate(['motivo' => ['required', 'string', 'min:5', 'max:200']], [
            'motivo.required' => 'Escribe el motivo.',
            'motivo.min' => 'Explica un poco más el motivo.',
        ])['motivo']);
        if ($accion === 'descartar-negocio') {
            AprobacionNegocios::rechazarDelTodo($negocio, $request->user(), $motivo);

            return response()->json(['message' => 'Rechazaste «'.$negocio->nombre.'». Le avisamos al dueño con el motivo.']);
        }
        EliminarNegocio::retirar($negocio, $request->user(), $motivo);

        return response()->json(['message' => '«'.$negocio->nombre.'» ya no está en la app. Quedó aquí por si la quieres restaurar.']);
    }

    /** Borrado definitivo: pide el nombre escrito, porque no se puede deshacer. */
    private function borrarNegocio(Request $request, Negocio $negocio)
    {
        $limpio = fn (?string $texto) => mb_strtolower(trim(preg_replace('/\s+/u', ' ', (string) $texto)));
        $request->validate([
            'nombre' => ['required', 'string', 'max:255', function ($campo, $valor, $falla) use ($negocio, $limpio) {
                if ($limpio($valor) !== $limpio($negocio->nombre)) {
                    $falla('El nombre no coincide: escribe «'.$negocio->nombre.'» para confirmar que lo quieres eliminar.');
                }
            }],
        ], ['nombre.required' => 'Escribe el nombre del negocio para confirmar.']);
        EliminarNegocio::definitivamente($negocio);

        return response()->json(['message' => '«'.$negocio->nombre.'» y sus datos se eliminaron definitivamente.']);
    }

    private function veto(Request $request, string $accion, int $id)
    {
        $d = $request->validate(['tipo' => ['required', Rule::in(['negocio', 'domiciliario'])]]);
        $controller = app(Api\AdminReputacionController::class);

        return $accion === 'vetar' ? $controller->suspender($request, $d['tipo'], $id) : $controller->levantarVeto($request, $d['tipo'], $id);
    }
}
