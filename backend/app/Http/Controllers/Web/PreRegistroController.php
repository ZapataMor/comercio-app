<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Barrio;
use App\Models\PreRegistro;
use App\Models\Propiedad;
use App\Models\TipoNegocio;
use App\Models\User;
use App\Rules\Direccion;
use App\Rules\Telefono;
use App\Support\Droguerias;
use App\Support\FotoOptimizada;
use App\Support\HorarioNegocio;
use App\Support\Telefono\CodigosTelefono;
use Illuminate\Contracts\View\View;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Pre-registro (temporal): formulario público en /pre-registro para reunir a
 * los probadores de la app antes de publicarla en Play Store. Primero los
 * datos de la persona (los mismos que pide el registro de la app, menos la
 * clave de 4 números, que se crea en la app) con su casa en el mapa; luego,
 * si tiene negocio, el negocio con su mapa y hasta 5 productos y 5 servicios;
 * y si tiene casas o patios para ofrecer, cada propiedad con su mapa.
 * El administrador lo ve en /admin/pre-registros.
 */
class PreRegistroController extends Controller
{
    private const PATRON_NOMBRE = '/\A[\p{L}][\p{L} .\'-]*\z/u';

    private const FOTO = ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,heic,heif', 'max:6144'];

    public function formulario(): View
    {
        return view('sitio.pre-registro', [
            'tipos' => TipoNegocio::orderBy('nombre')->pluck('nombre')->reject(fn (string $n) => Droguerias::oculto($n))->values(),
            'barrios' => Barrio::aprobados()->orderBy('nombre')->pluck('nombre'),
            'caracteristicasCasa' => Propiedad::CARACTERISTICAS_CASA,
            'caracteristicasEventos' => Propiedad::CARACTERISTICAS_EVENTOS,
        ]);
    }

