<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Middleware\InformacionLimitada;
use App\Http\Resources\ProductoResource;
use App\Models\CategoriaCatalogo;
use App\Models\Negocio;
use App\Models\Producto;
use App\Models\TipoNegocio;
use App\Models\TipoProducto;
use App\Support\Busqueda;
use App\Support\Droguerias;
use App\Support\FotoOptimizada;
use App\Support\HorarioNegocio;
use App\Support\Reputacion;
use App\Support\Resenas;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * API de catálogo para que el CLIENTE (app móvil) explore negocios abiertos
 * y vea sus productos disponibles. Solo lectura.
 */
class CatalogoController extends Controller
{
    /**
     * Lista de TODOS los negocios registrados (abiertos y cerrados), con su
     * número de productos disponibles, paginados de 50 en 50.
     *
     * Parámetros opcionales:
     *   ?page=N       -> página a consultar (50 negocios por página).
     *   ?buscar=texto -> filtra por nombre/descripción del negocio, o por
     *                    negocios que tengan algún producto disponible que
     *                    coincida (por nombre o por su categoría).
     *   ?por=nombre   -> la búsqueda mira solo el nombre (y otros nombres) y el
     *                    tipo del negocio, no lo que vende.
     *   ?abierto=1    -> solo los abiertos ahora.
     *   ?categoria_catalogo_id=N -> los que venden algo de esa categoría global
     *                    o cuyo tipo se llama como ella (ver categoriasCatalogo()).
     */
    public function index(Request $request): JsonResponse
    {
        $query = Negocio::query()->publicos();
        // Explorar no necesita contar todo el inventario, pero sí lo que la tienda
        // muestra al abrir: así sus datos salen con la foto, sin esperar al catálogo.
        $tarjetas = $request->query('vista') === 'tarjetas';
        if ($tarjetas) {
            $query->with('tiposNegocio')->select(['id', 'nombre', 'imagen', 'activo', 'horario', 'cierre_original', 'cierre_ajustado',
                'descripcion', 'categoria', 'direccion', 'barrio', 'tiempo_preparacion', 'hace_domicilios', 'desde_casa', 'resenas_promedio', 'resenas_total']);
        } else {
            $query->with('tiposNegocio')
                ->withCount(['productos' => fn ($q) => $q->sinMedicamentos()->where('disponible', true), 'servicios' => fn ($q) => $q->where('disponible', true)]);
        }
        $seccion = $request->validate(['seccion' => ['sometimes', 'in:productos,servicios']])['seccion'] ?? null;
        if ($seccion) {
            $query->whereHas($seccion, fn ($q) => $q->when($seccion === 'productos', fn ($p) => $p->sinMedicamentos())->where('disponible', true));
        }

        if ($request->filled('tipo_negocio_id')) {
            $tipoId = $request->integer('tipo_negocio_id');
            $query->whereHas('tiposNegocio', fn ($q) => $q->where('tipos_negocio.id', $tipoId));
        }

        if ($request->boolean('abierto')) {
            $query->where('activo', true);
        }

        $categoria = $this->categoriaPedida($request);
        if ($categoria === false) {
            $query->whereRaw('1 = 0');
        } elseif ($categoria) {
            $query->where(fn ($q) => $q
                ->whereHas('productos', fn ($p) => $p->sinMedicamentos()->where('disponible', true)
                    ->whereHas('categoriasCatalogo', fn ($c) => $c->whereKey($categoria->id)))
                ->orWhereHas('tiposNegocio', fn ($t) => $t->whereIn('tipos_negocio.busqueda', self::clavesTipo($categoria))));
        }

        // «Negocios»: la búsqueda solo mira cómo se llama el negocio.
        $soloNombre = $request->input('por') === 'nombre';

        // Búsqueda tolerante a errores (ver App\Support\Busqueda): cada palabra
        // debe aparecer en el negocio, en su tipo o en algún producto/servicio
        // disponible. Una consulta sin letras ni números («%») no encuentra nada.
        $terminos = $request->filled('buscar') ? Busqueda::terminos((string) $request->string('buscar')) : null;
        if ($terminos === []) {
            $query->whereRaw('1 = 0');
        }
        foreach ($terminos ?? [] as $alternativas) {
            $query->where(function ($q) use ($alternativas, $seccion, $soloNombre) {
                Busqueda::orContiene($q, 'negocios.busqueda', $alternativas)
                    ->orWhereHas('tiposNegocio', fn ($t) => Busqueda::contieneAlguna($t, 'tipos_negocio.busqueda', $alternativas))
                    // Por un producto disponible: su nombre, descripción,
                    // atributos o el nombre de su categoría.
                    ->when($seccion !== 'servicios' && ! $soloNombre, fn ($q) => $q->orWhereHas('productos', function ($p) use ($alternativas) {
                        $p->sinMedicamentos()->where('disponible', true)->where(fn ($pp) => Busqueda::orContiene($pp, 'productos.busqueda', $alternativas)
                            ->orWhereHas('categoria', fn ($c) => Busqueda::contieneAlguna($c, 'categorias.busqueda', $alternativas))
                            ->orWhereHas('categoriasCatalogo', fn ($c) => Busqueda::contieneAlguna($c, 'categorias_catalogo.busqueda', $alternativas)));
                    }))
                    ->when($seccion !== 'productos' && ! $soloNombre, fn ($q) => $q->orWhereHas('servicios', function ($s) use ($alternativas) {
                        $s->where('disponible', true)->where(fn ($ss) => Busqueda::orContiene($ss, 'servicios.busqueda', $alternativas));
                    }));
            });
        }

        $pagina = $query
            // Primero los abiertos, y dentro de cada grupo por nombre. Sin cuenta,
            // solo por nombre: el orden diría cuáles están abiertos.
            ->unless(InformacionLimitada::aplica($request), fn ($q) => $q->orderByDesc('activo'))
            ->orderBy('nombre')
            ->orderBy('id')
            ->paginate(50);

        $negocios = collect($pagina->items())->map(fn ($n) => [
            'id' => $n->id,
            'nombre' => $n->nombre,
            'imagen' => ($tarjetas ? FotoOptimizada::tarjeta($n->imagen) : null) ?? ($n->imagen ? '/storage/'.$n->imagen : null),
            'abierto' => (bool) $n->activo,
            'estado_texto' => HorarioNegocio::estadoTexto($n),
            'abre_texto' => $n->activo ? null : HorarioNegocio::textoApertura($n, now()),
            'resenas' => Resenas::resumen($n),
            'descripcion' => $n->descripcion,
            'categoria' => $n->tiposNegocio->first()?->nombre ?? $n->categoria,
            'categorias' => $n->tiposNegocio->pluck('nombre')->values()->all(),
            'direccion' => $n->direccionPublica(),
            'desde_casa' => (bool) $n->desde_casa,
            'barrio' => $n->barrio,
            'horario_hoy' => HorarioNegocio::textoHoyDe($n, now()),
            'tiempo_preparacion' => $n->tiempo_preparacion,
            'hace_domicilios' => (bool) ($n->hace_domicilios ?? true),
        ] + ($tarjetas ? [] : [
            'productos' => $n->productos_count,
            'servicios' => $n->servicios_count,
            'reputacion' => Reputacion::resumen(Reputacion::NEGOCIO, $n),
            // En una búsqueda: si coincide por su nombre o su tipo (la app lo
            // lista en "Negocios"), y no solo por lo que vende.
            'coincide_nombre' => $terminos
                ? Busqueda::coincide(Str::before((string) $n->busqueda, '|').' '.$n->tiposNegocio->pluck('busqueda')->implode(' '), $terminos)
                : null,
        ]));

        return response()->json([
            'negocios' => $negocios,
            'meta' => [
                'pagina' => $pagina->currentPage(),
                'ultima_pagina' => $pagina->lastPage(),
                'total' => $pagina->total(),
            ],
        ]);
    }

