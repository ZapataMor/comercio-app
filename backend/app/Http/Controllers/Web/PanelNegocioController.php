<?php

namespace App\Http\Controllers\Web;

use App\Gestion\Gestion;
use App\Gestion\Inventario;
use App\Gestion\Llegadas;
use App\Gestion\Modulos;
use App\Http\Controllers\Api\CitaController;
use App\Http\Controllers\Controller;
use App\Models\Barrio;
use App\Models\CategoriaCatalogo;
use App\Models\Cita;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\Resena;
use App\Models\Sede;
use App\Models\ServicioGeneral;
use App\Models\TipoProducto;
use App\Rules\Direccion;
use App\Rules\Telefono;
use App\Support\AgendaCitas;
use App\Support\Busqueda;
use App\Support\ClavePin;
use App\Support\Droguerias;
use App\Support\EditorCuentaPago;
use App\Support\EditorProducto;
use App\Support\EditorSabores;
use App\Support\EditorServicio;
use App\Support\ExcelSimple;
use App\Support\FotoOptimizada;
use App\Support\Parcial;
use App\Support\TiempoServicio;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

/**
 * Panel web del negocio (ADR-005). Por ahora:
 * - el núcleo muestra los datos que ya existen en la app y la edición se trae
 *   módulo por módulo (Catálogo y Mi tienda ya se editan aquí),
 * - «Varias sedes» funciona completo,
 * - Inventario vive en InventarioController,
 * - Trabajadores vive en TrabajadoresController,
 * - los módulos en construcción muestran cómo van a estar constituidos.
 */
class PanelNegocioController extends Controller
{
    public function elegir(Request $request): View
    {
        return view('negocio.elegir', ['negocios' => $request->attributes->get('negocios_web')]);
    }

    public function cambiar(Request $request): RedirectResponse
    {
        $id = (int) $request->validate(['negocio_id' => ['required', 'integer']])['negocio_id'];
        abort_unless($request->attributes->get('negocios_web')->contains('id', $id), 403);
        $request->session()->put('negocio_web_id', $id);

        return redirect()->route('negocio.inicio');
    }

    /**
     * El tablero: ventas del día (para quien administra), lo que espera a
     * alguien (pedidos por aceptar, citas por confirmar, reseñas sin
     * responder, agotados) y, por sede, las llegadas del personal y los
     * materiales por acabarse. Cada quien ve solo lo que sus permisos le dan.
     */
    public function inicio(Request $request): View
    {
        $negocio = $this->negocio($request);
        $user = $request->user();
        $hoy = now()->startOfDay();
        $administra = $negocio->administra($user);
        $vePedidos = $negocio->puede($user, 'gestionar_pedidos') || $negocio->puede($user, 'cambiar_estado');
        $citas = Cita::where('negocio_id', $negocio->id)->when(! $administra, fn ($q) => $q->where('profesional_id', $user->id));

        // Ventas: pedidos entregados, por el día en que se entregaron. Sin el
        // domicilio (es del domiciliario): lo que le entra al negocio.
        $ventas = null;
        if ($administra) {
            $porDia = $negocio->pedidos()->where('estado', 'entregado')->where('entregado_at', '>=', $hoy->copy()->subDays(6))
                ->selectRaw('DATE(entregado_at) as dia, SUM(subtotal) as total, COUNT(*) as cuantos')->groupBy('dia')->get()
                ->keyBy(fn ($f) => substr((string) $f->dia, 0, 10));
            $semana = collect(range(6, 0))->map(function (int $atras) use ($hoy, $porDia) {
                $dia = $hoy->copy()->subDays($atras);
                $fila = $porDia->get($dia->format('Y-m-d'));

                return ['dia' => $dia, 'total' => (float) ($fila->total ?? 0), 'cuantos' => (int) ($fila->cuantos ?? 0)];
            });
            $ventas = ['hoy' => $semana->last(), 'ayer' => $semana->get(5), 'semana' => $semana, 'totalSemana' => $semana->sum('total'), 'maximo' => max(1, $semana->max('total'))];
        }

        // Lo que espera a alguien: cada uno con su enlace a donde se atiende.
        $pendientes = array_values(array_filter([
            $vePedidos ? ['texto' => 'Pedidos por aceptar', 'cuenta' => $negocio->pedidos()->where('estado', 'pendiente')->count(), 'url' => route('negocio.pedidos', ['estado' => 'en_curso']), 'urgente' => true] : null,
            ['texto' => 'Citas por confirmar', 'cuenta' => (clone $citas)->where('estado', 'pendiente')->where('inicio', '>', now())->count(), 'url' => route('negocio.agenda'), 'urgente' => true],
            $administra ? ['texto' => 'Reseñas sin responder', 'cuenta' => Resena::visibles()->where('negocio_id', $negocio->id)->whereNull('respuesta')->count(), 'url' => route('negocio.resenas'), 'urgente' => false] : null,
            Gestion::puedeVerModulo($user, $negocio, 'medida') ? ['texto' => 'Visitas para medir sin marcar', 'cuenta' => $negocio->visitasMedida()->sinMarcar()->count(), 'url' => route('negocio.medida.visitas', ['vista' => 'sin_marcar']), 'urgente' => true] : null,
            Gestion::puedeVerModulo($user, $negocio, 'medida') ? ['texto' => 'Reclamos de garantía abiertos', 'cuenta' => $negocio->reclamosGarantia()->abiertos()->count(), 'url' => route('negocio.medida.garantias'), 'urgente' => $negocio->reclamosGarantia()->demorados()->exists()] : null,
            Gestion::puedeVerModulo($user, $negocio, 'medida') ? ['texto' => 'Trabajos a la medida atrasados', 'cuenta' => $negocio->cotizaciones()->atrasados()->count(), 'url' => route('negocio.medida.trabajos', ['vista' => 'atrasados']), 'urgente' => true] : null,
            $negocio->puede($user, 'modificar_inventario') ? ['texto' => 'Productos agotados', 'cuenta' => $negocio->productos()->where('disponible', false)->count(), 'url' => route('negocio.catalogo', ['estado' => 'agotados']), 'urgente' => false] : null,
        ], fn ($p) => $p !== null && $p['cuenta'] > 0));

        // Por sede: llegadas de hoy (módulo Personal) y materiales por acabarse (Inventario).
        $sedes = $negocio->sedes()->where('activa', true)->orderByDesc('principal')->orderBy('nombre')->get();
        // Las llegadas solo si el negocio ya las usa (si no, todos saldrían «sin llegar»).
        $veLlegadas = Gestion::puedeVerModulo($user, $negocio, 'personal') && $negocio->llegadas()->exists();
        $veInventario = Gestion::puedeVerModulo($user, $negocio, 'inventario');
        $porSede = $sedes->map(function (Sede $sede) use ($negocio, $veLlegadas, $veInventario, $sedes) {
            $deEsta = fn ($q) => $sedes->count() > 1 ? $q->where('sede_id', $sede->id) : $q;
            $materiales = $veInventario ? $deEsta($negocio->articulosInventario()->where('tipo', '!=', 'herramienta'))
                ->where(fn ($q) => $q->where('cantidad', '<=', 0)->orWhere(fn ($q) => $q->whereNotNull('minimo')->whereColumn('cantidad', '<=', 'minimo')))->count() : null;

            return [
                'sede' => $sede,
                'llegadas' => $veLlegadas ? Llegadas::tablero($negocio, today(), $sedes->count() > 1 ? $sede : null)['cuentas'] : null,
                'materiales' => $materiales,
            ];
        });

        return view('negocio.inicio', [
            'administra' => $administra,
            'vePedidos' => $vePedidos,
            'ventas' => $ventas,
            'pendientes' => $pendientes,
            'porSede' => $porSede,
            'variasSedes' => $sedes->count() > 1,
            'veLlegadas' => $veLlegadas,
            'veInventario' => $veInventario,
            'equipo' => $negocio->miembrosActivos()->count(),
            'productos' => $negocio->productos()->count(),
            'pedidosHoy' => $negocio->pedidos()->where('created_at', '>=', $hoy)->count(),
            'enCurso' => $negocio->pedidos()->whereIn('estado', Pedido::EN_CURSO)->count(),
            'citasHoy' => (clone $citas)->whereBetween('inicio', [$hoy, $hoy->copy()->endOfDay()])->whereIn('estado', ['pendiente', 'confirmada'])->count(),
            'opcionales' => array_values(array_diff(Gestion::modulosActivos($negocio), Modulos::nucleo())),
            'permisos' => Gestion::permisosDe($user, $negocio),
        ]);
    }

