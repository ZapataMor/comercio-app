<?php

namespace App\Http\Controllers\Web;

use App\Gestion\ClientesPreferenciales;
use App\Gestion\Gestion;
use App\Http\Controllers\Controller;
use App\Models\Negocio;
use App\Support\Parcial;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\View\View;

/**
 * «Clientes preferenciales»: los niveles del negocio (nombre y porcentaje) y
 * el nivel de cada cliente. Reglas en App\Gestion\ClientesPreferenciales.
 *
 * Ver: quien pueda abrir el módulo. Cambiar niveles y clientes: «clientes.gestionar».
 */
class ClientesController extends Controller
{
    public const PERMISO = 'clientes.gestionar';

    public function index(Request $request): View|Response
    {
        $negocio = $this->negocio($request);
        abort_unless(Gestion::puedeVerModulo($request->user(), $negocio, ClientesPreferenciales::MODULO), 403, 'Clientes preferenciales no está activo para este negocio o no tienes permiso.');

        $buscar = trim((string) $request->query('buscar', ''));
        $todos = ClientesPreferenciales::clientes($negocio, null, PHP_INT_MAX);
        $clientes = $buscar === '' ? $todos->take(60)->values() : ClientesPreferenciales::clientes($negocio, $buscar);
        $niveles = $negocio->nivelesCliente()->withCount('clientes')->get();
        $conNivel = $todos->filter(fn ($c) => $c['nivel']);
        $n = $clientes->count();

        return Parcial::o($request, 'negocio.clientes', [
            'niveles' => $niveles,
            'clientes' => $clientes,
            'buscar' => $buscar,
            'filtrado' => $buscar !== '',
            'cuentaTexto' => $n.' '.($n === 1 ? 'cliente' : 'clientes').($buscar === '' && $todos->count() > $n ? ' de '.$todos->count() : ''),
            'resumen' => [
                'clientes' => $todos->count(),
                'vigentes' => $conNivel->where('vencido', false)->count(),
                'vencidos' => $conNivel->where('vencido', true)->count(),
                'niveles' => $niveles->count(),
            ],
            'puedeGestionar' => $this->puedeGestionar($request),
        ], ['resultados' => 'negocio._clientes_resultados']);
    }

    public function guardarNivel(Request $request, ?int $nivel = null): RedirectResponse
    {
        $negocio = $this->autorizar($request);
        $existente = $nivel ? $negocio->nivelesCliente()->findOrFail($nivel) : null;
        $datos = $request->validate([
            'nombre' => ['required', 'string', 'max:30'],
            'descuento' => ['required', 'integer', 'min:1', 'max:'.ClientesPreferenciales::MAXIMO_DESCUENTO],
        ], [
            'descuento.max' => 'El descuento puede ser hasta del '.ClientesPreferenciales::MAXIMO_DESCUENTO.' %.',
            'descuento.min' => 'El descuento tiene que ser de al menos 1 %.',
        ], ['nombre' => 'nombre del nivel', 'descuento' => 'descuento']);
        $guardado = ClientesPreferenciales::guardarNivel($negocio, $datos, $existente);

        return back()->with('ok', $existente
            ? 'Listo: el nivel «'.$guardado->nombre.'» quedó con '.$guardado->descuento.' % de descuento. Cuenta para los pedidos nuevos.'
            : 'Listo: creaste el nivel «'.$guardado->nombre.'» con '.$guardado->descuento.' % de descuento. Ahora pónselo a tus clientes.');
    }

    public function borrarNivel(Request $request, int $nivel): RedirectResponse
    {
        $negocio = $this->autorizar($request);
        $n = $negocio->nivelesCliente()->withCount('clientes')->findOrFail($nivel);
        $cuantos = $n->clientes_count;
        $n->clientes()->delete();
        $n->delete();

        return back()->with('ok', 'Borraste el nivel «'.$n->nombre.'».'
            .($cuantos ? ' '.($cuantos === 1 ? 'El cliente que lo tenía quedó' : 'Los '.$cuantos.' clientes que lo tenían quedaron').' sin descuento.' : ''));
    }

    public function asignar(Request $request, int $cliente): RedirectResponse
    {
        $negocio = $this->autorizar($request);
        $datos = $request->validate(['nivel_id' => ['nullable', 'integer']]);
        $usuario = ClientesPreferenciales::clienteParaNivel($negocio, $cliente);
        abort_unless($usuario, 404);
        $nivel = ! empty($datos['nivel_id']) ? $negocio->nivelesCliente()->findOrFail($datos['nivel_id']) : null;
        ClientesPreferenciales::asignar($negocio, $usuario, $nivel, $request->user());

        return back()->with('ok', $nivel
            ? 'Listo: '.$usuario->name.' ahora es cliente '.$nivel->nombre.' y tiene '.$nivel->descuento.' % menos en todo lo que pida en la app.'
            : $usuario->name.' ya no tiene nivel: paga el precio normal.');
    }

    private function autorizar(Request $request): Negocio
    {
        abort_unless($this->puedeGestionar($request), 403, 'No tienes permiso para cambiar los niveles de los clientes.');

        return $this->negocio($request);
    }

    private function puedeGestionar(Request $request): bool
    {
        $negocio = $this->negocio($request);

        return Gestion::tieneModulo($negocio, ClientesPreferenciales::MODULO)
            && Gestion::puede($request->user(), $negocio, self::PERMISO);
    }

    private function negocio(Request $request): Negocio
    {
        return $request->attributes->get('negocio_web');
    }
}