    /**
     * Negocios para el MAPA: todos los que ya fijaron su pin (abiertos y
     * cerrados), sin paginar y solo con lo que necesita el marcador. Quien
     * trabaja desde su casa no sale.
     */
    public function mapa(): JsonResponse
    {
        $negocios = Negocio::query()
            ->enMapa()
            ->with('tiposNegocio')
            ->orderBy('nombre')
            ->get()
            ->map(fn (Negocio $n) => [
                'id' => $n->id,
                'nombre' => $n->nombre,
                'categoria' => $n->tiposNegocio->first()?->nombre ?? $n->categoria,
                // Todos sus tipos (un negocio puede ser farmacia y droguería): para el filtro del mapa.
                'tipos' => $n->tiposNegocio->isNotEmpty()
                    ? $n->tiposNegocio->pluck('nombre')->values()
                    : array_values(array_filter([$n->categoria])),
                'direccion' => $n->direccion,
                'barrio' => $n->barrio,
                'imagen' => $n->imagen ? '/storage/'.$n->imagen : null,
                'abierto' => (bool) $n->activo,
                'estado_texto' => HorarioNegocio::estadoTexto($n),
                'horario_hoy' => HorarioNegocio::textoHoyDe($n, now()),
                'lat' => $n->lat,
                'lng' => $n->lng,
            ]);

        return response()->json(['negocios' => $negocios]);
    }

