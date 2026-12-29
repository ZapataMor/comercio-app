<?php

namespace App\Http\Controllers;

use App\Gestion\Gestion;
use App\Gestion\Llegadas;
use App\Gestion\Modelos;
use App\Http\Resources\NegocioResource;
use App\Models\Barrio;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\TipoNegocio;
use App\Models\User;
use App\Rules\Direccion;
use App\Rules\Telefono;
use App\Support\AprobacionNegocios;
use App\Support\Droguerias;
use App\Support\EliminarNegocio;
use App\Support\FotoOptimizada;
use App\Support\HorarioNegocio;
use App\Support\NombresAlternos;
use App\Support\Reputacion;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Negocios del usuario autenticado (modelo unificado): cualquier persona
 * puede crear uno o VARIOS negocios y además ser trabajadora de otros.
 * El acceso se decide por la MEMBRESÍA (negocio_user), no por un rol global.
 */
class NegocioController extends Controller
{
    public function destroy(Request $request, Negocio $negocio): JsonResponse
    {
        EliminarNegocio::ejecutar($negocio, $request->user());

        return response()->json(['message' => 'Negocio y todos sus datos eliminados definitivamente.']);
    }

    public function desactivacion(Request $request, Negocio $negocio): JsonResponse
    {
        // La desactivación y el borrado se reservan al dueño, incluso si un
        // trabajador tiene permiso para administrar el resto del negocio.
        abort_unless($negocio->esPropietario($request->user()), 403);
        $datos = $request->validate(['desactivado' => ['required', 'boolean']]);
        $negocio = DB::transaction(function () use ($request, $negocio, $datos) {
            $negocio = Negocio::lockForUpdate()->findOrFail($negocio->id);
            abort_unless($negocio->esPropietario($request->user()), 403);
            if ($datos['desactivado']) {
                $this->validarSinPedidosPendientes($negocio, Pedido::EN_CURSO, 'desactivar el negocio');
            }
            $negocio->forceFill(['desactivado_at' => $datos['desactivado'] ? ($negocio->desactivado_at ?? now()) : null])->save();

            return $negocio;
        });

        return response()->json(['negocio' => $this->conRol($negocio, Negocio::ROL_PROPIETARIO)]);
    }

    /**
     * Mis negocios: todos aquellos donde soy miembro activo, con mi rol en
     * cada uno. Incluye mi código público (para que me inviten a trabajar).
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $negocios = $user->negociosActivos()
            ->with('tiposNegocio')
            ->orderBy('nombre')
            ->get()
            ->map(fn (Negocio $n) => (new NegocioResource($n))->resolve() + [
                'rol' => $n->pivot->rol,
                'permisos' => $n->permisosPara($user),
                'puede_producir' => self::puedeProducir($n, $user),
                'marca_llegada' => Llegadas::puedeMarcar($n, $user),
                // En revisión, rechazado (con el motivo) o aprobado (público).
                'aprobacion' => AprobacionNegocios::paraDueno($n),
            ]);

        return response()->json([
            'negocios' => $negocios,
            'codigo_publico' => $user->codigo_publico,
        ]);
    }

    /**
     * Crear un negocio nuevo. Sin límite: una persona puede tener varios.
     * El creador queda como miembro 'propietario' (hook del modelo).
     */
    public function store(Request $request): JsonResponse
    {
        $this->horarioDesdeJson($request);

        $data = $request->validate([
            'nombre' => ['required', 'string', 'max:255'],
            'descripcion' => ['nullable', 'string'],
            // Tipo de negocio: restaurante, almacén de ropa, farmacia, etc.
            'categoria' => ['required_without:categorias', 'nullable', 'string', 'max:100'],
            'categorias' => ['required_without:categoria', 'array', 'min:1'],
            'categorias.*' => ['required', 'string', 'max:100', 'distinct'],
            'direccion' => ['required', 'string', 'max:255', new Direccion],
            'barrio' => ['required', 'string', 'max:100', 'regex:'.Direccion::BARRIO],
            'telefono' => ['nullable', 'string', new Telefono],
            'activo' => ['sometimes', 'boolean'],
            // Tiempo promedio que promete para tener listo un pedido (minutos).
            'tiempo_preparacion' => ['sometimes', 'integer', 'min:5', 'max:180'],
            // ¿Lleva pedidos a domicilio? Si no, solo se le pide para recoger.
            'hace_domicilios' => ['sometimes', 'boolean'],
            // Sin local: trabaja bajo pedido desde su casa (su ubicación no es pública).
            'desde_casa' => ['sometimes', 'boolean'],
            'imagen' => ['sometimes', 'image', 'max:4096'], // máx 4 MB
        ] + NombresAlternos::reglas() + self::reglasUbicacion() + HorarioNegocio::reglas());

        if (array_key_exists('horario', $data)) {
            $data['horario'] = HorarioNegocio::normalizar($data['horario']);
        }
        if (array_key_exists('nombres_alternos', $data)) {
            $data['nombres_alternos'] = NombresAlternos::limpiar($data['nombres_alternos'], $data['nombre']);
        }

        self::exigirPuntoDesdeCasa(new Negocio, $data);

        $categorias = $this->normalizarCategorias($data);
        unset($data['categorias']);
        $data['categoria'] = $categorias[0] ?? null;

        // Se crea ligado al usuario autenticado: imposible crearlo para otro.
        // Queda en revisión (aprobado_at = null a propósito, ver Negocio::booted):
        // arma su catálogo, pero sale al público cuando el administrador lo apruebe.
        $negocio = $request->user()->negocio()->make($data);
        $negocio->aprobado_at = null;
        $negocio->save();
        Barrio::registrarSiEsNuevo($data['barrio'], $request->user()->id);
        $this->sincronizarCategorias($negocio, $categorias);

        $this->guardarImagen($request, $negocio);
        AprobacionNegocios::avisarAdministradores($negocio);

        return response()->json([
            'negocio' => $this->conRol($negocio, Negocio::ROL_PROPIETARIO),
            'message' => 'Tu negocio quedó en revisión. Mientras tanto sube tus productos: cuando lo aprobemos aparecerá al público.',
        ], 201);
    }

