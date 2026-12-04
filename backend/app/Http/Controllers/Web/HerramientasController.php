<?php

namespace App\Http\Controllers\Web;

use App\Gestion\Gestion;
use App\Gestion\Herramientas;
use App\Http\Controllers\Controller;
use App\Models\Herramienta;
use App\Models\HerramientaEvento;
use App\Models\Negocio;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;

/**
 * Herramientas con hoja de vida (Inventario y producción › Herramientas).
 * La tarjeta de cada tipo (Pulidora 4 1/2") está en InventarioController;
 * aquí va cada herramienta (PUL-03): su hoja de vida (un modal encima de la
 * lista), añadir las que llegan, estado, responsable, mantenimientos y notas.
 *
 * Ver: cualquiera que pueda abrir el módulo. Cambiar: «inventario.editar».
 */
class HerramientasController extends Controller
{
    /**
     * La hoja de vida se abre en un modal encima de Herramientas (la arma
     * InventarioController@index con ?herramienta=). Esta dirección queda
     * para los enlaces viejos, que llevan allá, y para imprimirla (?imprimir=1).
     */
    public function ver(Request $request, int $herramienta): View|RedirectResponse
    {
        $negocio = $this->negocio($request);
        $this->verModulo($request);
        $h = $negocio->herramientas()->findOrFail($herramienta);
        if (! $request->boolean('imprimir')) {
            return redirect()->to(self::url($h, self::etapaPedida($request)));
        }
        // Impresa no lleva botones ni formularios.
        return view('negocio.herramienta_imprimir', self::hoja($request, $negocio, $h->id, false));
    }

    /**
     * Todo lo que muestra la hoja de vida de una herramienta, o null si no es
     * del negocio. La usan el modal (InventarioController@index) y la impresión.
     */
    public static function hoja(Request $request, Negocio $negocio, int $id, bool $puedeEditar): ?array
    {
        $h = $negocio->herramientas()->with(['articulo', 'responsable', 'sede', 'eventos.usuario'])->find($id);
        if (! $h) {
            return null;
        }
        $mantenimientos = $h->eventos->where('tipo', 'mantenimiento');

        return [
            'h' => $h,
            'etapa' => self::etapaPedida($request),
            'listaMantenimientos' => $mantenimientos->values(),
            'listaUso' => $h->eventos->whereIn('tipo', self::EVENTOS_DE_USO)->values(),
            'mantenimientos' => $mantenimientos->count(),
            'gastoMantenimiento' => (int) $mantenimientos->sum('costo'),
            'ultimoMantenimiento' => $mantenimientos->first(),
            'responsables' => $negocio->miembrosActivos()->orderBy('name')->get(['users.id', 'users.name']),
            'sedes' => $negocio->sedes()->where('activa', true)->orderByDesc('principal')->orderBy('nombre')->get(),
            'puedeEditar' => $puedeEditar,
        ];
    }

    /** Dónde se ve la hoja de vida: Herramientas con su modal abierto en una etapa (la ficha no va en la dirección). */
    public static function url(Herramienta $h, string $etapa = 'ficha'): string
    {
        return route('negocio.inventario', array_filter(['tipo' => 'herramienta', 'herramienta' => $h->id, 'pestana' => $etapa === 'ficha' ? null : $etapa]));
    }

    /**
     * Las etapas de la hoja de vida, para no mostrar todo de golpe: la ficha,
     * los mantenimientos, su estado y quién la tiene, y el historial completo.
     */
    public const ETAPAS = [
        'ficha' => 'Ficha',
        'mantenimientos' => 'Mantenimientos',
        'uso' => 'Estado y uso',
        'historial' => 'Historial',
    ];

    /** Lo que sale en «Estado y uso»: cuándo llegó, sus cambios de estado, quién la tuvo y su baja. */
    private const EVENTOS_DE_USO = ['alta', 'estado', 'asignacion', 'baja'];

    /** En qué etapa va cada formulario: si vuelve con errores, se abre en la suya. */
    private const ETAPA_DEL_FORMULARIO = [
        'datos' => 'ficha',
        'mantenimiento' => 'mantenimientos',
        'estado' => 'uso',
        'responsable' => 'uso',
        'nota' => 'historial',
    ];

    private static function etapaPedida(Request $request): string
    {
        $formulario = $request->old('_form');
        if (is_string($formulario) && isset(self::ETAPA_DEL_FORMULARIO[$formulario])) {
            return self::ETAPA_DEL_FORMULARIO[$formulario];
        }
        $pedida = $request->query('pestana');

        return is_string($pedida) && isset(self::ETAPAS[$pedida]) ? $pedida : 'ficha';
    }