    public function tienda(Request $request): View
    {
        $negocio = $this->negocio($request);
        $administra = $negocio->administra($request->user());

        return view('negocio.tienda', [
            'puedeEditar' => $administra,
            'cuentas' => $administra ? $negocio->cuentasPago()->orderBy('orden')->get() : collect(),
            'tiposNegocio' => $negocio->tiposNegocio()->orderBy('nombre')->pluck('nombre'),
        ]);
    }

    /** Editar la información del negocio y su foto principal (la misma de la app, que aquí sale de portada; solo dueño o administrador). */
    public function guardarTienda(Request $request): RedirectResponse
    {
        $negocio = $this->negocio($request);
        abort_unless($negocio->administra($request->user()), 403, 'Solo el dueño o el administrador del negocio cambia su información.');

        $data = $request->validate([
            'nombre' => ['required', 'string', 'max:255'],
            'descripcion' => ['nullable', 'string', 'max:2000'],
            'direccion' => ['required', 'string', 'max:255', new Direccion],
            'barrio' => ['required', 'string', 'max:100', 'regex:'.Direccion::BARRIO],
            'desde_casa' => ['sometimes', 'boolean'],
            'telefono' => ['nullable', 'string', new Telefono],
            'tiempo_preparacion' => ['required', 'integer', 'min:5', 'max:180'],
            'imagen' => ['nullable', 'image', 'max:4096'],
        ], [
            'barrio.regex' => 'El barrio solo lleva letras, números, puntos y guiones.',
            'imagen.image' => 'La foto del negocio debe ser una imagen.',
            'imagen.max' => 'La foto del negocio no puede pasar de 4 MB.',
        ], [
            'nombre' => 'nombre', 'descripcion' => 'descripción', 'direccion' => 'dirección', 'barrio' => 'barrio',
            'telefono' => 'teléfono', 'tiempo_preparacion' => 'tiempo de preparación', 'imagen' => 'foto del negocio',
        ]);
        unset($data['imagen']);
        // El punto se marca en la app: sin él, nadie sabría a dónde ir a recoger.
        if (! empty($data['desde_casa']) && ! $negocio->tieneUbicacion()) {
            throw ValidationException::withMessages(['desde_casa' => 'Primero marca tu casa en el mapa desde la app, en Mi negocio: solo la verá quien vaya a recoger un pedido o tenga una cita confirmada.']);
        }

        $negocio->update($data);
        Barrio::registrarSiEsNuevo($data['barrio'], $request->user()->id);
        if ($request->hasFile('imagen')) {
            $anterior = $negocio->imagen;
            $negocio->imagen = FotoOptimizada::guardarEn($request->file('imagen'), 'negocios');
            $negocio->save();
            if ($anterior) {
                FotoOptimizada::eliminarCatalogo($anterior);
            }
        }

        return redirect()->route('negocio.tienda')->with('ok', 'Se guardó la información del negocio.');
    }

    /**
     * Crear (sin cuenta) o editar una cuenta para transferencias. Pide la
     * clave de 4 números, como en la app: quien entre a la sesión de un
     * comerciante no puede cambiar el número para quedarse con los pagos.
     */
    public function guardarCuenta(Request $request, ?int $cuenta = null): RedirectResponse
    {
        $negocio = $this->negocio($request);
        abort_unless($negocio->administra($request->user()), 403, 'Solo el dueño o el administrador del negocio maneja las cuentas.');
        $modelo = $cuenta ? $negocio->cuentasPago()->findOrFail($cuenta) : null;

        return $this->conClave($request, function () use ($request, $negocio, $modelo) {
            $datos = EditorCuentaPago::validar($request, $modelo);
            if ($modelo) {
                EditorCuentaPago::actualizar($modelo, $datos, $request->file('qr'), $request->boolean('quitar_qr'));
            } else {
                $modelo = EditorCuentaPago::crear($negocio, $datos, $request->file('qr'));
            }

            return redirect()->route('negocio.tienda')->with('ok', 'Se guardó la cuenta de '.$modelo->nombre().'.');
        });
    }

    public function eliminarCuenta(Request $request, int $cuenta): RedirectResponse
    {
        $negocio = $this->negocio($request);
        abort_unless($negocio->administra($request->user()), 403, 'Solo el dueño o el administrador del negocio maneja las cuentas.');
        $modelo = $negocio->cuentasPago()->findOrFail($cuenta);

        return $this->conClave($request, function () use ($modelo) {
            EditorCuentaPago::eliminar($modelo);

            return redirect()->route('negocio.tienda')->with('ok', 'Se eliminó la cuenta de '.$modelo->nombre().'.');
        });
    }