    /**
     * El dueño corrigió lo que pidió el administrador y lo manda a revisar
     * otra vez.
     */
    public function pedirRevision(Request $request, Negocio $negocio): JsonResponse
    {
        if (! $negocio->administra($request->user())) {
            return $this->sinAcceso();
        }
        $negocio = AprobacionNegocios::pedirRevision($negocio);

        return response()->json([
            'negocio' => $this->conRol($negocio, $negocio->miembrosActivos()->whereKey($request->user()->id)->first()?->pivot->rol),
            'message' => 'Listo, lo revisaremos de nuevo. Te avisamos cuando esté publicado.',
        ]);
    }

    /**
     * Cierres del horario automático que debo confirmar: los de mis negocios
     * que cierran en menos de HorarioNegocio::PREGUNTA_CIERRE_MINUTOS. Solo el
     * propietario abre y cierra el negocio, así que solo a él se le pregunta.
     */
    public function cierresPorConfirmar(Request $request): JsonResponse
    {
        $ahora = now();

        $cierres = $request->user()->negociosActivos()
            ->whereNotNull('negocios.horario')
            ->whereNull('negocios.desactivado_at')
            ->get()
            ->filter(fn (Negocio $n) => $n->puede($request->user(), 'cambiar_estado'))
            ->map(function (Negocio $negocio) use ($ahora) {
                $cierre = HorarioNegocio::cierreSinConfirmar($negocio, $ahora);

                return $cierre ? [
                    'id' => $negocio->id,
                    'nombre' => $negocio->nombre,
                    'cierra_texto' => HorarioNegocio::hora($cierre->format('H:i')),
                    'segundos' => (int) $ahora->diffInSeconds($cierre),
                    // Para el reloj de «otra hora»: se acepta lo que va después
                    // de `ahora` y hasta `hasta` (el cierre + MAX_HORAS_AJUSTE).
                    'cierra' => $cierre->format('H:i'),
                    'ahora' => $ahora->format('H:i'),
                    'hasta' => $cierre->copy()->addHours(HorarioNegocio::MAX_HORAS_AJUSTE)->format('H:i'),
                ] : null;
            })
            ->filter()
            ->values();

        return response()->json(['cierres' => $cierres]);
    }