    public function guardar(Request $request): JsonResponse
    {
        // Trampa para robots: un campo escondido que una persona no ve ni llena.
        if (filled($request->input('sitio_web'))) {
            return response()->json(['ok' => true]);
        }

        $this->normalizar($request);
        // Los errores van en JSON (el formulario se envía con fetch): en las
        // rutas web la app los devolvería como redirección.
        $validador = Validator::make($request->all(), $this->reglas($request), $this->mensajes(), $this->atributos());
        if ($validador->fails()) {
            return response()->json(['message' => $validador->errors()->first(), 'errors' => $validador->errors()], 422);
        }
        $datos = $validador->validated();

        $negocio = null;
        if ($request->boolean('tiene_negocio')) {
            $n = $datos['negocio'];
            $siempre = (bool) ($n['siempre'] ?? false);
            $entrega = in_array($datos['oferta'], ['productos', 'ambos'], true) ? $n['entrega'] : null;
            $atencion = in_array($datos['oferta'], ['servicios', 'ambos'], true) ? $n['atencion'] : null;
            $negocio = [
                'nombre' => $n['nombre'],
                'tipo' => $n['tipo'],
                'descripcion' => $n['descripcion'] ?? null,
                'telefono' => $n['telefono'] ?? null,
                'direccion' => $n['direccion'],
                'barrio' => $n['barrio'],
                'lat' => (float) $n['lat'],
                'lng' => (float) $n['lng'],
                'entrega' => $entrega,
                'atencion' => $atencion,
                // Resumen: ¿llega a la casa del cliente, con el producto o con el trabajo?
                'domicilios' => in_array($entrega, ['domicilio', 'ambos'], true) || in_array($atencion, ['cliente', 'ambos'], true),
                'horario' => $siempre
                    ? ['siempre' => true]
                    : ['dias' => array_values(array_intersect(HorarioNegocio::DIAS, $n['dias'])), 'abre' => $n['abre'], 'cierra' => $n['cierra']],
                'foto' => $this->guardarFoto($request->file('negocio.foto')),
            ];
        }

        $oferta = $negocio ? $datos['oferta'] : null;
        $productos = in_array($oferta, ['productos', 'ambos'], true)
            ? collect($datos['productos'])->map(fn ($p) => [
                'nombre' => $p['nombre'], 'precio' => (int) $p['precio'], 'descripcion' => $p['descripcion'] ?? null,
            ])->values()->all()
            : null;
        $servicios = in_array($oferta, ['servicios', 'ambos'], true)
            ? collect($datos['servicios'])->map(fn ($s) => [
                'nombre' => $s['nombre'], 'precio' => (int) $s['precio'],
                'duracion_minutos' => isset($s['duracion']) ? (int) $s['duracion'] : null,
                'descripcion' => $s['descripcion'] ?? null,
            ])->values()->all()
            : null;

        $propiedades = null;
        if ($request->boolean('tiene_propiedad')) {
            $propiedades = collect($datos['propiedades'])->map(function ($p, $i) use ($request) {
                $casa = $p['tipo'] !== 'eventos';

                return [
                    'tipo' => $p['tipo'],
                    'titulo' => $p['titulo'],
                    'descripcion' => $p['descripcion'] ?? null,
                    'precio' => (int) $p['precio'],
                    'negociable' => (bool) ($p['negociable'] ?? false),
                    'direccion' => $p['direccion'],
                    'barrio' => $p['barrio'],
                    'lat' => (float) $p['lat'],
                    'lng' => (float) $p['lng'],
                    'habitaciones' => $casa && isset($p['habitaciones']) ? (int) $p['habitaciones'] : null,
                    'banos' => $casa && isset($p['banos']) ? (int) $p['banos'] : null,
                    'area_m2' => isset($p['area_m2']) ? (int) $p['area_m2'] : null,
                    'capacidad' => ! $casa && isset($p['capacidad']) ? (int) $p['capacidad'] : null,
                    'caracteristicas' => array_values(array_intersect(
                        $casa ? Propiedad::CARACTERISTICAS_CASA : Propiedad::CARACTERISTICAS_EVENTOS,
                        $p['caracteristicas'] ?? [],
                    )),
                    'foto' => $this->guardarFoto($request->file("propiedades.$i.foto")),
                ];
            })->values()->all();
        }

        $registro = PreRegistro::create([
            'nombre' => $datos['nombre'],
            'apellidos' => $datos['apellidos'],
            'telefono' => $datos['telefono'],
            'email' => $datos['email'] ?? null,
            'direccion' => $datos['direccion'],
            'barrio' => $datos['barrio'],
            'indicaciones' => $datos['indicaciones'] ?? null,
            'lat' => $datos['lat'],
            'lng' => $datos['lng'],
            'tiene_negocio' => $negocio !== null,
            'oferta' => $oferta,
            'negocio' => $negocio,
            'productos' => $productos,
            'servicios' => $servicios,
            'propiedades' => $propiedades,
            'terminos_aceptados_at' => now(),
        ]);

        return response()->json([
            'ok' => true,
            'nombre' => $registro->nombre,
            'rol' => $registro->rol(),
            'numero' => $registro->numeroEnSuGrupo(),
        ]);
    }

    // --- Panel del administrador ---

    /** Filtros de la lista: tarjetas de arriba y búsqueda. */
    public const FILTROS = [
        'todos' => 'Todos',
        'negocio' => 'Con negocio',
        'propiedades' => 'Con propiedades',
        'clientes' => 'Solo clientes',
    ];

    public function lista(Request $request): View
    {
        $filtro = $this->filtro($request);
        $query = $this->consulta($request);
        $registros = (clone $query)->latest()->latest('id')->paginate(50)->withQueryString();
        $conCuenta = User::whereIn('telefono', $registros->pluck('telefono'))->pluck('telefono')->flip();

        // El mapa lleva todos los resultados del filtro, no solo esta página.
        $puntos = (clone $query)->latest()->get()->flatMap(function (PreRegistro $r) {
            $url = route('admin.pre-registros.ver', $r);
            $p = [['tipo' => 'casa', 'lat' => $r->lat, 'lng' => $r->lng, 'titulo' => $r->nombreCompleto(), 'texto' => 'Casa · '.$r->barrio, 'url' => $url]];
            if ($r->negocio) {
                $p[] = ['tipo' => 'negocio', 'lat' => $r->negocio['lat'], 'lng' => $r->negocio['lng'], 'titulo' => $r->negocio['nombre'], 'texto' => $r->negocio['tipo'].' · de '.$r->nombreCompleto(), 'url' => $url];
            }
            foreach ($r->propiedades ?? [] as $prop) {
                $p[] = ['tipo' => 'propiedad', 'lat' => $prop['lat'], 'lng' => $prop['lng'], 'titulo' => $prop['titulo'], 'texto' => PreRegistro::TIPOS_PROPIEDAD[$prop['tipo']].' · de '.$r->nombreCompleto(), 'url' => $url];
            }

            return $p;
        })->values();

        return view('admin.pre-registros', [
            'registros' => $registros,
            'conCuenta' => $conCuenta,
            'puntos' => $puntos,
            'filtro' => $filtro,
            'cuentas' => [
                'todos' => PreRegistro::count(),
                'negocio' => PreRegistro::where('tiene_negocio', true)->count(),
                'propiedades' => PreRegistro::whereNotNull('propiedades')->count(),
                'clientes' => PreRegistro::where('tiene_negocio', false)->whereNull('propiedades')->count(),
            ],
            'productos' => PreRegistro::whereNotNull('productos')->get(['productos'])->sum(fn ($r) => count($r->productos)),
            'servicios' => PreRegistro::whereNotNull('servicios')->get(['servicios'])->sum(fn ($r) => count($r->servicios)),
        ]);
    }

