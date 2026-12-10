<?php

namespace App\Http\Controllers\Web;

use App\Gestion\Cotizaciones;
use App\Gestion\Gestion;
use App\Gestion\Visitas;
use App\Http\Controllers\Controller;
use App\Models\Negocio;
use App\Models\VisitaMedida;
use App\Support\Parcial;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

/**
 * «Pedidos a la medida» → Visitas para medir: agendar la visita, anotar lo
 * medido con fotos y, con eso, hacer la cotización. Reglas en App\Gestion\Visitas.
 *
 * Ver: quien pueda abrir el módulo. Agendar, anotar y cancelar: «medida.visitas».
 * Hacer la cotización, además: «medida.cotizar».
 */
class VisitasController extends Controller
{
    public const VISTAS = [
        'proximas' => 'Próximas',
        'sin_marcar' => 'Sin marcar',
        'por_cotizar' => 'Por cotizar',
        'hechas' => 'Hechas',
        'canceladas' => 'Canceladas',
        'todas' => 'Todas',
    ];

    public function index(Request $request): View|Response
    {
        $negocio = $this->negocio($request);
        $this->verModulo($request);

        $vista = array_key_exists((string) $request->query('vista'), self::VISTAS) ? $request->query('vista') : 'proximas';
        $buscar = trim((string) $request->query('buscar', ''));
        $base = fn () => $negocio->visitasMedida();

        $query = $base()->with(['trabajador:id,name,apellidos', 'cotizacion:id,numero,estado']);
        match ($vista) {
            'sin_marcar' => $query->sinMarcar()->orderBy('inicio'),
            'por_cotizar' => $query->porCotizar()->latest('hecha_at'),
            'hechas' => $query->where('estado', 'hecha')->latest('hecha_at'),
            'canceladas' => $query->where('estado', 'cancelada')->latest('cancelada_at'),
            'todas' => $query->latest('inicio'),
            // Las sin marcar primero (hay que ponerse al día), luego la más cercana.
            default => $query->pendientes()->orderBy('inicio'),
        };
        if ($buscar !== '') {
            $numero = (int) preg_replace('/\D/', '', $buscar);
            $query->where(fn ($q) => $q->where('cliente_nombre', 'like', '%'.$buscar.'%')
                ->orWhere('titulo', 'like', '%'.$buscar.'%')
                ->orWhere('direccion', 'like', '%'.$buscar.'%')
                ->when($numero > 0, fn ($q) => $q->orWhere('numero', $numero)));
        }
        $visitas = $query->orderBy('id')->paginate(20)->withQueryString();
        $n = $visitas->total();
        $puedeVisitar = $this->puedeVisitar($request);

        return Parcial::o($request, 'negocio.visitas', [
            'visitas' => $visitas,
            'vista' => $vista,
            'buscar' => $buscar,
            'filtrado' => $vista !== 'proximas' || $buscar !== '',
            'cuentaTexto' => $n.' '.($n === 1 ? 'visita' : 'visitas'),
            'cuentas' => [
                'proximas' => $base()->pendientes()->count(),
                'sin_marcar' => $base()->sinMarcar()->count(),
                'por_cotizar' => $base()->porCotizar()->count(),
                'hechas' => $base()->where('estado', 'hecha')->count(),
                'canceladas' => $base()->where('estado', 'cancelada')->count(),
                'todas' => $base()->count(),
            ],
            'pestanas' => CotizacionesController::pestanas($negocio),
            'resumen' => [
                'hoy' => $base()->pendientes()->whereDate('inicio', today())->count(),
                // La que sigue (o la que está en curso): todavía no termina.
                'proxima' => $base()->pendientes()->where('fin', '>=', now())->orderBy('inicio')->first(['inicio']),
                'semana' => $base()->pendientes()->where('inicio', '>=', today())->where('inicio', '<', today()->addDays(7))->count(),
                'sinMarcar' => $base()->sinMarcar()->count(),
                'porCotizar' => $base()->porCotizar()->count(),
            ],
            'puedeVisitar' => $puedeVisitar,
            'puedeCotizar' => Gestion::puede($request->user(), $negocio, Cotizaciones::PERMISO),
            'equipo' => $puedeVisitar ? Visitas::equipo($negocio) : collect(),
            'abrir' => $request->integer('abrir') ?: null,
        ], ['resultados' => 'negocio._visitas_resultados']);
    }