    /**
     * Después de anotar algo se vuelve a la hoja de vida, en su etapa. Si se
     * venía de Herramientas con filtros (u otra página de la lista), se vuelve
     * a esa misma dirección con el modal abierto.
     */
    private function volverA(Herramienta $h, string $etapa): RedirectResponse
    {
        $antes = parse_url(url()->previous());
        parse_str($antes['query'] ?? '', $consulta);
        $esLista = ($antes['path'] ?? '') === parse_url(route('negocio.inventario'), PHP_URL_PATH);
        if (! $esLista || (int) ($consulta['herramienta'] ?? 0) !== $h->id) {
            return redirect()->to(self::url($h, $etapa));
        }
        // Los filtros que traía (buscar, categoría, página…) se quedan; la etapa es la de la acción.
        $filtros = array_diff_key($consulta, array_flip(['tipo', 'herramienta', 'pestana', 'parcial']));

        return redirect()->to(route('negocio.inventario', ['tipo' => 'herramienta', ...$filtros, 'herramienta' => $h->id, 'pestana' => $etapa === 'ficha' ? null : $etapa]));
    }

    /** Llegaron más herramientas de este tipo. */
    public function agregar(Request $request, int $articulo): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $this->editar($request);
        $a = $negocio->articulosInventario()->where('tipo', 'herramienta')->findOrFail($articulo);
        $request->merge(['costo' => self::pesos($request->input('costo'))]);
        $datos = $request->validate([
            'cantidad' => ['required', 'integer', 'min:1', 'max:'.Herramientas::MAXIMO_POR_VEZ],
            'comprada_el' => ['nullable', 'date', 'before_or_equal:today'],
            'costo' => ['nullable', 'integer', 'min:0', 'max:9999999999'],
            'cada_dias' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'serial' => ['nullable', 'string', 'max:80'],
            'nota' => ['nullable', 'string', 'max:500'],
        ], [
            'cantidad.integer' => 'Las herramientas se cuentan enteras: 1, 2, 3…',
            'comprada_el.before_or_equal' => 'La fecha de compra no puede ser después de hoy.',
        ], $this->nombres());

        $nuevas = Herramientas::agregar($a, (int) $datos['cantidad'], $request->user(), array_filter($datos, fn ($v) => $v !== null && $v !== ''));

