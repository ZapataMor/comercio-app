<?php

namespace App\Http\Controllers\Web;

use App\Gestion\Garantias;
use App\Gestion\Gestion;
use App\Gestion\Visitas;
use App\Http\Controllers\Controller;
use App\Models\Negocio;
use App\Models\ReclamoGarantia;
use App\Support\Parcial;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

/**
 * «Pedidos a la medida» → Garantías: los reclamos de los trabajos entregados.
 * Reglas en App\Gestion\Garantias.
 *
 * Ver: quien pueda abrir el módulo. Registrar y llevar reclamos: «medida.garantias».
 */
class GarantiasController extends Controller
{
    public const VISTAS = [
        'abiertos' => 'Abiertos',
        'demorados' => 'Demorados',
        'resueltos' => 'Resueltos',
        'no_procede' => 'No proceden',
        'todos' => 'Todos',
    ];

    public function index(Request $request): View|Response
    {
        $negocio = $this->negocio($request);
        $this->verModulo($request);

        $vista = array_key_exists((string) $request->query('vista'), self::VISTAS) ? $request->query('vista') : 'abiertos';
        $buscar = trim((string) $request->query('buscar', ''));
        $base = fn () => $negocio->reclamosGarantia();

        $query = $base()->with(['trabajo:id,numero,titulo,cliente_nombre,cliente_telefono,garantia_hasta,entregado_at', 'atiende:id,name,apellidos']);
        match ($vista) {
            'demorados' => $query->demorados()->orderBy('reportado_el'),
            'resueltos' => $query->where('estado', 'resuelto')->latest('cerrado_at'),
            'no_procede' => $query->where('estado', 'no_procede')->latest('cerrado_at'),
            'todos' => $query->latest('reportado_el'),
            // Primero lo que espera revisión, y lo más viejo antes.
            default => $query->abiertos()->orderByRaw("CASE estado WHEN 'recibido' THEN 0 ELSE 1 END")->orderBy('reportado_el'),
        };
        if ($buscar !== '') {
            $numero = (int) preg_replace('/\D/', '', $buscar);
            $query->where(fn ($q) => $q->where('problema', 'like', '%'.$buscar.'%')
                ->orWhereHas('trabajo', fn ($t) => $t->where('cliente_nombre', 'like', '%'.$buscar.'%')->orWhere('titulo', 'like', '%'.$buscar.'%')
                    ->when($numero > 0, fn ($t) => $t->orWhere('numero', $numero)))
                ->when($numero > 0, fn ($q) => $q->orWhere('numero', $numero)));
        }
        $reclamos = $query->orderBy('id')->paginate(20)->withQueryString();
        $n = $reclamos->total();
        $puedeAtender = $this->puedeAtender($request);
        $entregados = $negocio->cotizaciones()->where('trabajo_estado', 'entregado');

        return Parcial::o($request, 'negocio.garantias', [
            'reclamos' => $reclamos,
            'vista' => $vista,
            'buscar' => $buscar,
            'filtrado' => $vista !== 'abiertos' || $buscar !== '',
            'cuentaTexto' => $n.' '.($n === 1 ? 'reclamo' : 'reclamos'),
            'cuentas' => [
                'abiertos' => $base()->abiertos()->count(),
                'demorados' => $base()->demorados()->count(),
                'resueltos' => $base()->where('estado', 'resuelto')->count(),
                'no_procede' => $base()->where('estado', 'no_procede')->count(),
                'todos' => $base()->count(),
            ],
            'pestanas' => CotizacionesController::pestanas($negocio),
            'resumen' => [
                'abiertos' => $base()->abiertos()->count(),
                'recibidos' => $base()->where('estado', 'recibido')->count(),
                'demorados' => $base()->demorados()->count(),
                'resueltosMes' => $base()->where('estado', 'resuelto')->where('cerrado_at', '>=', now()->startOfMonth())->count(),
                'enGarantia' => (clone $entregados)->whereDate('garantia_hasta', '>=', today()->toDateString())->count(),
                'vencenPronto' => (clone $entregados)->whereDate('garantia_hasta', '>=', today()->toDateString())->whereDate('garantia_hasta', '<=', today()->addDays(30)->toDateString())->count(),
            ],
            'puedeAtender' => $puedeAtender,
            'equipo' => $puedeAtender ? Visitas::equipo($negocio) : collect(),
            'trabajosEntregados' => $puedeAtender ? (clone $entregados)->latest('entregado_at')->get(['id', 'numero', 'titulo', 'cliente_nombre', 'entregado_at', 'garantia_hasta']) : collect(),
            'reclamar' => $request->integer('reclamar') ?: null,
        ], ['resultados' => 'negocio._garantias_resultados']);
    }

    /** Registrar un reclamo de un trabajo entregado. */
    public function registrar(Request $request): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $this->autorizar($request);
        $datos = Garantias::validar($request, $negocio, nuevo: true);
        $trabajo = $negocio->cotizaciones()->findOrFail($datos['cotizacion_id']);
        $reclamo = Garantias::registrar($negocio, $request->user(), $trabajo, $datos, $request->file('fotos', []));

        return redirect()->route('negocio.medida.garantias')->with('ok', 'Se registró el reclamo '.$reclamo->codigo().' de '.$trabajo->cliente_nombre
            .($reclamo->en_garantia ? ' (en garantía).' : '. Ojo: el trabajo ya no estaba en garantía; si se atiende, se cobra.'));
    }

    /** Cambiar lo que falla, la revisión, quién lo atiende o las fotos. */
    public function guardar(Request $request, int $reclamo): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $modelo = $this->reclamo($request, $reclamo);
        $this->autorizar($request);
        $datos = Garantias::validar($request, $negocio, nuevo: false);
        Garantias::cambiar($modelo, $datos, $request->file('fotos', []), (array) ($datos['conservar_fotos'] ?? []));

        return back()->with('ok', 'Se guardó el reclamo '.$modelo->codigo().'.');
    }

    /** Empezar la revisión, resolver, no procede o reabrir. */
    public function estado(Request $request, int $reclamo): RedirectResponse
    {
        $modelo = $this->reclamo($request, $reclamo);
        $this->autorizar($request);
        $datos = $request->validate([
            'accion' => ['required', Rule::in(['revisar', 'resolver', 'no_procede', 'reabrir'])],
            'respuesta' => ['nullable', 'string', 'max:2000'],
        ]);
        Garantias::mover($modelo, $datos['accion'], $datos['respuesta'] ?? null);

        return back()->with('ok', $modelo->codigo().match ($datos['accion']) {
            'revisar' => ' quedó en revisión.',
            'resolver' => ' quedó resuelto.',
            'no_procede' => ' quedó como «no procede».',
            default => ' se reabrió.',
        });
    }

    private function reclamo(Request $request, int $id): ReclamoGarantia
    {
        $this->verModulo($request);

        return $this->negocio($request)->reclamosGarantia()->findOrFail($id);
    }

    private function verModulo(Request $request): void
    {
        abort_unless(Gestion::puedeVerModulo($request->user(), $this->negocio($request), 'medida'), 403, 'Pedidos a la medida no está activo para este negocio o no tienes permiso.');
    }

    private function autorizar(Request $request): void
    {
        $this->verModulo($request);
        abort_unless($this->puedeAtender($request), 403, 'No tienes permiso para atender garantías.');
    }

    private function puedeAtender(Request $request): bool
    {
        return Gestion::puede($request->user(), $this->negocio($request), Garantias::PERMISO);
    }

    private function negocio(Request $request): Negocio
    {
        return $request->attributes->get('negocio_web');
    }
}