    /**
     * Revisa la clave y corre `$accion`. Los errores vuelven al formulario sin
     * guardar la clave en la sesión (Laravel la guardaría con el resto).
     */
    private function conClave(Request $request, \Closure $accion): RedirectResponse
    {
        $volver = fn () => back()->withInput($request->except(['pin', 'qr']));
        try {
            ClavePin::comprobar($request->user(), $request->input('pin'));

            return $accion();
        } catch (ValidationException $e) {
            return $volver()->withErrors($e->errors());
        } catch (HttpResponseException) {
            return $volver()->with('error', 'Tu clave quedó bloqueada por intentos fallidos. Desbloquéala en la app con «¿Olvidaste tu clave?».');
        }
    }

    public function catalogo(Request $request): View|Response
    {
        $negocio = $this->negocio($request);
        $buscar = trim((string) $request->query('buscar', ''));
        $estado = $request->query('estado');

        // Con «Inventario y producción», cada producto dice de qué modelo se hace.
        $modelos = Gestion::puedeVerModulo($request->user(), $negocio, 'inventario');
        $query = $negocio->productos()->with(['categoria', 'tipoProducto', 'categoriasCatalogo', ...($modelos ? ['modelo'] : [])])->orderBy('nombre');
        if ($buscar !== '') {
            Busqueda::contieneTodos($query, 'productos.busqueda', Busqueda::terminos($buscar));
        }
        if (in_array($estado, ['disponibles', 'agotados'], true)) {
            $query->where('disponible', $estado === 'disponibles');
        }

        $totalProductos = $negocio->productos()->count();
        $servicios = $negocio->servicios()->with('secciones:id,nombre,activo')->orderBy('nombre')->get();
        // Primero los productos; los servicios si no hay productos o si los piden.
        $pestana = $request->query('pestana') === 'servicios' || ($totalProductos === 0 && $servicios->isNotEmpty()) ? 'servicios' : 'productos';
        if ($buscar !== '' || $estado) {
            $pestana = 'productos';
        }

        // Filtros, páginas y cambios en vivo sin recargar (panel-parcial.js): con
        // ?parcial= llegan solo los productos o solo los servicios, con los mismos datos.
        $productos = $query->paginate(24, ['*'], 'productos')->withQueryString();
        $filtrado = $buscar !== '' || in_array($estado, ['disponibles', 'agotados'], true);
        $de = fn (int $n) => $n.' '.($n === 1 ? 'producto' : 'productos');

        return Parcial::o($request, 'negocio.catalogo', [
            'productos' => $productos,
            'filtrado' => $filtrado,
            'cuentaTexto' => $filtrado ? $productos->total().' de '.$de($totalProductos) : $de($totalProductos),
            'totalProductos' => $totalProductos,
            'buscar' => $buscar,
            'estado' => $estado,
            'servicios' => $servicios,
            'pestana' => $pestana,
            'campos' => $negocio->plantillaGestion?->campos_producto ?? [],
            'puedeEditar' => $negocio->puede($request->user(), 'modificar_inventario'),
            'categorias' => $negocio->categorias()->orderBy('nombre')->get(['id', 'nombre']),
            'listasSabores' => $negocio->listasSabores()->withCount('productos')->orderBy('nombre')->get(),
            'tipos' => TipoProducto::orderBy('orden')->orderBy('nombre')->get()->reject(fn (TipoProducto $t) => $t->id === Droguerias::tipoOculto())->values(),
            'categoriasCatalogo' => CategoriaCatalogo::orderBy('nombre')->get(['id', 'nombre']),
            'modelosActivos' => $modelos,
            'seccionesServicio' => ServicioGeneral::orderBy('nombre')->get(['id', 'nombre', 'grupo', 'activo'])->groupBy('grupo'),
        ], [
            'resultados' => 'negocio._catalogo_productos',
            'servicios' => 'negocio._catalogo_servicios',
        ]);
    }

    /** Crear (sin producto) o editar un producto del catálogo desde la web. */
    public function guardarProducto(Request $request, ?int $producto = null): RedirectResponse
    {
        $negocio = $this->negocio($request);
        abort_unless($negocio->puede($request->user(), 'modificar_inventario'), 403, 'No tienes permiso para cambiar el catálogo.');
        $modelo = $producto ? $negocio->productos()->findOrFail($producto) : null;

        $request->merge($this->datosDeFormulario($request));
        // «Nueva lista» en los sabores: se crea al final, con el producto ya revisado.
        $listaNueva = $request->boolean('con_sabores') && $request->input('lista_sabores') === 'nueva' ? $this->validarListaNueva($request, $negocio) : null;
        $data = $request->validate(EditorProducto::reglas($negocio, creando: $modelo === null), EditorProducto::mensajes(), [
            'nombre' => 'nombre', 'precio' => 'precio', 'tipo_producto_id' => 'tipo de producto',
            'categoria_id' => 'sección', 'imagen' => 'imagen', 'descripcion' => 'descripción',
            'minutos_preparacion' => 'tiempo de preparación o empaque',
        ]);

        // Unidades en stock: vacío = no se lleva la cuenta.
        $existencias = Inventario::leerNumero($request->input('existencias'));
        if ($existencias !== null && (! is_numeric($existencias) || $existencias < 0 || $existencias > 99999999)) {
            throw ValidationException::withMessages(['existencias' => 'Las unidades en stock deben ser un número, por ejemplo 3 (o vacío si no llevas la cuenta).']);
        }

        if ($listaNueva) {
            $data['lista_sabores_id'] = EditorSabores::guardar($negocio, $listaNueva)->id;
        }
        if ($modelo) {
            EditorProducto::actualizar($modelo, $data, $request->file('imagen'));
        } else {
            $modelo = EditorProducto::crear($negocio, $data, $request->file('imagen'));
        }
        if ($request->has('existencias')) {
            $modelo->forceFill(['existencias' => $existencias === null ? null : round((float) $existencias, 3)])->save();
        }

        return redirect()->to(url()->previous())->with('ok', 'Se guardó «'.$modelo->nombre.'».');
    }

    /** La lista de sabores escrita en el mismo formulario del producto. */
    private function validarListaNueva(Request $request, Negocio $negocio): array
    {
        $datos = ['nombre' => trim((string) $request->input('lista_nueva_nombre')), 'sabores' => $this->saboresDeFormulario($request)];

        return Validator::make($datos, EditorSabores::reglas($negocio), EditorSabores::mensajes())->validate();
    }