    /** Tipos de negocio disponibles para filtrar la exploracion del cliente. */
    public function tiposNegocio(Request $request): JsonResponse
    {
        $seccion = $request->validate(['seccion' => ['sometimes', 'in:productos,servicios']])['seccion'] ?? null;
        $tipos = TipoNegocio::query()
            ->whereHas('negocios', function ($q) use ($seccion) {
                $q->publicos();
                if ($seccion) {
                    $q->whereHas($seccion, fn ($items) => $items->when($seccion === 'productos', fn ($p) => $p->sinMedicamentos())->where('disponible', true));
                }
            })
            ->orderBy('nombre')
            ->get(['id', 'nombre', 'slug']);

        return response()->json(['categorias' => $tipos]);
    }

    /**
     * Categorías globales del catálogo (Comida, Bebidas...) que el
     * administrador dejó visibles, en su orden.
     *
     * ?uso=filtro -> solo las que hoy encuentran algo: un producto disponible
     *                de un negocio visible, o un negocio cuyo tipo se llama
     *                como la categoría o como uno de sus otros nombres.
     */
    public function categoriasCatalogo(Request $request): JsonResponse
    {
        $categorias = CategoriaCatalogo::activas()->orderBy('orden')->orderBy('nombre')->get()
            ->reject(fn (CategoriaCatalogo $c) => Droguerias::oculto($c->nombre));

        if ($request->input('uso') === 'filtro') {
            $conProductos = DB::table('categoria_catalogo_producto')
                ->join('productos', 'productos.id', '=', 'categoria_catalogo_producto.producto_id')
                ->join('negocios', 'negocios.id', '=', 'productos.negocio_id')
                ->whereNull('productos.deleted_at')->where('productos.disponible', true)->where('productos.precio', '>', 0)
                ->whereNotNull('negocios.aprobado_at')->whereNull('negocios.vetado_at')->whereNull('negocios.archivado_at')->whereNull('negocios.desactivado_at')
                ->distinct()->pluck('categoria_catalogo_id')->flip();
            $tipos = DB::table('tipos_negocio')
                ->whereExists(fn ($q) => $q->from('negocio_tipo_negocio')
                    ->join('negocios', 'negocios.id', '=', 'negocio_tipo_negocio.negocio_id')
                    ->whereColumn('negocio_tipo_negocio.tipo_negocio_id', 'tipos_negocio.id')
                    ->whereNotNull('negocios.aprobado_at')->whereNull('negocios.vetado_at')->whereNull('negocios.archivado_at')->whereNull('negocios.desactivado_at'))
                ->pluck('busqueda')->flip();
            $categorias = $categorias->filter(fn (CategoriaCatalogo $c) => $conProductos->has($c->id)
                || collect(self::clavesTipo($c))->contains(fn ($clave) => $tipos->has($clave)));
        }

        return response()->json([
            'categorias' => $categorias->map(fn (CategoriaCatalogo $c) => [
                'id' => $c->id,
                'nombre' => $c->nombre,
                'nombres_alternos' => $c->nombres_alternos ?? [],
            ])->values(),
        ]);
    }

    /**
     * La categoría global de ?categoria_catalogo_id: null si no se pidió,
     * false si no existe o está oculta (entonces no se encuentra nada).
     */
    private function categoriaPedida(Request $request): CategoriaCatalogo|false|null
    {
        if (! $request->filled('categoria_catalogo_id')) {
            return null;
        }

        return CategoriaCatalogo::activas()->find($request->integer('categoria_catalogo_id')) ?? false;
    }

