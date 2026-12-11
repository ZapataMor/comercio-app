<?php

namespace App\Http\Controllers\Web;

use App\Gestion\Etapas;
use App\Gestion\Garantias;
use App\Gestion\Gestion;
use App\Gestion\Inventario;
use App\Gestion\Trabajos;
use App\Http\Controllers\Controller;
use App\Models\Cotizacion;
use App\Models\Negocio;
use App\Notifications\CotizacionRecibida;
use App\Support\Parcial;
use App\Support\Push;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

/**
 * «Pedidos a la medida» → Trabajos en curso: las cotizaciones aprobadas, con
 * su fecha de entrega, prioridad y estado. Reglas en App\Gestion\Trabajos.
 *
 * Ver: quien pueda abrir el módulo. Cambiar: «medida.trabajos». Mandar a
 * producción, además: Inventario y producción encendido y «produccion.gestionar».
 */
class TrabajosController extends Controller
{
    public const VISTAS = ['en_curso' => 'En curso', 'atrasados' => 'Atrasados', 'entregados' => 'Entregados', 'todos' => 'Todos'];

    public function index(Request $request): View|Response
    {
        $negocio = $this->negocio($request);
        $this->verModulo($request);

        $vista = array_key_exists((string) $request->query('vista'), self::VISTAS) ? $request->query('vista') : 'en_curso';
        $buscar = trim((string) $request->query('buscar', ''));
        $base = fn () => $negocio->cotizaciones()->whereNotNull('trabajo_estado');

        $query = $base()->with(['producciones' => fn ($q) => $q->whereNull('anulada_at')->latest('id')]);
        match ($vista) {
            'atrasados' => $query->atrasados(),
            'entregados' => $query->where('trabajo_estado', 'entregado'),
            'todos' => null,
            default => $query->trabajosAbiertos(),
        };
        $vista === 'entregados' ? $query->latest('entregado_at') : $query->ordenTrabajos();
        if ($buscar !== '') {
            $numero = (int) preg_replace('/\D/', '', $buscar);
            $query->where(fn ($q) => $q->where('cliente_nombre', 'like', '%'.$buscar.'%')
                ->orWhere('titulo', 'like', '%'.$buscar.'%')
                ->when($numero > 0, fn ($q) => $q->orWhere('numero', $numero)));
        }
        $trabajos = $query->paginate(20)->withQueryString();

        $puedeProducir = $this->puedeProducir($request);

        return Parcial::o($request, 'negocio.trabajos', [
            'trabajos' => $trabajos,
            'vista' => $vista,
            'buscar' => $buscar,
            'filtrado' => $vista !== 'en_curso' || $buscar !== '',
            'cuentaTexto' => $trabajos->total().' '.($trabajos->total() === 1 ? 'trabajo' : 'trabajos'),
            'cuentas' => [
                'en_curso' => $base()->trabajosAbiertos()->count(),
                'atrasados' => $base()->atrasados()->count(),
                'entregados' => $base()->where('trabajo_estado', 'entregado')->count(),
                'todos' => $base()->count(),
            ],
            'pestanas' => CotizacionesController::pestanas($negocio),
            'resumen' => [
                'enCurso' => $base()->trabajosAbiertos()->count(),
                'enCursoValor' => (int) $base()->trabajosAbiertos()->sum('total'),
                'atrasados' => $base()->atrasados()->count(),
                'semana' => $base()->trabajosAbiertos()->whereDate('entrega_estimada', '>=', today()->toDateString())->whereDate('entrega_estimada', '<=', today()->addDays(7)->toDateString())->count(),
                'listos' => $base()->where('trabajo_estado', 'listo')->count(),
                'entregadosMes' => $base()->where('trabajo_estado', 'entregado')->where('entregado_at', '>=', now()->startOfMonth())->count(),
            ],
            'puedeLlevar' => $this->puedeLlevar($request),
            'puedeProducir' => $puedeProducir,
            'puedeGarantias' => Gestion::puede($request->user(), $negocio, Garantias::PERMISO),
            'modelos' => $puedeProducir ? $negocio->modelosProduccion()->orderBy('nombre')->get(['id', 'nombre']) : collect(),
        ], ['resultados' => 'negocio._trabajos_resultados']);
    }