    /** @return array<int, array{nombre: string, disponible: bool}> */
    private function saboresDeFormulario(Request $request): array
    {
        $hay = array_map('strval', array_filter((array) $request->input('hay_lista', []), 'is_scalar'));

        return collect((array) $request->input('sabores_lista', []))->filter(fn ($s) => is_scalar($s) && trim((string) $s) !== '')
            ->map(fn ($s) => ['nombre' => trim((string) $s), 'disponible' => in_array((string) $s, $hay, true)])->values()->all();
    }

    /** Crear (sin lista) o editar una lista de sabores: nombre, sabores y cuáles hay. */
    public function guardarSabores(Request $request, ?int $lista = null): RedirectResponse
    {
        $negocio = $this->negocio($request);
        abort_unless($negocio->puede($request->user(), 'modificar_inventario'), 403, 'No tienes permiso para cambiar el catálogo.');
        $modelo = $lista ? $negocio->listasSabores()->findOrFail($lista) : null;
        $datos = ['nombre' => trim((string) $request->input('nombre')), 'sabores' => $this->saboresDeFormulario($request)];
        $guardada = EditorSabores::guardar($negocio, Validator::make($datos, EditorSabores::reglas($negocio, $modelo), EditorSabores::mensajes())->validate(), $modelo);

        return redirect()->route('negocio.catalogo')->with('ok', 'Se guardó «'.$guardada->nombre.'».');
    }

    /** Los productos que la usaban siguen a la venta, ya sin elegir sabor. */
    public function eliminarSabores(Request $request, int $lista): RedirectResponse
    {
        $negocio = $this->negocio($request);
        abort_unless($negocio->puede($request->user(), 'modificar_inventario'), 403, 'No tienes permiso para cambiar el catálogo.');
        $modelo = $negocio->listasSabores()->findOrFail($lista);
        $modelo->delete();

        return redirect()->route('negocio.catalogo')->with('ok', 'Se eliminó «'.$modelo->nombre.'».');
    }

    /**
     * El tiempo de entrega se escribe como número y unidad («3» «días») y se
     * guarda en minutos; vacío, el trabajo termina en la misma cita.
     *
     * @return array{entrega_minutos?: int|string|null}
     */
    private function entregaDeFormulario(Request $request): array
    {
        if (! $request->has('entrega_cantidad')) {
            return [];
        }
        $cantidad = trim((string) $request->input('entrega_cantidad'));
        $minutos = TiempoServicio::UNIDADES[(string) $request->input('entrega_unidad')][0] ?? null;

        return ['entrega_minutos' => match (true) {
            $cantidad === '' => null,
            // Lo que no es un número entero llega tal cual a la validación, que lo explica.
            ! ctype_digit($cantidad) || strlen($cantidad) > 6 || ! $minutos => 'x',
            default => (int) $cantidad * $minutos,
        }];
    }

    /**
     * Añadir (sin servicio) o editar un servicio desde la pestaña Servicios del
     * catálogo, con las mismas reglas que la app. Al editar, las fotos que se
     * desmarcan se borran y las nuevas se suman.
     */
    public function guardarServicio(Request $request, ?int $servicio = null): RedirectResponse
    {
        $negocio = $this->negocio($request);
        abort_unless($negocio->puede($request->user(), 'modificar_inventario'), 403, 'No tienes permiso para cambiar el catálogo.');
        $modelo = $servicio ? $negocio->servicios()->findOrFail($servicio) : null;

        $precio = preg_replace('/\D/', '', (string) $request->input('precio', ''));
        $request->merge([
            'precio' => $precio === '' ? null : (int) $precio,
            'disponible' => $request->boolean('disponible'),
            'permite_citas' => $request->boolean('permite_citas'),
            // Sin ninguna casilla marcada el campo no llega: se quitan todas.
            'secciones' => array_values((array) $request->input('secciones', [])),
        ] + $this->entregaDeFormulario($request) + $this->personalizacionDeFormulario($request));
        if ($modelo) {
            // Las casillas desmarcadas no llegan: sin ninguna, no se conserva ninguna foto.
            $request->merge(['conservar_imagenes' => array_values(array_filter((array) $request->input('conservar_imagenes', []), 'is_string'))]);
            $cuantas = count($request->input('conservar_imagenes')) + count($request->file('imagenes', []));
            if ($cuantas > EditorServicio::MAX_FOTOS) {
                throw ValidationException::withMessages(['imagenes' => 'Puedes mostrar hasta '.EditorServicio::MAX_FOTOS.' fotos por servicio: quita alguna antes de subir más.']);
            }
        }
        $guardado = EditorServicio::guardar($request, $negocio, $modelo);

        return redirect()->route('negocio.catalogo', ['pestana' => 'servicios'])
            ->with('ok', $modelo ? 'Se guardó el servicio «'.$guardado->nombre.'».' : 'Se añadió el servicio «'.$guardado->nombre.'».');
    }

    /** Disponible o pausado (los clientes no lo ven ni lo agendan). Sin valor, se cambia al contrario. */
    public function disponibilidadServicio(Request $request, int $servicio): RedirectResponse
    {
        $negocio = $this->negocio($request);
        abort_unless($negocio->puede($request->user(), 'modificar_inventario'), 403, 'No tienes permiso para cambiar el catálogo.');
        $modelo = $negocio->servicios()->findOrFail($servicio);
        $modelo->update(['disponible' => $request->has('disponible') ? $request->boolean('disponible') : ! $modelo->disponible]);

        return redirect()->route('negocio.catalogo', ['pestana' => 'servicios'])
            ->with('ok', '«'.$modelo->nombre.'» quedó '.($modelo->disponible ? 'disponible.' : 'pausado.'));
    }

    /** Como en la app: se borra con sus fotos; las citas que tenía lo conservan por nombre (servicio_id queda vacío). */
    public function eliminarServicio(Request $request, int $servicio): RedirectResponse
    {
        $negocio = $this->negocio($request);
        abort_unless($negocio->puede($request->user(), 'modificar_inventario'), 403, 'No tienes permiso para cambiar el catálogo.');
        $modelo = $negocio->servicios()->findOrFail($servicio);
        $fotos = $modelo->galeria ?? [];
        $modelo->delete();
        foreach ($fotos as $foto) {
            Storage::disk('public')->delete(substr($foto, strlen('/storage/')));
        }

        return redirect()->route('negocio.catalogo', ['pestana' => 'servicios'])->with('ok', 'Se eliminó el servicio «'.$modelo->nombre.'».');
    }