    /** Excel (CSV con «;») con todo lo que dejó cada persona, con los mismos filtros de la lista. */
    public function exportar(Request $request)
    {
        $query = $this->consulta($request)->latest()->latest('id');
        $telefonosConCuenta = User::whereIn('telefono', (clone $query)->pluck('telefono'))->pluck('telefono')->flip();

        return response()->streamDownload(function () use ($query, $telefonosConCuenta) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            $fila = function (array $valores) use ($out) {
                // Evita que Excel tome un texto como fórmula.
                $valores = array_map(fn ($v) => preg_match('/^\s*[=+@-]/u', (string) $v) ? "'".$v : $v, $valores);
                fputcsv($out, $valores, ';', '"', '');
            };
            $fila(['Fecha', 'Nombre', 'Apellidos', 'Celular', 'Correo', '¿Ya tiene cuenta?', 'Dirección', 'Barrio', 'Indicaciones', 'Ubicación de la casa',
                '¿Tiene negocio?', 'Negocio', 'Tipo', 'Ofrece', 'Descripción del negocio', 'Celular del negocio', 'Dirección del negocio', 'Barrio del negocio',
                'Ubicación del negocio', 'Horario', 'Entrega y dónde trabaja', 'Productos', 'Servicios', 'Propiedades']);
            foreach ($query->lazy(200) as $r) {
                $n = $r->negocio;
                $fila([
                    $r->created_at->timezone(config('app.timezone'))->format('Y-m-d H:i'),
                    $r->nombre, $r->apellidos, $r->telefono, $r->email, isset($telefonosConCuenta[$r->telefono]) ? 'Sí' : 'No',
                    $r->direccion, $r->barrio, $r->indicaciones, PreRegistro::enlaceMapa($r->lat, $r->lng),
                    $n ? 'Sí' : 'No', $n['nombre'] ?? '', $n['tipo'] ?? '', PreRegistro::OFERTAS[$r->oferta] ?? '', $n['descripcion'] ?? '',
                    $n['telefono'] ?? '', $n['direccion'] ?? '', $n['barrio'] ?? '', $n ? PreRegistro::enlaceMapa($n['lat'], $n['lng']) : '',
                    $r->textoHorario(), $r->textoEntrega(),
                    $r->textoProductos(), $r->textoServicios(), $r->textoPropiedades(),
                ]);
            }
            fclose($out);
        }, 'pre-registros-'.now()->format('Y-m-d').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function filtro(Request $request): string
    {
        $request->validate([
            'filtro' => ['nullable', Rule::in(array_keys(self::FILTROS))],
            'buscar' => ['nullable', 'string', 'max:100'],
        ]);

        return $request->input('filtro', 'todos');
    }

    private function consulta(Request $request)
    {
        $filtro = $this->filtro($request);
        $buscar = trim((string) $request->input('buscar'));

        return PreRegistro::query()
            ->when($filtro === 'negocio', fn ($q) => $q->where('tiene_negocio', true))
            ->when($filtro === 'propiedades', fn ($q) => $q->whereNotNull('propiedades'))
            ->when($filtro === 'clientes', fn ($q) => $q->where('tiene_negocio', false)->whereNull('propiedades'))
            ->when($buscar !== '', function ($q) use ($buscar) {
                $like = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\%', '\_'], $buscar).'%';
                $digitos = preg_replace('/\D/', '', $buscar);
                $q->where(fn ($w) => $w->where('nombre', 'like', $like)->orWhere('apellidos', 'like', $like)
                    ->orWhere('email', 'like', $like)->orWhere('barrio', 'like', $like)
                    ->orWhere('negocio->nombre', 'like', $like)->orWhere('negocio->tipo', 'like', $like)
                    ->when(strlen($digitos) >= 3, fn ($t) => $t->orWhere('telefono', 'like', '%'.$digitos.'%')));
            });
    }

    public function ver(PreRegistro $preRegistro): View
    {
        return view('admin.pre-registro', ['r' => $preRegistro]);
    }

    /** La foto del negocio («negocio») o de una propiedad («propiedad-0»…). */
    public function foto(PreRegistro $preRegistro, string $cual): StreamedResponse
    {
        $ruta = $cual === 'negocio'
            ? ($preRegistro->negocio['foto'] ?? null)
            : (preg_match('/\Apropiedad-(\d+)\z/', $cual, $m) ? ($preRegistro->propiedades[(int) $m[1]]['foto'] ?? null) : null);
        abort_unless($ruta && Storage::disk('local')->exists($ruta), 404);

        return Storage::disk('local')->response($ruta, null, ['Cache-Control' => 'private, max-age=3600']);
    }

    public function eliminar(PreRegistro $preRegistro): RedirectResponse
    {
        $preRegistro->delete();

        return redirect()->route('admin.pre-registros')->with('ok', 'Pre-registro eliminado.');
    }

    // --- Validación ---

    /** Une calle, carrera y número como los guarda la app y limpia celulares y precios. */
    private function normalizar(Request $request): void
    {
        $limpiar = fn ($v) => is_string($v) ? trim(preg_replace('/\s+/u', ' ', $v)) : $v;
        $digitos = fn ($v) => is_string($v) && trim($v) !== '' ? preg_replace('/\D+/', '', $v) : $v;
        $celular = fn ($v) => CodigosTelefono::normalizar($v) ?? (is_string($v) && trim($v) === '' ? null : $v);

        $raiz = [
            'telefono' => $celular($request->input('telefono')),
            'direccion' => self::direccion($request->only(['calle', 'carrera', 'numero'])),
        ];
        if (is_string($request->input('email')) && trim($request->input('email')) === '') {
            $raiz['email'] = null;
        }

        $negocio = $request->input('negocio');
        if (is_array($negocio)) {
            $negocio['direccion'] = self::direccion($negocio);
            $negocio['telefono'] = $celular($negocio['telefono'] ?? null);
            $raiz['negocio'] = array_map($limpiar, array_filter($negocio, fn ($v) => ! is_array($v))) + $negocio;
        }

        foreach (['productos', 'servicios', 'propiedades'] as $lista) {
            $items = $request->input($lista);
            if (! is_array($items)) {
                continue;
            }
            $raiz[$lista] = array_map(function ($item) use ($lista, $limpiar, $digitos) {
                if (! is_array($item)) {
                    return $item;
                }
                $item['precio'] = $digitos($item['precio'] ?? null);
                if ($lista === 'propiedades') {
                    $item['direccion'] = self::direccion($item);
                }

                return array_map($limpiar, array_filter($item, fn ($v) => ! is_array($v))) + $item;
            }, $items);
        }

        $request->merge($raiz);
    }

    /** «Calle 15 Carrera 12 # 10-20», el formato de Rules\Direccion. */
    private static function direccion(array $partes): ?string
    {
        [$calle, $carrera, $numero] = array_map(
            fn ($k) => is_string($partes[$k] ?? null) ? trim(preg_replace('/\s+/u', ' ', $partes[$k])) : '',
            ['calle', 'carrera', 'numero'],
        );
        if ($calle === '' && $carrera === '' && $numero === '') {
            return null;
        }

        return trim(($calle !== '' ? 'Calle '.$calle : '').($carrera !== '' ? ' Carrera '.$carrera : '')).' # '.$numero;
    }

    private function reglas(Request $request): array
    {
        $nombre = ['required', 'string', 'max:80', 'regex:'.self::PATRON_NOMBRE];
        $barrio = ['required', 'string', 'max:120', 'regex:'.Direccion::BARRIO];
        $lat = ['required', 'numeric', 'between:-90,90'];
        $lng = ['required', 'numeric', 'between:-180,180'];
        $direccion = ['required', 'string', 'max:160', new Direccion];

        $reglas = [
            'nombre' => $nombre,
            'apellidos' => $nombre,
            'telefono' => ['required', 'string', new Telefono, Rule::unique('pre_registros', 'telefono')],
            'email' => ['nullable', 'string', 'email', 'max:120'],
            'direccion' => $direccion,
            'barrio' => $barrio,
            'indicaciones' => ['nullable', 'string', 'max:200'],
            'lat' => $lat,
            'lng' => $lng,
            'acepta_terminos' => ['accepted'],
            'tiene_negocio' => ['required', 'boolean'],
            'tiene_propiedad' => ['required', 'boolean'],
        ];

        if ($request->boolean('tiene_negocio')) {
            $siempre = $request->boolean('negocio.siempre');
            $reglas += [
                'oferta' => ['required', Rule::in(array_keys(PreRegistro::OFERTAS))],
                'negocio' => ['required', 'array'],
                'negocio.nombre' => ['required', 'string', 'max:80'],
                'negocio.tipo' => ['required', 'string', 'max:60'],
                'negocio.descripcion' => ['nullable', 'string', 'max:300'],
                'negocio.telefono' => ['nullable', 'string', new Telefono],
                'negocio.direccion' => $direccion,
                'negocio.barrio' => $barrio,
                'negocio.lat' => $lat,
                'negocio.lng' => $lng,
                'negocio.siempre' => ['nullable', 'boolean'],
                'negocio.dias' => $siempre ? ['nullable'] : ['required', 'array', 'min:1'],
                'negocio.dias.*' => [Rule::in(HorarioNegocio::DIAS)],
                'negocio.abre' => $siempre ? ['nullable'] : ['required', 'date_format:H:i'],
                'negocio.cierra' => $siempre ? ['nullable'] : ['required', 'date_format:H:i'],
                'negocio.foto' => self::FOTO,
            ];
            $oferta = $request->input('oferta');
            if (in_array($oferta, ['productos', 'ambos'], true)) {
                $reglas += [
                    'negocio.entrega' => ['required', Rule::in(array_keys(PreRegistro::ENTREGAS))],
                    'productos' => ['required', 'array', 'min:1', 'max:'.PreRegistro::MAX_PRODUCTOS],
                    'productos.*.nombre' => ['required', 'string', 'max:80'],
                    'productos.*.precio' => ['required', 'integer', 'min:0', 'max:100000000'],
                    'productos.*.descripcion' => ['nullable', 'string', 'max:300'],
                ];
            }
            if (in_array($oferta, ['servicios', 'ambos'], true)) {
                $reglas += [
                    'negocio.atencion' => ['required', Rule::in(array_keys(PreRegistro::ATENCIONES))],
                    'servicios' => ['required', 'array', 'min:1', 'max:'.PreRegistro::MAX_SERVICIOS],
                    'servicios.*.nombre' => ['required', 'string', 'max:80'],
                    'servicios.*.precio' => ['required', 'integer', 'min:0', 'max:100000000'],
                    'servicios.*.duracion' => ['nullable', 'integer', 'min:5', 'max:1440'],
                    'servicios.*.descripcion' => ['nullable', 'string', 'max:300'],
                ];
            }
        }

        if ($request->boolean('tiene_propiedad')) {
            $reglas += [
                'propiedades' => ['required', 'array', 'min:1', 'max:'.PreRegistro::MAX_PROPIEDADES],
                'propiedades.*.tipo' => ['required', Rule::in(Propiedad::TIPOS)],
                'propiedades.*.titulo' => ['required', 'string', 'max:80'],
                'propiedades.*.descripcion' => ['nullable', 'string', 'max:500'],
                'propiedades.*.precio' => ['required', 'integer', 'min:0', 'max:100000000000'],
                'propiedades.*.negociable' => ['nullable', 'boolean'],
                'propiedades.*.direccion' => $direccion,
                'propiedades.*.barrio' => $barrio,
                'propiedades.*.lat' => $lat,
                'propiedades.*.lng' => $lng,
                'propiedades.*.habitaciones' => ['nullable', 'integer', 'min:0', 'max:50'],
                'propiedades.*.banos' => ['nullable', 'integer', 'min:0', 'max:50'],
                'propiedades.*.area_m2' => ['nullable', 'integer', 'min:1', 'max:1000000'],
                'propiedades.*.capacidad' => ['nullable', 'integer', 'min:1', 'max:10000'],
                'propiedades.*.caracteristicas' => ['nullable', 'array'],
                'propiedades.*.caracteristicas.*' => ['string', 'max:40'],
                'propiedades.*.foto' => self::FOTO,
            ];
        }

        return $reglas;
    }

    private function mensajes(): array
    {
        return [
            'telefono.unique' => 'Este celular ya está pre-registrado. Si quieres cambiar algo, escríbenos.',
            'acepta_terminos.accepted' => 'Debes aceptar los términos y la política de privacidad.',
            '*.regex' => 'Revisa el :attribute: usa solo letras, números y espacios.',
            'lat.required' => 'Marca tu casa en el mapa.',
            'negocio.lat.required' => 'Marca tu negocio en el mapa.',
            'propiedades.*.lat.required' => 'Marca la propiedad en el mapa.',
            'negocio.dias.required' => 'Elige los días que abre el negocio.',
            'negocio.entrega.required' => 'Elige cómo le llegan tus productos al cliente.',
            'negocio.atencion.required' => 'Elige dónde haces el trabajo.',
            'productos.required' => 'Añade al menos un producto.',
            'servicios.required' => 'Añade al menos un servicio.',
            'productos.max' => 'Puedes añadir máximo :max productos.',
            'servicios.max' => 'Puedes añadir máximo :max servicios.',
            'propiedades.max' => 'Puedes añadir máximo :max propiedades.',
            '*.foto.mimes' => 'La foto debe ser JPG, PNG, WEBP o HEIC.',
            '*.foto.max' => 'La foto pesa demasiado (máximo 6 MB).',
        ];
    }

    private function atributos(): array
    {
        return [
            'nombre' => 'nombre', 'apellidos' => 'apellido', 'telefono' => 'celular', 'email' => 'correo',
            'direccion' => 'dirección', 'barrio' => 'barrio', 'indicaciones' => 'indicaciones',
            'oferta' => 'tipo de oferta',
            'negocio.nombre' => 'nombre del negocio', 'negocio.tipo' => 'tipo de negocio',
            'negocio.descripcion' => 'descripción del negocio', 'negocio.telefono' => 'celular del negocio',
            'negocio.direccion' => 'dirección del negocio', 'negocio.barrio' => 'barrio del negocio',
            'negocio.entrega' => 'cómo entregas los productos', 'negocio.atencion' => 'dónde haces el trabajo',
            'negocio.abre' => 'hora en que abre', 'negocio.cierra' => 'hora en que cierra', 'negocio.foto' => 'foto del negocio',
            'productos.*.nombre' => 'nombre del producto', 'productos.*.precio' => 'precio del producto',
            'productos.*.descripcion' => 'descripción del producto',
            'servicios.*.nombre' => 'nombre del servicio', 'servicios.*.precio' => 'precio del servicio',
            'servicios.*.duracion' => 'duración del servicio', 'servicios.*.descripcion' => 'descripción del servicio',
            'propiedades.*.tipo' => 'tipo de propiedad', 'propiedades.*.titulo' => 'título',
            'propiedades.*.descripcion' => 'descripción', 'propiedades.*.precio' => 'precio',
            'propiedades.*.direccion' => 'dirección de la propiedad', 'propiedades.*.barrio' => 'barrio de la propiedad',
            'propiedades.*.habitaciones' => 'habitaciones', 'propiedades.*.banos' => 'baños',
            'propiedades.*.area_m2' => 'área', 'propiedades.*.capacidad' => 'capacidad',
            'propiedades.*.foto' => 'foto de la propiedad',
        ];
    }

    private function guardarFoto(?UploadedFile $foto): ?string
    {
        return $foto ? FotoOptimizada::guardarEn($foto, PreRegistro::CARPETA_FOTOS, 'local') : null;
    }
}