    /**
     * Cómo queda en tipos_negocio.busqueda un tipo que se llame como la
     * categoría o como uno de sus otros nombres («Droguería» → Medicamentos).
     *
     * @return list<string>
     */
    private static function clavesTipo(CategoriaCatalogo $categoria): array
    {
        return array_values(array_unique(array_map(
            fn (string $nombre) => Busqueda::indexar($nombre),
            $categoria->nombres(),
        )));
    }

    /**
     * Tipos globales de producto (Comida, Medicamento...) con la configuración
     * del formulario: qué pregunta hacer (atributo_label), el texto del botón
     * de añadir y las sugerencias pre-creadas.
     */
    public function tiposProducto(): JsonResponse
    {
        $tipos = TipoProducto::query()
            ->when(Droguerias::tipoOculto(), fn ($q, $id) => $q->whereKeyNot($id))
            ->orderBy('orden')
            ->orderBy('nombre')
            ->get(['id', 'nombre', 'slug', 'atributo_label', 'atributo_boton', 'sugerencias', 'sugerencias_colores']);

        return response()->json(['tipos_producto' => $tipos]);
    }

    /**
     * Búsqueda de PRODUCTOS para el cliente (app móvil).
     *
     * Devuelve los productos disponibles de negocios abiertos cuyo nombre
     * (o el de su categoría/descripción) coincide con ?buscar=texto, junto al
     * negocio que los vende. El orden es por RELEVANCIA: de la coincidencia más
     * cercana a la más lejana (nombre exacto → empieza por → contiene → otros),
     * y a igualdad de relevancia, alfabético.
     *
     * También: ?abierto=1 (solo de negocios abiertos ahora) y
     * ?categoria_catalogo_id=N (solo los de esa categoría global).
     */
    public function buscarProductos(Request $request): JsonResponse
    {
        $texto = trim((string) $request->string('buscar'));
        $tipoNegocioId = $request->integer('tipo_negocio_id') ?: null;
        $terminos = $texto !== '' ? Busqueda::terminos($texto) : [];
        $categoria = $this->categoriaPedida($request);
        $abierto = $request->boolean('abierto');

        // Sin texto ni categoria no buscamos productos (la app muestra negocios).
        // Un texto sin letras ni números («%», «...») tampoco encuentra nada.
        if (($texto === '' && ! $tipoNegocioId && ! $categoria && ! $request->boolean('todos'))
            || ($texto !== '' && $terminos === []) || $categoria === false) {
            return response()->json(['productos' => []]);
        }

        // La frase tal como suena (y con los errores de tecleo corregidos), para
        // ordenar por cercanía al nombre.
        $frase = Busqueda::fraseCorregida($texto, $terminos);

        $productos = Producto::query()
            ->ofrecibles()
            ->whereHas('negocio', function ($q) use ($tipoNegocioId, $abierto) {
                $q->publicos();
                if ($abierto) {
                    $q->where('activo', true);
                }
                if ($tipoNegocioId) {
                    $q->whereHas('tiposNegocio', fn ($t) => $t->where('tipos_negocio.id', $tipoNegocioId));
                }
            })
            // Cada palabra en el producto (nombre, descripción, atributos) o en
            // el nombre de su categoría, escrita como suene.
            ->when($terminos !== [], function ($q) use ($terminos) {
                foreach ($terminos as $alternativas) {
                    $q->where(fn ($qq) => Busqueda::orContiene($qq, 'productos.busqueda', $alternativas)
                        ->orWhereHas('categoria', fn ($c) => Busqueda::contieneAlguna($c, 'categorias.busqueda', $alternativas))
                        ->orWhereHas('categoriasCatalogo', fn ($c) => Busqueda::contieneAlguna($c, 'categorias_catalogo.busqueda', $alternativas)));
                }
            })
            ->when($categoria, fn ($q) => $q->whereHas('categoriasCatalogo', fn ($c) => $c->whereKey($categoria->id)))
            ->with(['categoria', 'negocio'])
            // Los de tiendas abiertas primero; sin cuenta no, que lo revelaría.
            ->unless(InformacionLimitada::aplica($request), fn ($q) => $q->orderByDesc(
                Negocio::select('activo')
                    ->whereColumn('negocios.id', 'productos.negocio_id')
                    ->limit(1)
            ))
            // Ranking de cercanía de la coincidencia (0 = más cercana): nombre
            // igual, nombre que empieza por, nombre que contiene, otros campos
            // y, al final, lo que solo coincide palabra por palabra.
            ->when($frase !== '', fn ($q) => $q->orderByRaw(
                'CASE
                    WHEN productos.busqueda LIKE ? THEN 0
                    WHEN productos.busqueda LIKE ? THEN 1
                    WHEN productos.busqueda LIKE ? THEN 2
                    WHEN productos.busqueda LIKE ? THEN 3
                    ELSE 4
                END',
                [$frase.'|%', $frase.'%', '%'.$frase.'%|%', '%'.$frase.'%']
            ))
            ->orderBy('nombre')
            ->limit(50)
            ->get();

        return response()->json([
            'productos' => ProductoResource::collection($productos),
        ]);
    }

