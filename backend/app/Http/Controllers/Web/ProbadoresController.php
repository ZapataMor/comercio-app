<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Probadores;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

/** Panel del administrador → «Probadores» (temporal): qué días entró cada uno a la app. */
class ProbadoresController extends Controller
{
    public function index(Request $request): View
    {
        $request->validate([
            'desde' => ['nullable', 'date_format:Y-m-d'],
            'hasta' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:today'],
        ], ['hasta.before_or_equal' => 'La tabla llega hasta hoy.']);
        Probadores::anotarAperturas();

        [$desde, $hasta] = $this->rango($request);

        return view('admin.probadores', Probadores::tabla($desde, $hasta) + [
            'desde' => $desde, 'hasta' => $hasta, 'excluidos' => Probadores::excluidos(),
        ]);
    }

    /** Un clic en un día. Devuelve lo que cambia en la tabla: la celda y los dos totales. */
    public function marcar(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'usuario' => ['required', 'integer'],
            'fecha' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'marca' => ['required', Rule::in(['si', 'no', 'auto'])],
            'desde' => ['nullable', 'date_format:Y-m-d'],
            'hasta' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:today'],
        ]);
        $persona = Probadores::enTabla()->findOrFail($datos['usuario']);
        $dia = CarbonImmutable::parse($datos['fecha']);
        Probadores::marcar($persona, $dia, $datos['marca']);
        $request->attributes->set('admin_detalle', ['persona' => $persona->nombre_completo, 'dia' => $datos['fecha'], 'marca' => $datos['marca']]);

        [$desde, $hasta] = $this->rango($request);
        $tabla = Probadores::tabla($desde->min($dia), $hasta->max($dia));
        $fila = $tabla['filas']->first(fn ($f) => $f['persona']->is($persona));

        return response()->json([
            'celda' => view('admin._probadores-celda', ['persona' => $persona, 'dia' => $dia, 'celda' => $fila['celdas'][$datos['fecha']]])->render(),
            'total' => $fila['total'],
            'delDia' => $tabla['porDia'][$datos['fecha']],
        ]);
    }

    public function quitar(User $usuario): RedirectResponse
    {
        DB::table('probador_excluidos')->insertOrIgnore(['user_id' => $usuario->id, 'created_at' => now()]);

        return back()->with('ok', $usuario->nombre_completo.' ya no sale en la tabla. Su cuenta sigue igual.');
    }

    public function volver(User $usuario): RedirectResponse
    {
        DB::table('probador_excluidos')->where('user_id', $usuario->id)->delete();

        return back()->with('ok', $usuario->nombre_completo.' volvió a la tabla.');
    }

    /** @return array{0: CarbonImmutable, 1: CarbonImmutable} */
    private function rango(Request $request): array
    {
        $hasta = $request->filled('hasta') ? CarbonImmutable::parse($request->input('hasta')) : CarbonImmutable::today();
        $desde = CarbonImmutable::parse($request->input('desde') ?: Probadores::INICIO)->min($hasta);

        return [$desde->max($hasta->subDays(Probadores::MAX_DIAS - 1)), $hasta];
    }
}
