<?php

namespace App\Http\Controllers\Web;

use App\Gestion\Cotizaciones;
use App\Gestion\Gestion;
use App\Http\Controllers\Controller;
use App\Models\Cotizacion;
use App\Models\Negocio;
use App\Models\User;
use App\Notifications\CotizacionRecibida;
use App\Support\Parcial;
use App\Support\Push;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

/**
 * «Pedidos a la medida» en el panel web: las cotizaciones. Reglas en
 * App\Gestion\Cotizaciones.
 *
 * Ver: quien pueda abrir el módulo. Crear, cambiar y marcar la respuesta del
 * cliente: el permiso «medida.cotizar» (el dueño y el administrador lo tienen).
 */
class CotizacionesController extends Controller
{
    public function index(Request $request): View|Response
    {
        $negocio = $this->negocio($request);
        $this->verModulo($request);

        $estado = array_key_exists((string) $request->query('estado'), Cotizacion::ESTADOS) ? $request->query('estado') : null;
        $buscar = trim((string) $request->query('buscar', ''));
        $query = $negocio->cotizaciones()->with('autor:id,name')->latest()->latest('id');
        if ($estado) {
            $query->enEstado($estado);
        }
        if ($buscar !== '') {
            $numero = (int) preg_replace('/\D/', '', $buscar);
            $query->where(fn ($q) => $q->where('cliente_nombre', 'like', '%'.$buscar.'%')
                ->orWhere('titulo', 'like', '%'.$buscar.'%')
                ->when(strlen(preg_replace('/\D/', '', $buscar)) >= 4, fn ($q) => $q->orWhere('cliente_telefono', 'like', '%'.preg_replace('/\D/', '', $buscar).'%'))
                ->when($numero > 0, fn ($q) => $q->orWhere('numero', $numero)));
        }

        $cotizaciones = $query->paginate(20)->withQueryString();
        $total = $negocio->cotizaciones()->count();
        // Celulares de esta página que son de una cuenta de Vitrina: a esos clientes les llega a la app.
        $celulares = $cotizaciones->getCollection()->pluck('cliente_telefono')->filter()->unique()->values();
        $enApp = $celulares->isEmpty() ? [] : User::whereIn('telefono', $celulares)->whereNotNull('telefono_verificado_at')
            ->whereNull('eliminado_at')->pluck('telefono')->flip()->all();
        $filtrado = $estado || $buscar !== '';
        $de = fn (int $n) => $n.' '.($n === 1 ? 'cotización' : 'cotizaciones');

        // Filtros, páginas y cambios en vivo sin recargar (panel-parcial.js).
        return Parcial::o($request, 'negocio.cotizaciones', [
            'cotizaciones' => $cotizaciones,
            'enApp' => $enApp,
            'estado' => $estado,
            'buscar' => $buscar,
            'filtrado' => $filtrado,
            'cuentaTexto' => $filtrado ? $cotizaciones->total().' de '.$de($total) : $de($total),
            // Cuántas hay en cada estado, para las pestañas de filtro.
            'cuentas' => collect(array_keys(Cotizacion::ESTADOS))->mapWithKeys(fn ($e) => [$e => $negocio->cotizaciones()->enEstado($e)->count()]),
            'pestanas' => self::pestanas($negocio),
            'resumen' => self::resumen($negocio),
            'puedeCotizar' => $this->puedeCotizar($request),
            'abrir' => $request->integer('abrir') ?: null,
        ], ['resultados' => 'negocio._cotizaciones_resultados']);
    }

    /** Crear (sin cotización) o cambiar una cotización. */
    public function guardar(Request $request, ?int $cotizacion = null): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $this->autorizarCotizar($request);
        $existente = $cotizacion ? $negocio->cotizaciones()->findOrFail($cotizacion) : null;

        $datos = Cotizaciones::validar($request, $existente);
        $guardada = Cotizaciones::guardar($negocio, $request->user(), $datos, $request->file('fotos', []), $existente);
        $request->attributes->set('cotizacion_id', $guardada->id);