    /**
     * Responder si cierro a la hora del horario. Sin `hora`, sí; con `hora`
     * (HH:mm), cierro a esa, solo por hoy: el horario semanal no cambia.
     */
    public function confirmarCierre(Request $request, Negocio $negocio): JsonResponse
    {
        if (! $negocio->puede($request->user(), 'cambiar_estado')) {
            return response()->json(['message' => 'No tienes permiso para abrir o cerrar el negocio.'], 403);
        }

        $datos = $request->validate(
            ['hora' => ['nullable', 'date_format:H:i']],
            ['hora.date_format' => 'Escribe la hora como 21:30.'],
        );

        $ahora = now();
        $cierre = HorarioNegocio::cierreSinConfirmar($negocio, $ahora);
        if (! $cierre) {
            return response()->json(['message' => 'Ya no hay un cierre por confirmar.'], 409);
        }

        $nuevo = null;
        if (! empty($datos['hora'])) {
            // La próxima vez que el reloj marque esa hora.
            $nuevo = $ahora->copy()->setTimeFromTimeString($datos['hora']);
            if ($nuevo->lte($ahora)) {
                $nuevo->addDay();
            }
            if ($nuevo->gt($cierre->copy()->addHours(HorarioNegocio::MAX_HORAS_AJUSTE))) {
                throw ValidationException::withMessages([
                    'hora' => ['Esa hora ya pasó o queda muy lejos. Escribe una hora cercana.'],
                ]);
            }
        }

        HorarioNegocio::responderCierre($negocio, $cierre, $nuevo);

        return response()->json(['message' => 'Listo, quedó guardado.']);
    }

    /**
     * Ver UN negocio mío (soy miembro activo: propietario o trabajador).
     */
    public function show(Request $request, Negocio $negocio): JsonResponse
    {
        if (! $negocio->esMiembroActivo($request->user())) {
            return $this->sinAcceso();
        }

        $rol = $negocio->miembros()->whereKey($request->user()->id)->first()?->pivot->rol;

        return response()->json(['negocio' => $this->conRol($negocio, $rol)]);
    }

    /**
     * Nivel de confiabilidad del negocio y por qué (últimos eventos), para
     * que el equipo sepa qué mejorar. Cualquier miembro activo lo ve.
     */
    public function reputacion(Request $request, Negocio $negocio): JsonResponse
    {
        if (! $negocio->esMiembroActivo($request->user())) {
            return $this->sinAcceso();
        }

        return response()->json([
            'reputacion' => Reputacion::resumen(Reputacion::NEGOCIO, $negocio),
            'tiempo_preparacion' => $negocio->tiempo_preparacion,
            'eventos' => Reputacion::historial(Reputacion::NEGOCIO, $negocio),
        ]);
    }

    /**
     * Actualizar un negocio. Solo el PROPIETARIO puede editar los datos del
     * negocio (los trabajadores gestionan catálogo y pedidos, no esto).
     */
    public function update(Request $request, Negocio $negocio): JsonResponse
    {
        if (! $negocio->administra($request->user())) {
            if (! $negocio->puede($request->user(), 'cambiar_estado') || ! $request->exists('activo')
                || array_diff(array_keys($request->all()), ['activo', '_method'])) {
                return $this->sinAcceso('No tienes permiso para editar la información del negocio.');
            }
        }

        $this->horarioDesdeJson($request);

        $data = $request->validate([
            'nombre' => ['sometimes', 'required', 'string', 'max:255'],
            'descripcion' => ['nullable', 'string'],
            'categoria' => ['sometimes', 'required_without:categorias', 'nullable', 'string', 'max:100'],
            'categorias' => ['sometimes', 'array', 'min:1'],
            'categorias.*' => ['required', 'string', 'max:100', 'distinct'],
            'direccion' => ['sometimes', 'required', 'string', 'max:255', new Direccion],
            'barrio' => ['sometimes', 'required', 'string', 'max:100', 'regex:'.Direccion::BARRIO],
            'telefono' => ['nullable', 'string', new Telefono],
            'activo' => ['sometimes', 'boolean'],
            // Tiempo promedio que promete para tener listo un pedido (minutos).
            'tiempo_preparacion' => ['sometimes', 'integer', 'min:5', 'max:180'],
            // ¿Lleva pedidos a domicilio? Si no, solo se le pide para recoger.
            'hace_domicilios' => ['sometimes', 'boolean'],
            // Sin local: trabaja bajo pedido desde su casa (su ubicación no es pública).
            'desde_casa' => ['sometimes', 'boolean'],
            'imagen' => ['sometimes', 'image', 'max:4096'],
        ] + NombresAlternos::reglas() + self::reglasUbicacion() + HorarioNegocio::reglas());

        if (array_key_exists('horario', $data)) {
            $data['horario'] = HorarioNegocio::normalizar($data['horario']);
        }
        if (array_key_exists('nombres_alternos', $data)) {
            $data['nombres_alternos'] = NombresAlternos::limpiar($data['nombres_alternos'], $data['nombre'] ?? $negocio->nombre);
        }

        if (array_key_exists('categorias', $data) || array_key_exists('categoria', $data)) {
            $categorias = $this->normalizarCategorias($data, $negocio);
            unset($data['categorias']);
            $data['categoria'] = $categorias[0] ?? null;
        }

        $negocio = DB::transaction(function () use ($negocio, $data) {
            // Comparte el bloqueo con la creación de pedidos.
            $negocio = Negocio::lockForUpdate()->findOrFail($negocio->id);
            if (array_key_exists('activo', $data)) {
                if (! $data['activo']) {
                    // Cerrar solo frena pedidos nuevos: los que ya lleva un
                    // domiciliario siguen su camino con la tienda cerrada.
                    $this->validarSinPedidosPendientes($negocio, Pedido::NECESITAN_TIENDA, 'cerrar la tienda');
                }
                if ((bool) $data['activo'] !== $negocio->activo) {
                    $negocio->activo_cambiado_at = now();
                }
            }
            self::exigirPuntoDesdeCasa($negocio, $data);
            $negocio->update($data);

            return $negocio;
        });
        if (array_key_exists('barrio', $data)) {
            Barrio::registrarSiEsNuevo($data['barrio'], $request->user()->id);
        }

        if (isset($categorias)) {
            $this->sincronizarCategorias($negocio, $categorias);
        }

        $this->guardarImagen($request, $negocio);

        return response()->json([
            'negocio' => $this->conRol($negocio, $negocio->miembros()->whereKey($request->user()->id)->first()?->pivot->rol),
        ]);
    }