    /** Cuántos productos de la misma tienda acompañan la vista previa. */
    public const RELACIONADOS = 12;

    /**
     * Vista previa de un producto que salió en la búsqueda: el producto, lo
     * esencial de su tienda y otros productos de esa misma tienda, primero los
     * de su misma sección del menú, luego los que comparten una categoría
     * global (Bebidas, Comida...) y al final el resto, por nombre.
     */
    public function producto(int $id): JsonResponse
    {
        $producto = Producto::query()
            ->ofrecibles()
            ->whereHas('negocio', fn ($q) => $q->publicos())
            // El tipo dice cómo se llaman sus atributos («Ingredientes», «Tallas disponibles»...).
            ->with(['categoria', 'categoriasCatalogo', 'tipoProducto', 'negocio.tiposNegocio'])
            ->find($id);

        if (! $producto) {
            return response()->json(['message' => 'Producto no encontrado.'], 404);
        }

        $negocio = $producto->negocio;
        $catalogo = $producto->categoriasCatalogo->pluck('id')->all();

        $relacionados = $negocio->productos()
            ->ofrecibles()
            ->whereKeyNot($producto->id)
            ->when($producto->categoria_id, fn ($q) => $q->orderByRaw(
                'CASE WHEN productos.categoria_id = ? THEN 0 ELSE 1 END', [$producto->categoria_id]
            ))
            ->when($catalogo !== [], fn ($q) => $q->orderByRaw(
                'CASE WHEN EXISTS (SELECT 1 FROM categoria_catalogo_producto ccp
                    WHERE ccp.producto_id = productos.id AND ccp.categoria_catalogo_id IN ('
                    .implode(',', array_fill(0, count($catalogo), '?')).')) THEN 0 ELSE 1 END',
                $catalogo
            ))
            ->orderBy('productos.nombre')
            ->limit(self::RELACIONADOS)
            ->with('categoria')
            ->get();

        return response()->json([
            'producto' => new ProductoResource($producto),
            'negocio' => [
                'id' => $negocio->id,
                'nombre' => $negocio->nombre,
                'categoria' => $negocio->tiposNegocio->first()?->nombre ?? $negocio->categoria,
                'barrio' => $negocio->barrio,
                'imagen' => $negocio->imagen ? '/storage/'.$negocio->imagen : null,
                'abierto' => (bool) $negocio->activo,
                'estado_texto' => HorarioNegocio::estadoTexto($negocio),
                'abre_texto' => HorarioNegocio::textoApertura($negocio, now()),
                'hace_domicilios' => (bool) ($negocio->hace_domicilios ?? true),
                'tiempo_preparacion' => $negocio->tiempo_preparacion,
                'resenas' => Resenas::resumen($negocio),
            ],
            'relacionados' => ProductoResource::collection($relacionados),
        ]);
    }

    /**
     * Lo que cambia solo con el tiempo. La app lo consulta cada pocos segundos
     * mientras se mira una tienda, sin volver a pedir todo el catálogo.
     */
    public function estado(int $id): JsonResponse
    {
        $negocio = Negocio::publicos()->find($id);

        if (! $negocio) {
            return response()->json(['message' => 'Negocio no encontrado.'], 404);
        }

        return response()->json([
            'activo' => (bool) $negocio->activo,
            'estado_texto' => HorarioNegocio::estadoTexto($negocio),
            'horario_hoy' => HorarioNegocio::textoHoyDe($negocio, now()),
            'abre_texto' => HorarioNegocio::textoApertura($negocio, now()),
            // El checkout ofrece transferencia solo si el negocio tiene dónde recibirla.
            'acepta_transferencia' => $negocio->aceptaTransferencia(),
        ]);
    }

    /** Productos por página de la tienda, cuando la app los pide así. */
    public const PRODUCTOS_POR_PAGINA = 30;

    private const ORDEN_PRODUCTOS = 'categorias.nombre IS NULL, categorias.nombre, productos.nombre, productos.id';
    private const ORDEN_SERVICIOS = 'servicios.nombre, servicios.id';

    /** Aplica el mismo orden a la página y al cálculo de la posición del resultado buscado. */
    private function paginar(Request $request, HasMany $consulta, int $total, string $orden, string $clave): array
    {
        $porPagina = max(10, min(50, $request->integer('por_pagina', self::PRODUCTOS_POR_PAGINA)));
        $ultima = max(1, (int) ceil($total / $porPagina));
        $desde = 1;
        $hasta = max(1, min($ultima, $request->integer('paginas', 1)));
        if ($request->filled('pagina')) {
            $desde = $hasta = min($ultima, max(1, $request->integer('pagina')));
        } elseif ($hasta < $ultima && $request->filled($clave)) {
            // Solo vuelve un número desde SQL, incluso con miles de productos.
            $id = $consulta->getRelated()->getQualifiedKeyName();
            $posiciones = (clone $consulta)->reorder()->select($id)->selectRaw("ROW_NUMBER() OVER (ORDER BY {$orden}) AS posicion");
            $posicion = DB::query()->fromSub($posiciones->toBase(), 'ordenados')
                ->where('id', $request->integer($clave))->value('posicion');
            if ($posicion !== null) {
                $hasta = max($hasta, intdiv($posicion - 1, $porPagina) + 1);
            }
        }
        $consulta->skip(($desde - 1) * $porPagina)->take(($hasta - $desde + 1) * $porPagina);

        return ['pagina' => $hasta, 'ultima_pagina' => $ultima, 'por_pagina' => $porPagina, 'total' => $total];
    }

    /**
     * Detalle de un negocio + sus productos disponibles, ordenados por sección
     * (las «Sin categoría» al final) y luego por nombre.
     *
     * Parámetros opcionales (query string):
     *   ?por_pagina=30   -> pagina los productos (10 a 50); sin él van todos
     *                       (versiones anteriores de la app y el ajuste de un pedido)
     *   ?pagina=2        -> esa página sola (para seguir bajando)
     *   ?paginas=3       -> las páginas 1 a 3 juntas (para refrescar lo que ya se ve)
     *   ?producto_id=9   -> desde la 1 hasta la página donde está ese producto
     *                       (se llegó desde la búsqueda y hay que resaltarlo)
     *   ?ids=4,8,15      -> solo esos productos (el carrito y el checkout)
     *   ?seccion=productos|servicios -> omite el otro catálogo. En servicios
     *                       admite la misma paginación y servicio_id.
     */
    public function show(Request $request, int $id): JsonResponse
    {
        $negocio = Negocio::with('tiposNegocio')->publicos()->find($id);

        if (! $negocio) {
            return response()->json(['message' => 'Negocio no encontrado.'], 404);
        }

        $seccion = $request->validate(['seccion' => ['sometimes', 'in:productos,servicios']])['seccion'] ?? null;
        $consulta = fn () => $negocio->productos()
            ->ofrecibles();
        $ordenada = fn () => $consulta()
            ->leftJoin('categorias', 'categorias.id', '=', 'productos.categoria_id')
            ->orderByRaw(self::ORDEN_PRODUCTOS)
            ->select('productos.*')
            ->with(['categoria', 'tipoProducto']);

        $paginacion = null;
        $paginacionServicios = null;
        $secciones = null;
        if ($seccion === 'servicios') {
            $productos = collect();
        } elseif ($request->filled('ids')) {
            $ids = collect(explode(',', (string) $request->query('ids')))->map(fn ($v) => (int) $v)->filter()->unique()->take(100);
            $productos = $ordenada()->whereIn('productos.id', $ids)->get();
        } elseif ($request->filled('por_pagina')) {
            // Cuántos productos tiene cada sección en toda la tienda: los títulos
            // dicen el total aunque falten páginas por cargar.
            $secciones = $consulta()
                ->leftJoin('categorias', 'categorias.id', '=', 'productos.categoria_id')
                ->groupBy('categorias.id', 'categorias.nombre')
                ->orderByRaw('categorias.nombre IS NULL')
                ->orderBy('categorias.nombre')
                ->get([DB::raw('categorias.id as id'), DB::raw('categorias.nombre as nombre'), DB::raw('count(*) as cantidad')])
                ->map(fn ($s) => ['id' => $s->id, 'nombre' => $s->nombre, 'cantidad' => (int) $s->cantidad])
                ->values();
            $pagina = $ordenada();
            $paginacion = $this->paginar($request, $pagina, $secciones->sum('cantidad'), self::ORDEN_PRODUCTOS, 'producto_id');
            $productos = $pagina->get();
        } else {
            $productos = $ordenada()->get();
        }

        $servicios = [];
        if ($seccion !== 'productos') {
            $pagina = $negocio->servicios()->where('disponible', true)->orderByRaw(self::ORDEN_SERVICIOS);
            if ($seccion === 'servicios' && $request->filled('por_pagina')) {
                $paginacionServicios = $this->paginar($request, $pagina, $pagina->count(), self::ORDEN_SERVICIOS, 'servicio_id');
            }
            $servicios = $pagina->get();
        }

        return response()->json([
            'negocio' => [
                'id' => $negocio->id,
                'nombre' => $negocio->nombre,
                'descripcion' => $negocio->descripcion,
                'categoria' => $negocio->tiposNegocio->first()?->nombre ?? $negocio->categoria,
                'categorias' => $negocio->tiposNegocio->pluck('nombre')->values()->all(),
                // null y `desde_casa` = trabaja en su casa: solo se ve al recoger un pedido o con cita confirmada.
                'direccion' => $negocio->direccionPublica(),
                'desde_casa' => (bool) $negocio->desde_casa,
                'barrio' => $negocio->barrio,
                'telefono' => $negocio->telefono,
                'activo' => (bool) $negocio->activo,
                'estado_texto' => HorarioNegocio::estadoTexto($negocio),
                'imagen' => $negocio->imagen ? '/storage/'.$negocio->imagen : null,
                'imagen_tarjeta' => $seccion ? FotoOptimizada::tarjeta($negocio->imagen) : null,
                'tiempo_preparacion' => $negocio->tiempo_preparacion,
                // false = solo se le pide para recoger en la tienda.
                'hace_domicilios' => (bool) ($negocio->hace_domicilios ?? true),
                // Horario semanal y el texto de hoy ("Hoy de 7:00 a. m. a 8:00 p. m.").
                'horario' => HorarioNegocio::normalizar($negocio->horario),
                'horario_hoy' => HorarioNegocio::textoHoyDe($negocio, now()),
                'abre_texto' => HorarioNegocio::textoApertura($negocio, now()),
                // Cierra pronto por horario: se le advierte al cliente antes de pedir.
                'minutos_para_cerrar' => $negocio->activo
                    ? HorarioNegocio::minutosParaCerrar($negocio->horario, now(), HorarioNegocio::ajusteDe($negocio))
                    : null,
                'reputacion' => Reputacion::resumen(Reputacion::NEGOCIO, $negocio),
                'resenas' => Resenas::resumen($negocio),
                ...$negocio->puntoPublico(),
                // Cliente preferencial de este negocio (solo si tiene el módulo): su porcentaje.
                'mi_descuento' => \App\Gestion\ClientesPreferenciales::paraApp($negocio, $request->user('sanctum')),
            ],
            'productos' => ProductoResource::collection($productos),
            // Solo si se pidió por páginas: dónde va y cuántas hay.
            'productos_paginacion' => $paginacion,
            'secciones' => $secciones,
            'servicios' => $servicios,
            'servicios_paginacion' => $paginacionServicios,
        ]);
    }
}