        return redirect()->route('negocio.medida')
            ->with('ok', ($existente ? 'Se guardó ' : 'Se creó ').'la cotización '.$guardada->codigo().' para '.$guardada->cliente_nombre.'.');
    }

    /** Enviada, aprobada, rechazada (con motivo) o de vuelta a borrador. */
    public function estado(Request $request, int $cotizacion): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $this->autorizarCotizar($request);
        $modelo = $negocio->cotizaciones()->findOrFail($cotizacion);
        $datos = $request->validate([
            'accion' => ['required', Rule::in(['enviar', 'aprobar', 'rechazar', 'borrador'])],
            'motivo_rechazo' => ['nullable', 'string', 'max:500'],
        ]);

        Cotizaciones::cambiarEstado($modelo, $datos['accion'], $datos['motivo_rechazo'] ?? null);
        // Si el celular es de una cuenta de Vitrina, la cotización le llega a la app para aprobarla.
        $cliente = $datos['accion'] === 'enviar' ? $modelo->clienteEnApp() : null;
        if ($cliente) {
            Push::enviar($cliente, new CotizacionRecibida($modelo));
        }

        return back()->with('ok', match ($datos['accion']) {
            'enviar' => $cliente
                ? $modelo->codigo().' quedó enviada y le llegó a la app de '.$modelo->cliente_nombre.': la puede aprobar desde allá y aquí verás su respuesta.'
                : $modelo->codigo().' quedó enviada. Imprímela o guárdala en PDF para mandársela al cliente'.($modelo->cliente_telefono ? ' (ese celular no tiene cuenta en Vitrina).' : '.'),
            'aprobar' => '¡'.$modelo->codigo().' aprobada! El cliente aceptó el trabajo.',
            'rechazar' => $modelo->codigo().' quedó rechazada.',
            default => $modelo->codigo().' volvió a borrador para corregirla.',
        });
    }

    public function eliminar(Request $request, int $cotizacion): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $this->autorizarCotizar($request);
        $modelo = $negocio->cotizaciones()->findOrFail($cotizacion);
        Cotizaciones::eliminar($modelo);

        return redirect()->route('negocio.medida')->with('ok', 'Se borró el borrador '.$modelo->codigo().'.');
    }

    /** La cotización en una hoja para imprimir o guardar en PDF y mandarla al cliente. */
    public function imprimir(Request $request, int $cotizacion): View
    {
        $negocio = $this->negocio($request);
        $this->verModulo($request);

        return view('negocio.cotizacion_imprimir', [
            'c' => $negocio->cotizaciones()->findOrFail($cotizacion),
            'negocio' => $negocio,
        ]);
    }

    /**
     * Los números de arriba: cuánto espera respuesta del cliente, cuánto se
     * aprobó este mes y cuántas se vencieron sin respuesta.
     *
     * @return array<string, int>
     */
    private static function resumen(Negocio $negocio): array
    {
        $enviadas = $negocio->cotizaciones()->enEstado('enviada');
        $aprobadasMes = $negocio->cotizaciones()->where('estado', 'aprobada')->where('aprobada_at', '>=', now()->startOfMonth());

        return [
            'borradores' => $negocio->cotizaciones()->where('estado', 'borrador')->count(),
            'esperando' => (clone $enviadas)->count(),
            'esperandoValor' => (int) (clone $enviadas)->sum('total'),
            'aprobadasMes' => (clone $aprobadasMes)->count(),
            'aprobadoMesValor' => (int) (clone $aprobadasMes)->sum('total'),
            'vencidas' => $negocio->cotizaciones()->enEstado('vencida')->count(),
        ];
    }

    /**
     * Pestañas de Pedidos a la medida, en el orden del encargo: Visitas para
     * medir, Cotizaciones, Trabajos en curso y Garantías, con cuántas hay (y
     * resaltadas si hay visitas sin marcar, trabajos atrasados o reclamos demorados).
     *
     * @return array<string, array{texto: string, url: string, cuenta: int, aviso: bool}>
     */
    public static function pestanas(Negocio $negocio): array
    {
        return [
            'visitas' => ['texto' => 'Visitas', 'url' => route('negocio.medida.visitas'), 'cuenta' => $negocio->visitasMedida()->pendientes()->count(), 'aviso' => $negocio->visitasMedida()->sinMarcar()->exists()],
            'cotizaciones' => ['texto' => 'Cotizaciones', 'url' => route('negocio.medida'), 'cuenta' => $negocio->cotizaciones()->editables()->count(), 'aviso' => false],
            'trabajos' => ['texto' => 'Trabajos', 'url' => route('negocio.medida.trabajos'), 'cuenta' => $negocio->cotizaciones()->trabajosAbiertos()->count(), 'aviso' => $negocio->cotizaciones()->atrasados()->exists()],
            'garantias' => ['texto' => 'Garantías', 'url' => route('negocio.medida.garantias'), 'cuenta' => $negocio->reclamosGarantia()->abiertos()->count(), 'aviso' => $negocio->reclamosGarantia()->demorados()->exists()],
        ];
    }

    private function verModulo(Request $request): void
    {
        abort_unless(Gestion::puedeVerModulo($request->user(), $this->negocio($request), 'medida'), 403, 'Pedidos a la medida no está activo para este negocio o no tienes permiso.');
    }

    private function autorizarCotizar(Request $request): void
    {
        $this->verModulo($request);
        abort_unless($this->puedeCotizar($request), 403, 'No tienes permiso para hacer cotizaciones.');
    }

    private function puedeCotizar(Request $request): bool
    {
        return Gestion::puede($request->user(), $this->negocio($request), Cotizaciones::PERMISO);
    }

    private function negocio(Request $request): Negocio
    {
        return $request->attributes->get('negocio_web');
    }
}