    /**
     * Disponible o agotado. El switch de cada tarjeta manda el valor
     * (`disponible`) y espera JSON; sin valor, se cambia al contrario.
     */
    public function disponibilidadProducto(Request $request, int $producto): RedirectResponse|JsonResponse
    {
        $negocio = $this->negocio($request);
        abort_unless($negocio->puede($request->user(), 'modificar_inventario'), 403, 'No tienes permiso para cambiar el catálogo.');
        $modelo = $negocio->productos()->findOrFail($producto);
        $disponible = $request->has('disponible') ? $request->boolean('disponible') : ! $modelo->disponible;
        $modelo->update(['disponible' => $disponible]);
        $mensaje = '«'.$modelo->nombre.'» quedó '.($modelo->disponible ? 'disponible.' : 'agotado.');

        if ($request->expectsJson()) {
            return response()->json(['disponible' => $modelo->disponible, 'message' => $mensaje]);
        }

        return back()->with('ok', $mensaje);
    }

    /** Borrado suave, como en la app: no rompe el historial de pedidos. */
    public function eliminarProducto(Request $request, int $producto): RedirectResponse
    {
        $negocio = $this->negocio($request);
        abort_unless($negocio->puede($request->user(), 'modificar_inventario'), 403, 'No tienes permiso para cambiar el catálogo.');
        $modelo = $negocio->productos()->findOrFail($producto);
        $modelo->delete();

        return back()->with('ok', 'Se eliminó «'.$modelo->nombre.'».');
    }

    /**
     * Lleva el formulario web a los campos de la app: listas que se agregan
     * una por una (ingredientes, obligatorios, colores, otros nombres), «se
     * vende por» y el precio con puntos.
     *
     * @return array<string, mixed>
     */
    private function datosDeFormulario(Request $request): array
    {
        $lista = fn (string $campo) => array_values(array_unique(array_filter(
            array_map(fn ($v) => trim((string) $v), array_filter((array) $request->input($campo, []), 'is_scalar')),
            'strlen'
        )));
        $venta = ['cantidad' => ['cantidad', 'unidad'], 'kilos' => ['peso', 'kg'], 'libras' => ['peso', 'libra']][$request->input('venta')] ?? ['cantidad', 'unidad'];
        $precio = preg_replace('/\D/', '', (string) $request->input('precio', ''));
        // Minutos de preparación o empaque: solo si vinieron (al crear son obligatorios).
        $minutos = $request->has('minutos_preparacion')
            ? ['minutos_preparacion' => ($m = preg_replace('/\D/', '', (string) $request->input('minutos_preparacion'))) === '' ? null : (int) $m]
            : [];

        // Sabores: solo si el formulario los trae (una página abierta de antes no los borra).
        $sabores = $request->has('sabores_presente') ? [
            'lista_sabores_id' => $request->boolean('con_sabores') && ctype_digit((string) $request->input('lista_sabores')) ? (int) $request->input('lista_sabores') : null,
            'porciones_sabor' => $request->boolean('con_sabores') ? $request->input('porciones_sabor') : null,
            'unidad_sabor' => $request->boolean('con_sabores') ? $request->input('unidad_sabor') : null,
        ] : [];

        return $minutos + $sabores + $this->personalizacionDeFormulario($request) + [
            'precio' => $precio === '' ? null : (int) $precio,
            'categoria_id' => $request->input('categoria_id') ?: null,
            'atributos' => $lista('atributos_lista'),
            'colores' => $lista('colores_lista'),
            'ingredientes_fijos' => $lista('fijos_lista'),
            'nombres_alternos' => $lista('otros_nombres_lista'),
            'extras' => collect($request->input('extras_lista', []))
                ->filter(fn ($e) => is_array($e) && trim((string) ($e['nombre'] ?? '')) !== '')
                ->map(fn ($e) => ['nombre' => $e['nombre'], 'precio' => (int) preg_replace('/\D/', '', (string) ($e['precio'] ?? '0')), 'con_sabor' => ! empty($e['con_sabor'])])
                ->values()->all(),
            'categorias_catalogo' => array_map('intval', (array) $request->input('categorias_marcadas', [])),
            'tipo_venta' => $venta[0],
            'unidad_medida' => $venta[1],
            'disponible' => $request->boolean('disponible'),
        ];
    }

    /**
     * Las características que elige el cliente, como las espera Personalizacion:
     * precios sin puntos y casillas en sí o no. Vacío si el formulario no las
     * trae (una página abierta de antes no las borra).
     *
     * @return array{personalizacion?: array<int, array<string, mixed>>}
     */
    private function personalizacionDeFormulario(Request $request): array
    {
        if (! $request->has('personalizacion_presente')) {
            return [];
        }
        $texto = fn (mixed $v) => is_scalar($v) ? (string) $v : '';
        $entero = fn (mixed $v) => ($n = preg_replace('/\D/', '', $texto($v))) === '' ? null : (int) $n;

        return ['personalizacion' => collect((array) $request->input('personalizacion', []))->filter(fn ($c) => is_array($c))
            ->map(fn (array $c) => [
                'nombre' => $texto($c['nombre'] ?? ''), 'tipo' => $texto($c['tipo'] ?? ''),
                'obligatoria' => ! empty($c['obligatoria']), 'maximo' => $entero($c['maximo'] ?? null) ?: null,
                'opciones' => collect((array) ($c['opciones'] ?? []))->filter(fn ($o) => is_array($o) && trim($texto($o['nombre'] ?? '')) !== '')
                    ->map(fn (array $o) => ['nombre' => $texto($o['nombre']), 'precio' => $entero($o['precio'] ?? null), 'disponible' => ! empty($o['disponible'])])
                    ->values()->all(),
            ])->values()->all()];
    }