    /**
     * No deja cerrar o desactivar con pedidos en `$estados`, y dice cuáles son
     * y qué hacer con ellos (antes solo decía «tienes pedidos en proceso»).
     *
     * @param  list<string>  $estados
     */
    private function validarSinPedidosPendientes(Negocio $negocio, array $estados, string $accion): void
    {
        $pedidos = $negocio->pedidos()->whereIn('estado', $estados)->orderBy('id')->get(['id', 'codigo', 'estado']);
        if ($pedidos->isEmpty()) {
            return;
        }

        if ($pedidos->count() === 1) {
            $p = $pedidos->first();
            abort(409, "Aún no puedes {$accion}: el pedido {$p->codigo} ({$p->estadoLabel()}) todavía está en curso. ".self::queHacerCon($p->estado));
        }

        $codigos = $pedidos->take(3)->pluck('codigo')->implode(', ').($pedidos->count() > 3 ? ' y otros' : '');
        abort(409, "Aún no puedes {$accion}: tienes {$pedidos->count()} pedidos en curso ({$codigos}). Atiéndelos o cancélalos en Pedidos y vuelve a intentarlo.");
    }

    /** Lo que la tienda tiene que hacer para que ese pedido deje de frenarla. */
    private static function queHacerCon(string $estado): string
    {
        return match ($estado) {
            'pendiente' => 'Acéptalo o recházalo y vuelve a intentarlo.',
            'aceptado' => 'Márcalo listo y entrégaselo al domiciliario, o cancélalo.',
            'listo', 'tomado' => 'Entrégaselo al domiciliario (pídele su código) o cancélalo.',
            'devolviendo' => 'El domiciliario te lo está devolviendo: recíbelo primero.',
            default => 'Espera a que el domiciliario lo entregue.',
        };
    }

    /**
     * La app manda el formulario del negocio como multipart (por la imagen),
     * así que el horario llega como texto JSON: se convierte a arreglo.
     */
    private function horarioDesdeJson(Request $request): void
    {
        $horario = $request->input('horario');
        if (is_string($horario)) {
            if ($horario === '') {
                $request->merge(['horario' => null]);

                return;
            }
            try {
                $horario = json_decode($horario, true, flags: JSON_THROW_ON_ERROR);
            } catch (\JsonException) {
                throw ValidationException::withMessages(['horario' => 'El horario no tiene un formato válido. Revisa los días y las horas.']);
            }
            $request->merge(['horario' => $horario]);
        }
    }