        return redirect()->to(url()->previous())->with('ok', ($nuevas->count() === 1 ? 'Se añadió ' : 'Se añadieron ').Herramientas::rango($nuevas->pluck('codigo')->all()).' a «'.$a->nombre.'».');
    }

    /** Sus datos: serial, compra, costo, garantía, mantenimiento, sede y notas. */
    public function guardar(Request $request, int $herramienta): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $this->editar($request);
        $h = $negocio->herramientas()->findOrFail($herramienta);
        $request->merge(['costo' => self::pesos($request->input('costo'))]);
        $datos = $request->validate([
            'serial' => ['nullable', 'string', 'max:80'],
            'comprada_el' => ['nullable', 'date', 'before_or_equal:today'],
            'costo' => ['nullable', 'integer', 'min:0', 'max:9999999999'],
            'garantia_hasta' => ['nullable', 'date'],
            'cada_dias' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'proximo_mantenimiento' => ['nullable', 'date'],
            'sede_id' => ['nullable', 'integer', Rule::exists('sedes', 'id')->where('negocio_id', $negocio->id)->where('activa', true)],
            'notas' => ['nullable', 'string', 'max:3000'],
        ], [
            'comprada_el.before_or_equal' => 'La fecha de compra no puede ser después de hoy.',
            'sede_id.exists' => 'Elige una sede activa del negocio.',
        ], $this->nombres());

        $antes = $h->proximo_mantenimiento?->toDateString();
        $campos = collect($datos)->only(['serial', 'comprada_el', 'costo', 'garantia_hasta', 'cada_dias', 'notas'])
            ->map(fn ($v) => is_string($v) ? (trim($v) === '' ? null : trim($v)) : $v)->all();
        if ($request->has('sede_id')) {
            $campos['sede_id'] = $datos['sede_id'] ?? null;
        }
        $h->fill($campos);
        if (! $h->deBaja()) {
            // Una fecha cambiada a mano manda; si no, sale de «cada cuántos días».
            $escrito = $datos['proximo_mantenimiento'] ?? null;
            if (filled($escrito) && $escrito !== $antes) {
                $h->proximo_mantenimiento = $escrito;
            } elseif ($h->cada_dias && ($h->isDirty('cada_dias') || blank($escrito))) {
                Herramientas::recalcularProximo($h);
            } elseif (blank($escrito)) {
                $h->proximo_mantenimiento = null;
            }
        }
        $h->save();

        return $this->volverA($h, 'ficha')->with('ok', 'Se guardaron los datos de '.$h->codigo.'.');
    }

    public function estado(Request $request, int $herramienta): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $this->editar($request);
        $h = $negocio->herramientas()->with('articulo')->findOrFail($herramienta);
        $datos = $request->validate([
            'estado' => ['required', Rule::in(array_keys(Herramienta::ESTADOS))],
            'nota' => ['nullable', 'string', 'max:500'],
        ], [], $this->nombres());

        Herramientas::cambiarEstado($h, $datos['estado'], $request->user(), $datos['nota'] ?? null);

        return $this->volverA($h, 'uso')->with('ok', $h->codigo.' quedó «'.$h->estadoTexto().'».'.($h->deBaja() ? ' Ya no cuenta en la existencia.' : ''));
    }

    public function asignar(Request $request, int $herramienta): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $this->editar($request);
        $h = $negocio->herramientas()->with('responsable')->findOrFail($herramienta);
        $datos = $request->validate([
            'user_id' => ['nullable', 'integer'],
            'nota' => ['nullable', 'string', 'max:500'],
        ], [], $this->nombres());
        $responsable = null;
        if (! empty($datos['user_id'])) {
            $responsable = $negocio->miembrosActivos()->whereKey((int) $datos['user_id'])->first();
            if (! $responsable instanceof User) {
                throw ValidationException::withMessages(['user_id' => 'Elige a alguien del equipo.']);
            }
        }

        Herramientas::asignar($h, $responsable, $request->user(), $datos['nota'] ?? null);

        return $this->volverA($h, 'uso')
            ->with('ok', $responsable ? $h->codigo.' quedó a cargo de '.$responsable->name.'.' : $h->codigo.' ya no la tiene nadie.');
    }

    public function mantenimiento(Request $request, int $herramienta): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $this->editar($request);
        $h = $negocio->herramientas()->findOrFail($herramienta);
        $request->merge(['costo' => self::pesos($request->input('costo'))]);
        $datos = $request->validate([
            'fecha' => ['required', 'date', 'before_or_equal:today'],
            'clase' => ['required', Rule::in(array_keys(HerramientaEvento::CLASES))],
            'descripcion' => ['required', 'string', 'max:2000'],
            'costo' => ['nullable', 'integer', 'min:0', 'max:9999999999'],
            'hecho_por' => ['nullable', 'string', 'max:120'],
            'queda_lista' => ['boolean'],
        ], [
            'fecha.before_or_equal' => 'Anota los mantenimientos que ya se hicieron (hoy o antes).',
            'descripcion.required' => 'Cuenta qué se le hizo: cambio de carbones, limpieza, se cambió el cable…',
        ], $this->nombres());
        $datos['queda_lista'] = $request->boolean('queda_lista');

        $e = Herramientas::mantenimiento($h, $datos, $request->user());

        return $this->volverA($h, 'mantenimientos')
            ->with('ok', 'Quedó anotad'.($e->clase === 'reparacion' ? 'a la reparación' : 'o el mantenimiento '.mb_strtolower(HerramientaEvento::CLASES[$e->clase])).' de '.$h->codigo.'.'
                .($h->proximo_mantenimiento ? ' El próximo: '.$h->proximo_mantenimiento->locale('es')->translatedFormat('j \d\e F').'.' : ''));
    }

    public function nota(Request $request, int $herramienta): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $this->editar($request);
        $h = $negocio->herramientas()->findOrFail($herramienta);
        $datos = $request->validate(['texto' => ['required', 'string', 'max:2000']], [], ['texto' => 'nota']);

        Herramientas::nota($h, $datos['texto'], $request->user());

        return $this->volverA($h, 'historial')->with('ok', 'Se anotó en la hoja de vida de '.$h->codigo.'.');
    }

    public function borrarEvento(Request $request, int $herramienta, int $evento): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $this->editar($request);
        $h = $negocio->herramientas()->findOrFail($herramienta);
        $e = $h->eventos()->findOrFail($evento);

        Herramientas::borrarEvento($h, $e);

        return $this->volverA($h, $e->tipo === 'mantenimiento' ? 'mantenimientos' : 'historial')->with('ok', 'Se borró de la hoja de vida.');
    }

    // ------------------------------------------------------------- Apoyo

    /** «$ 289.000» → «289000». */
    private static function pesos(mixed $valor): ?string
    {
        return filled($valor) ? preg_replace('/\D/', '', (string) $valor) : null;
    }

    private function nombres(): array
    {
        return [
            'cantidad' => 'cantidad', 'comprada_el' => 'fecha de compra', 'costo' => 'costo', 'cada_dias' => 'cada cuántos días',
            'serial' => 'serial', 'nota' => 'nota', 'garantia_hasta' => 'garantía', 'proximo_mantenimiento' => 'próximo mantenimiento',
            'sede_id' => 'sede', 'notas' => 'notas', 'estado' => 'estado', 'user_id' => 'responsable', 'fecha' => 'fecha',
            'clase' => 'tipo de mantenimiento', 'descripcion' => 'qué se hizo', 'hecho_por' => 'quién lo hizo',
        ];
    }

    private function editar(Request $request): void
    {
        $this->verModulo($request);
        abort_unless($this->puedeEditar($request), 403, 'No tienes permiso para cambiar el inventario.');
    }

    private function verModulo(Request $request): void
    {
        abort_unless(Gestion::puedeVerModulo($request->user(), $this->negocio($request), 'inventario'), 403, 'Inventario y producción no está activo para este negocio o no tienes permiso.');
    }

    private function puedeEditar(Request $request): bool
    {
        return Gestion::puede($request->user(), $this->negocio($request), 'inventario.editar');
    }

    private function negocio(Request $request): Negocio
    {
        return $request->attributes->get('negocio_web');
    }
}