    public function pedidos(Request $request): View|Response
    {
        $negocio = $this->negocio($request);
        $this->autorizarPedidos($request, $negocio);
        ['query' => $query, 'estado' => $estado, 'dia' => $dia, 'buscar' => $buscar] = $this->pedidosFiltrados($request, $negocio);
        $query->with(['cliente', 'domiciliario', 'items', 'calificacion'])->latest()->latest('id');

        // Filtros, páginas y cambios en vivo sin recargar (panel-parcial.js): con
        // ?parcial=resultados llegan solo las tarjetas, con los mismos datos.
        $pedidos = $query->paginate(30)->withQueryString();
        $filtrado = $estado || $dia || $buscar !== '';
        $de = fn (int $n) => $n.' '.($n === 1 ? 'pedido' : 'pedidos');
        $total = $filtrado ? $negocio->pedidos()->count() : $pedidos->total();

        return Parcial::o($request, 'negocio.pedidos', [
            'pedidos' => $pedidos,
            'filtrado' => $filtrado,
            'cuentaTexto' => $filtrado ? $pedidos->total().' de '.$de($total) : $de($total),
            // A quién se le asignó cada pedido desde Trabajadores.
            'asignados' => $negocio->tareas()->whereIn('pedido_id', $pedidos->pluck('id'))->with('trabajador')->get()->groupBy('pedido_id'),
            'estado' => $estado,
            'dia' => $dia,
            'buscar' => $buscar,
            // Para marcar en el calendario los días con pedidos (último año).
            'diasConPedidos' => $negocio->pedidos()->where('created_at', '>=', now()->subYear()->startOfDay())
                ->selectRaw('DATE(created_at) as dia, COUNT(*) as total')->groupBy('dia')->pluck('total', 'dia')
                ->mapWithKeys(fn ($total, $d) => [substr((string) $d, 0, 10) => (int) $total]),
        ], ['resultados' => 'negocio._pedidos_resultados']);
    }

    /**
     * Los pedidos en Excel, con los mismos filtros de la lista: una hoja con
     * cada pedido y otra con lo que se vendió en cada uno. El total incluye
     * el domicilio; no es la utilidad del negocio.
     */
    public function exportarPedidos(Request $request): \Symfony\Component\HttpFoundation\BinaryFileResponse
    {
        $negocio = $this->negocio($request);
        $this->autorizarPedidos($request, $negocio);
        ['query' => $query, 'estado' => $estado, 'dia' => $dia] = $this->pedidosFiltrados($request, $negocio);
        // lazyById recorre por id (del más viejo al más nuevo) sin cargar todo a la vez.
        $query->with(['cliente', 'domiciliario', 'items']);

        $pedidos = [];
        $lineas = [];
        foreach ($query->lazyById(500) as $p) {
            $cliente = trim(($p->cliente?->name ?? '').' '.($p->cliente?->apellidos ?? '')) ?: 'Cliente';
            $pedidos[] = [
                $p->codigo ?? '#'.$p->id, $p->created_at->format('d/m/Y'), $p->created_at->format('H:i'),
                Pedido::ESTADO_LABEL[$p->estado] ?? $p->estado, $cliente, $p->telefono_contacto ?: ($p->cliente?->telefono ?? ''),
                $p->direccion_entrega ?? '', (int) $p->items->sum('cantidad'), (float) $p->subtotal, (float) $p->costo_domicilio,
                (float) $p->total, $p->metodo_pago === 'transferencia' ? 'Transferencia' : 'Efectivo',
                $p->domiciliario ? trim($p->domiciliario->name.' '.$p->domiciliario->apellidos) : '',
                $p->estado === 'cancelado' ? (string) $p->motivo_cancelacion : '',
            ];
            foreach ($p->items as $i) {
                $lineas[] = [$p->codigo ?? '#'.$p->id, $p->created_at->format('d/m/Y'), $i->nombre, (string) ($i->detalle() ?? ''),
                    (float) $i->cantidad, (float) $i->precio, (float) $i->subtotal(), Pedido::ESTADO_LABEL[$p->estado] ?? $p->estado];
            }
        }

        $nombre = 'pedidos-'.Str::slug($negocio->nombre)
            .($dia ? '-'.$dia->format('Y-m-d') : '')
            .($estado ? '-'.str_replace('_', '-', $estado) : '')
            .'-'.now()->format('Y-m-d').'.xlsx';

        return ExcelSimple::descargar($nombre, [
            'Pedidos' => [
                'columnas' => ['Código', 'Fecha', 'Hora', 'Estado', 'Cliente', 'Teléfono', 'Dirección', 'Unidades', 'Subtotal', 'Domicilio', 'Total', 'Pago', 'Domiciliario', 'Motivo de cancelación'],
                'filas' => $pedidos,
                'anchos' => [12, 11, 7, 16, 24, 14, 30, 9, 12, 11, 12, 14, 22, 30],
            ],
            'Productos vendidos' => [
                'columnas' => ['Pedido', 'Fecha', 'Producto', 'Detalle', 'Cantidad', 'Precio', 'Subtotal', 'Estado del pedido'],
                'filas' => $lineas,
                'anchos' => [12, 11, 30, 30, 9, 12, 12, 16],
            ],
        ]);
    }

    private function autorizarPedidos(Request $request, Negocio $negocio): void
    {
        $user = $request->user();
        abort_unless($negocio->puede($user, 'gestionar_pedidos') || $negocio->puede($user, 'cambiar_estado'), 403, 'No tienes permiso para ver los pedidos.');
    }

    /**
     * Los pedidos del negocio con los filtros de la lista (estado, día y
     * búsqueda por código, cliente o teléfono). La lista y el Excel usan la misma.
     *
     * @return array{query: \Illuminate\Database\Eloquent\Builder|\Illuminate\Database\Eloquent\Relations\HasMany, estado: ?string, dia: ?Carbon, buscar: string}
     */
    private function pedidosFiltrados(Request $request, Negocio $negocio): array
    {
        $estado = $request->query('estado');
        $estado = in_array($estado, ['en_curso', 'entregados', 'cancelados'], true) ? $estado : null;
        $buscar = trim((string) $request->query('buscar', ''));
        $dia = null;
        if (is_string($request->query('dia')) && preg_match('/\A\d{4}-\d{2}-\d{2}\z/', $request->query('dia'))) {
            try {
                $dia = Carbon::createFromFormat('!Y-m-d', $request->query('dia'));
            } catch (\Throwable) {
                $dia = null;
            }
        }

        $query = $negocio->pedidos();
        match ($estado) {
            'en_curso' => $query->whereIn('estado', Pedido::EN_CURSO),
            'entregados' => $query->where('estado', 'entregado'),
            'cancelados' => $query->where('estado', 'cancelado'),
            default => null,
        };
        if ($dia) {
            $query->whereBetween('created_at', [$dia->copy()->startOfDay(), $dia->copy()->endOfDay()]);
        }
        if ($buscar !== '') {
            $digitos = preg_replace('/\D/', '', $buscar);
            $query->where(fn ($q) => $q->where('codigo', 'like', '%'.strtoupper($buscar).'%')
                ->when(strlen($digitos) >= 4, fn ($q) => $q->orWhere('telefono_contacto', 'like', '%'.$digitos.'%'))
                ->orWhereHas('cliente', fn ($c) => $c->where('name', 'like', '%'.$buscar.'%')));
        }

        return ['query' => $query, 'estado' => $estado, 'dia' => $dia, 'buscar' => $buscar];
    }