    /** Agendar (sin visita) o cambiar una visita. */
    public function guardar(Request $request, ?int $visita = null): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $existente = $visita ? $this->visita($request, $visita) : null;
        $this->autorizar($request);

        $guardada = Visitas::agendar($negocio, $request->user(), Visitas::validar($request, $negocio, $existente), $existente);

        return redirect()->route('negocio.medida.visitas')->with('ok', ($existente ? 'Se guardó la visita ' : 'Se agendó la visita ').$guardada->codigo().' de '.$guardada->cliente_nombre
            .' para el '.$guardada->inicio->locale('es')->translatedFormat('l j \d\e F \a \l\a\s g:i a').'.');
    }

    /** Anotar lo medido (medidas, notas y fotos): la visita queda hecha. */
    public function anotar(Request $request, int $visita): RedirectResponse
    {
        $modelo = $this->visita($request, $visita);
        $this->autorizar($request);
        $datos = $request->validate([
            'medidas' => ['nullable', 'string', 'max:500'],
            'notas' => ['nullable', 'string', 'max:2000'],
            'fotos' => ['sometimes', 'array', 'max:'.Visitas::MAX_FOTOS],
            'fotos.*' => ['image', 'max:8192'],
            'conservar_fotos' => ['sometimes', 'array'],
            'conservar_fotos.*' => ['string'],
        ], [], ['medidas' => 'medidas', 'notas' => 'notas', 'fotos' => 'fotos', 'fotos.*' => 'foto']);
        $yaHecha = $modelo->estado === 'hecha';
        Visitas::anotar($modelo, $datos, $request->file('fotos', []), (array) ($datos['conservar_fotos'] ?? []));

        return back()->with('ok', $yaHecha ? 'Se guardó lo medido en '.$modelo->codigo().'.' : $modelo->codigo().' quedó hecha. Ya puedes hacer la cotización con lo medido.');
    }

    /** Cancelar o volver a pendiente. */
    public function estado(Request $request, int $visita): RedirectResponse
    {
        $modelo = $this->visita($request, $visita);
        $this->autorizar($request);
        $datos = $request->validate([
            'accion' => ['required', Rule::in(['cancelar', 'reabrir'])],
            'motivo' => ['nullable', 'string', 'max:500'],
        ]);
        $datos['accion'] === 'cancelar' ? Visitas::cancelar($modelo, $datos['motivo'] ?? null) : Visitas::reabrir($modelo);

        return back()->with('ok', $modelo->codigo().($datos['accion'] === 'cancelar' ? ' quedó cancelada.' : ' volvió a pendiente.'));
    }

    /** Hace la cotización con lo medido y la abre para ponerle precios. */
    public function cotizar(Request $request, int $visita): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $modelo = $this->visita($request, $visita);
        abort_unless(Gestion::puede($request->user(), $negocio, Cotizaciones::PERMISO), 403, 'No tienes permiso para hacer cotizaciones.');
        $cotizacion = Visitas::aCotizacion($negocio, $request->user(), $modelo);
        $request->attributes->set('cotizacion_id', $cotizacion->id);

        return redirect()->route('negocio.medida', ['abrir' => $cotizacion->id])
            ->with('ok', 'Se hizo la cotización '.$cotizacion->codigo().' con lo medido en '.$modelo->codigo().'. Agrega lo que se cobra y guárdala.');
    }

    private function visita(Request $request, int $id): VisitaMedida
    {
        $this->verModulo($request);

        return $this->negocio($request)->visitasMedida()->findOrFail($id);
    }

    private function verModulo(Request $request): void
    {
        abort_unless(Gestion::puedeVerModulo($request->user(), $this->negocio($request), 'medida'), 403, 'Pedidos a la medida no está activo para este negocio o no tienes permiso.');
    }

    private function autorizar(Request $request): void
    {
        $this->verModulo($request);
        abort_unless($this->puedeVisitar($request), 403, 'No tienes permiso para agendar visitas para medir.');
    }

    private function puedeVisitar(Request $request): bool
    {
        return Gestion::puede($request->user(), $this->negocio($request), Visitas::PERMISO);
    }

    private function negocio(Request $request): Negocio
    {
        return $request->attributes->get('negocio_web');
    }
}