    /** Empezar, listo, entregar o volver un paso. */
    public function mover(Request $request, int $trabajo): RedirectResponse
    {
        $modelo = $this->trabajo($request, $trabajo);
        $datos = $request->validate(['accion' => ['required', Rule::in(['empezar', 'listo', 'entregar', 'volver'])]]);
        Trabajos::mover($modelo, $datos['accion']);
        // Al cliente con la app le avisa cuando está listo y cuando se entrega.
        if (in_array($datos['accion'], ['listo', 'entregar'], true) && ($cliente = $modelo->clienteEnApp())) {
            Push::enviar($cliente, new CotizacionRecibida($modelo, $datos['accion'] === 'listo' ? 'listo' : 'entregado'));
        }

        return back()->with('ok', $modelo->codigo().' · '.$modelo->titulo.': '.mb_strtolower($modelo->trabajoTexto()).'.');
    }

    /** Fecha de entrega y prioridad. */
    public function planear(Request $request, int $trabajo): RedirectResponse
    {
        $modelo = $this->trabajo($request, $trabajo);
        $datos = $request->validate([
            'entrega_estimada' => ['nullable', 'date_format:Y-m-d'],
            'prioridad' => ['required', Rule::in(array_keys(Cotizacion::PRIORIDADES))],
        ], [], ['entrega_estimada' => 'fecha de entrega']);
        Trabajos::planear($modelo, $datos['entrega_estimada'] ?? null, $datos['prioridad']);

        return back()->with('ok', 'Se guardaron la fecha y la prioridad de '.$modelo->codigo().'.');
    }

    /** Meses de garantía de un trabajo ya entregado (cuentan desde la entrega). */
    public function garantia(Request $request, int $trabajo): RedirectResponse
    {
        $modelo = $this->trabajo($request, $trabajo);
        $datos = $request->validate(['garantia_meses' => ['required', 'integer', 'min:0', 'max:'.Cotizacion::MAX_GARANTIA_MESES]], [], ['garantia_meses' => 'garantía']);
        Trabajos::garantia($modelo, (int) $datos['garantia_meses']);

        return back()->with('ok', $modelo->garantia_hasta
            ? 'La garantía de '.$modelo->codigo().' va hasta el '.$modelo->garantia_hasta->locale('es')->translatedFormat('j \d\e F \d\e Y').'.'
            : $modelo->codigo().' quedó sin garantía.');
    }

    /** Lo crea en Inventario y producción, enlazado al trabajo. */
    public function produccion(Request $request, int $trabajo): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $modelo = $this->trabajo($request, $trabajo);
        abort_unless($this->puedeProducir($request), 403, 'Necesitas Inventario y producción y permiso para registrar lo que se hace.');
        $request->merge(['cantidad' => Inventario::leerNumero($request->input('cantidad')) ?? '1']);
        $datos = $request->validate([
            'modelo_id' => ['nullable', 'integer', Rule::exists('modelos_produccion', 'id')->where('negocio_id', $negocio->id)],
            'cantidad' => ['required', 'numeric', 'gt:0', 'max:'.Etapas::MAX_CANTIDAD],
        ]);
        $modeloProduccion = filled($datos['modelo_id'] ?? null) ? $negocio->modelosProduccion()->find($datos['modelo_id']) : null;
        $produccion = Trabajos::aProduccion($negocio, $modelo, $modeloProduccion, (float) $datos['cantidad'], $request->user());

        return redirect()->route('negocio.inventario.produccion')->with('abrir', 'produccion-'.$produccion->id)
            ->with('ok', 'Se anotó «'.$produccion->nombre.'» para '.$modelo->codigo().'. Ajusta los materiales y márcala terminada cuando esté hecha: el trabajo quedará listo para entregar.');
    }

    private function trabajo(Request $request, int $id): Cotizacion
    {
        $this->verModulo($request);
        abort_unless($this->puedeLlevar($request), 403, 'No tienes permiso para llevar los trabajos.');

        return $this->negocio($request)->cotizaciones()->whereNotNull('trabajo_estado')->findOrFail($id);
    }

    private function verModulo(Request $request): void
    {
        abort_unless(Gestion::puedeVerModulo($request->user(), $this->negocio($request), 'medida'), 403, 'Pedidos a la medida no está activo para este negocio o no tienes permiso.');
    }

    private function puedeLlevar(Request $request): bool
    {
        return Gestion::puede($request->user(), $this->negocio($request), Trabajos::PERMISO);
    }

    private function puedeProducir(Request $request): bool
    {
        $negocio = $this->negocio($request);

        return Gestion::tieneModulo($negocio, 'inventario') && Gestion::puede($request->user(), $negocio, 'produccion.gestionar');
    }

    private function negocio(Request $request): Negocio
    {
        return $request->attributes->get('negocio_web');
    }
}