    public function agenda(Request $request): View|Response
    {
        $negocio = $this->negocio($request);
        $user = $request->user();
        $administra = $negocio->administra($user);
        // Como en la app: antes de mostrar, se vencen las solicitudes sin respuesta y las inasistencias.
        AgendaCitas::vencer(negocioId: $negocio->id);
        AgendaCitas::cancelarInasistencias(negocioId: $negocio->id);

        $citas = Cita::where('negocio_id', $negocio->id)->where('inicio', '>=', now()->startOfDay())
            // Cada trabajador ve sus citas; el dueño y el administrador, todas (como en la app).
            ->when(! $administra, fn ($q) => $q->where('profesional_id', $user->id))
            ->with('profesional')
            // Primero las solicitudes por responder; luego por hora.
            ->orderByRaw("CASE WHEN estado = 'pendiente' THEN 0 ELSE 1 END")->orderBy('inicio')->orderBy('id')
            ->paginate(30);
        $n = $citas->total();
        $esMiembro = $negocio->esMiembroActivo($user);

        // Páginas y cambios en vivo sin recargar (panel-parcial.js): con
        // ?parcial=resultados llega solo la tabla, con la misma consulta.
        return Parcial::o($request, 'negocio.agenda', [
            'citas' => $citas,
            'cuentaTexto' => $n.' '.($n === 1 ? 'cita próxima' : 'citas próximas'),
            'administra' => $administra,
            'yo' => $user,
            // Atender citas es de los miembros del equipo (el dueño también lo es).
            'puedeAtender' => $esMiembro,
            'servicios' => $esMiembro ? $negocio->servicios()->where('disponible', true)->where('permite_citas', true)->orderBy('nombre')->get(['id', 'nombre', 'duracion_minutos', 'entrega_minutos']) : collect(),
            'profesionales' => $administra ? $negocio->miembrosActivos()->whereNull('users.suspendido_at')->orderBy('name')->get(['users.id', 'name', 'apellidos']) : collect([$user]),
            // Las visitas para medir (Pedidos a la medida) también ocupan al equipo: se ven aquí.
            'visitas' => Gestion::puedeVerModulo($user, $negocio, 'medida')
                ? $negocio->visitasMedida()->pendientes()->where('inicio', '>=', today())
                    ->when(! $administra, fn ($q) => $q->where('trabajador_id', $user->id))
                    ->with('trabajador:id,name,apellidos')->orderBy('inicio')->limit(10)->get()
                : collect(),
        ], ['resultados' => 'negocio._agenda_resultados']);
    }

    /** Agendar una cita presencial (queda confirmada). El trabajador, a su nombre; a otro, el dueño o el administrador. */
    public function crearCita(Request $request): RedirectResponse
    {
        $negocio = $this->negocio($request);
        if ($request->input('profesional_id') === 'yo' || (! $negocio->administra($request->user()) && ! $request->filled('profesional_id'))) {
            $request->merge(['profesional_id' => $request->user()->id]);
        }
        $request->merge(['cliente_telefono' => $request->filled('cliente_telefono') ? $request->input('cliente_telefono') : null]);

        return $this->conReglasDeCitas($request, function () use ($request, $negocio) {
            $respuesta = app(CitaController::class)->presencial($request, $negocio);
            $cita = $respuesta->getData(true)['cita'] ?? [];
            // Para el aviso en vivo (EnVivo lee el id de aquí).
            $request->attributes->set('cita_id', (int) ($cita['id'] ?? 0));

            return 'Se agendó la cita de '.$request->input('cliente_nombre').'.';
        });
    }

    /** Confirmar, rechazar, cancelar o completar una cita. */
    public function estadoCita(Request $request, int $id): RedirectResponse
    {
        $negocio = $this->negocio($request);

        return $this->conReglasDeCitas($request, function () use ($request, $negocio, $id) {
            app(CitaController::class)->actualizar($request, $negocio, $id);

            return match ($request->input('estado')) {
                'confirmada' => 'Cita confirmada. Le avisamos al cliente.',
                'rechazada' => 'Solicitud rechazada. Le avisamos al cliente.',
                'cancelada' => 'Cita cancelada. Le avisamos al cliente.',
                default => 'Cita completada.',
            };
        });
    }

    /** El cliente llegó a la cita. */
    public function llegadaCita(Request $request, int $id): RedirectResponse
    {
        $negocio = $this->negocio($request);

        return $this->conReglasDeCitas($request, function () use ($request, $negocio, $id) {
            app(CitaController::class)->llegada($request, $negocio, $id);

            return 'Se registró la llegada del cliente.';
        });
    }

    /** Pasar la cita a otro trabajador (solo el dueño o el administrador). */
    public function reasignarCita(Request $request, int $id): RedirectResponse
    {
        $negocio = $this->negocio($request);

        return $this->conReglasDeCitas($request, function () use ($request, $negocio, $id) {
            app(CitaController::class)->reasignar($request, $negocio, $id);

            return 'Cita reasignada. Le avisamos al cliente.';
        });
    }

    /**
     * Corre una acción de la agenda con las reglas de la app (Api\CitaController)
     * y vuelve a la agenda: con el aviso de éxito, o con el motivo por el que
     * no se pudo (cita que ya cambió, horario ocupado, sin permiso…).
     */
    private function conReglasDeCitas(Request $request, \Closure $accion): RedirectResponse
    {
        $volver = fn () => redirect()->route('negocio.agenda')->withInput($request->except('_token'));
        try {
            return redirect()->route('negocio.agenda')->with('ok', $accion());
        } catch (ValidationException $e) {
            return $volver()->withErrors($e->errors());
        } catch (ModelNotFoundException) {
            return $volver()->with('error', 'Esa cita o ese servicio ya no existe. Actualiza la agenda.');
        } catch (HttpExceptionInterface $e) {
            $mensaje = $e->getMessage();

            return $volver()->with('error', $mensaje !== '' ? $mensaje : 'No tienes permiso para hacer esto en la agenda.');
        }
    }