    /**
     * Pin del negocio en el mapa: van juntos, y vacíos lo quitan del mapa.
     *
     * @return array<string, array<int, string>>
     */
    private static function reglasUbicacion(): array
    {
        return [
            'lat' => ['nullable', 'required_with:lng', 'numeric', 'between:-90,90'],
            'lng' => ['nullable', 'required_with:lat', 'numeric', 'between:-180,180'],
        ];
    }

    /**
     * Quien trabaja desde su casa tiene que marcarla: no sale en el mapa, pero
     * sin el punto nadie sabría llegar a recoger. Solo se mira si cambia algo de eso.
     */
    private static function exigirPuntoDesdeCasa(Negocio $negocio, array $data): void
    {
        if (! array_intersect(['desde_casa', 'lat', 'lng'], array_keys($data))) {
            return;
        }
        $queda = (clone $negocio)->fill($data);
        if ($queda->desde_casa && ! $queda->tieneUbicacion()) {
            throw ValidationException::withMessages(['lat' => 'Marca tu casa en el mapa: solo la verá quien vaya a recoger un pedido o tenga una cita confirmada.']);
        }
    }

    /** Resource del negocio + el rol del usuario en él (para la app). */
    private function conRol(Negocio $negocio, ?string $rol): array
    {
        return (new NegocioResource($negocio->load('tiposNegocio')))->resolve() + [
            'rol' => $rol, 'permisos' => $negocio->permisosPara(request()->user()),
            'puede_producir' => request()->user() ? self::puedeProducir($negocio, request()->user()) : false,
            'marca_llegada' => request()->user() ? Llegadas::puedeMarcar($negocio, request()->user()) : false,
            'aprobacion' => AprobacionNegocios::paraDueno($negocio),
        ];
    }

    /** ¿Ve «Producción» en la app? (Inventario y producción encendido y permiso produccion.gestionar) */
    private static function puedeProducir(Negocio $negocio, User $user): bool
    {
        return Modelos::activo($negocio) && Gestion::puede($user, $negocio, 'produccion.gestionar');
    }

    private function sinAcceso(string $mensaje = 'No tienes acceso a este negocio.'): JsonResponse
    {
        return response()->json(['message' => $mensaje], 403);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<int, string>
     */
    private function normalizarCategorias(array $data, ?Negocio $negocio = null): array
    {
        $categorias = $data['categorias'] ?? [];

        if (! is_array($categorias)) {
            $categorias = [];
        }

        if (isset($data['categoria']) && is_string($data['categoria']) && trim($data['categoria']) !== '') {
            array_unshift($categorias, $data['categoria']);
        }

        $nombres = collect($categorias)
            ->map(fn ($valor) => Str::of((string) $valor)->squish()->title()->toString())
            ->filter()
            ->unique(fn (string $valor) => Str::slug($valor))
            ->values()
            ->all();
        // Un negocio que ya era droguería puede seguir editando lo demás: el público no lo ve.
        $yaTenia = $negocio?->tiposNegocio->pluck('slug')->all() ?? [];
        if (collect($nombres)->contains(fn (string $n) => Droguerias::oculto($n) && ! in_array(Str::slug($n), $yaTenia, true))) {
            throw ValidationException::withMessages(['categorias' => Droguerias::MENSAJE]);
        }

        return $nombres;
    }

    /**
     * @param  array<int, string>  $categorias
     */
    private function sincronizarCategorias(Negocio $negocio, array $categorias): void
    {
        $ids = collect($categorias)->map(function (string $nombre) {
            return TipoNegocio::firstOrCreate(
                ['slug' => Str::slug($nombre)],
                ['nombre' => $nombre],
            )->id;
        });

        $negocio->tiposNegocio()->sync($ids);
    }

    /**
     * Guarda la imagen subida (si viene) en storage/public/negocios y la
     * asigna al negocio, borrando la anterior. `imagen` no está en $fillable:
     * se asigna explícitamente para evitar mass-assignment de rutas arbitrarias.
     */
    private function guardarImagen(Request $request, Negocio $negocio): void
    {
        if (! $request->hasFile('imagen')) {
            return;
        }

        if ($negocio->imagen) {
            FotoOptimizada::eliminarCatalogo($negocio->imagen);
        }

        $negocio->imagen = FotoOptimizada::guardarEn($request->file('imagen'), 'negocios');
        $negocio->save();
    }
}