    public function resenas(Request $request): View|Response
    {
        $negocio = $this->negocio($request);
        // Las reseñas de un mismo pedido tienen la misma hora: el id desempata
        // para que una reseña no salga en dos páginas (o en ninguna).
        // Solo las visibles, como en la app: las que ocultó Vitrina no se muestran ni se responden.
        $resenas = Resena::visibles()->where('negocio_id', $negocio->id)->with(['user', 'producto'])
            ->latest()->latest('id')->paginate(30);
        $n = $resenas->total();

        // Páginas y reseñas nuevas sin recargar (panel-parcial.js): con
        // ?parcial=resultados llega solo la lista, con la misma consulta.
        return Parcial::o($request, 'negocio.resenas', [
            'resenas' => $resenas,
            'cuentaTexto' => $n.' '.($n === 1 ? 'reseña' : 'reseñas'),
            'puedeResponder' => $negocio->administra($request->user()),
        ], ['resultados' => 'negocio._resenas_resultados']);
    }

    /**
     * Responder una reseña, con las mismas reglas que la app: solo el dueño o
     * el administrador del negocio, una sola vez y sin editarla después.
     */
    public function responderResena(Request $request, int $resena): RedirectResponse
    {
        $negocio = $this->negocio($request);
        abort_unless($negocio->administra($request->user()), 403, 'Solo el dueño o el administrador del negocio responde las reseñas.');
        $modelo = Resena::visibles()->where('negocio_id', $negocio->id)->findOrFail($resena);

        $datos = $request->validate(
            ['respuesta' => ['required', 'string', 'max:500']],
            ['respuesta.required' => 'Escribe tu respuesta.', 'respuesta.max' => 'La respuesta no puede pasar de 500 caracteres.'],
        );

        // Condicional: dos envíos seguidos (o la app y la web a la vez) no se pisan la respuesta.
        $guardada = Resena::whereKey($modelo->id)->whereNull('respuesta')->update([
            'respuesta' => trim($datos['respuesta']),
            'respondida_at' => now(),
        ]);
        if (! $guardada) {
            return back()->with('error', 'Esta reseña ya tiene tu respuesta.');
        }

        return back()->with('ok', 'Se publicó tu respuesta.');
    }

    // --------------------------------------------------------------- Sedes

    public function sedes(Request $request): View
    {
        $negocio = $this->negocio($request);
        $puedeEditar = Gestion::puede($request->user(), $negocio, 'sedes.gestionar') || $negocio->administra($request->user());
        abort_unless($puedeEditar || Gestion::puedeVerModulo($request->user(), $negocio, 'sedes'), 403, 'No tienes permiso para ver las sedes.');

        return view('negocio.sedes', [
            'sedes' => $negocio->sedes()->orderByDesc('activa')->orderByDesc('principal')->orderBy('nombre')->get(),
            'variasSedes' => Gestion::tieneModulo($negocio, 'sedes'),
            'puedeEditar' => $puedeEditar,
            'editar' => $request->query('editar') ? $negocio->sedes()->find($request->query('editar')) : null,
        ]);
    }

    public function guardarSede(Request $request, ?Sede $sede = null): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $user = $request->user();
        abort_unless(Gestion::puede($user, $negocio, 'sedes.gestionar') || $negocio->administra($user), 403, 'No tienes permiso para cambiar las sedes.');
        abort_if($sede && $sede->negocio_id !== $negocio->id, 404);

        $datos = $request->validate([
            'nombre' => ['required', 'string', 'max:80', Rule::unique('sedes', 'nombre')->where('negocio_id', $negocio->id)->ignore($sede?->id)],
            'tipo' => ['required', Rule::in(array_keys(Sede::TIPOS))],
            'direccion' => ['nullable', 'string', 'max:255'],
            'barrio' => ['nullable', 'string', 'max:120'],
            'telefono' => ['nullable', 'string', 'max:20'],
            'factura' => ['boolean'],
            'principal' => ['boolean'],
            'activa' => ['boolean'],
        ]);
        $datos['factura'] = $request->boolean('factura');
        $datos['principal'] = $request->boolean('principal');
        $datos['activa'] = $sede ? $request->boolean('activa') : true;

        $activasDespues = $negocio->sedes()->where('activa', true)->when($sede, fn ($q) => $q->whereKeyNot($sede->id))->count() + ($datos['activa'] ? 1 : 0);
        if ($activasDespues > 1 && ! Gestion::tieneModulo($negocio, 'sedes')) {
            return back()->withInput()->with('error', 'Para tener más de una sede activa el negocio necesita el módulo «Varias sedes». Pídeselo a Vitrina.');
        }
        if ($activasDespues === 0) {
            return back()->withInput()->with('error', 'El negocio necesita al menos una sede activa.');
        }
        if ($sede?->principal && ! $datos['activa']) {
            return back()->withInput()->with('error', 'La sede principal no se puede desactivar: primero marca otra como principal.');
        }

        DB::transaction(function () use ($negocio, $sede, $datos) {
            if ($datos['principal']) {
                $negocio->sedes()->update(['principal' => false]);
                $datos['activa'] = true;
            } elseif ($sede?->principal) {
                $datos['principal'] = true; // siempre queda una principal
            }
            $sede ? $sede->update($datos) : $negocio->sedes()->create($datos);
            if (! $negocio->sedes()->where('principal', true)->exists()) {
                $negocio->sedes()->where('activa', true)->oldest()->first()?->update(['principal' => true]);
            }
        });

        return redirect()->route('negocio.sedes')->with('ok', 'Sede guardada.');
    }

    // ------------------------------------------- Módulos en construcción

    public function modulo(Request $request, string $modulo): View|RedirectResponse
    {
        $negocio = $this->negocio($request);
        abort_unless(Modulos::existe($modulo), 404);
        if ($modulo === 'inicio' || Route::has('negocio.'.$modulo)) {
            return redirect()->route('negocio.'.$modulo);
        }
        abort_unless(Gestion::puedeVerModulo($request->user(), $negocio, $modulo), 403, 'Este módulo no está activo o no tienes permiso.');
        // Personal y Pagos viven como pestañas de Trabajadores: los enlaces viejos llevan allá.
        if ($padre = Modulos::dentroDe($modulo)) {
            return redirect()->route('negocio.'.$padre, ['pestana' => array_key_first(Modulos::get($modulo)['pestanas'])]);
        }

        return view('negocio.modulo', [
            'clave' => $modulo,
            'modulo' => Modulos::get($modulo),
            'permisos' => array_intersect(array_keys(Modulos::get($modulo)['permisos']), Gestion::permisosDe($request->user(), $negocio)),
        ]);
    }

    private function negocio(Request $request): Negocio
    {
        return $request->attributes->get('negocio_web');
    }
}
