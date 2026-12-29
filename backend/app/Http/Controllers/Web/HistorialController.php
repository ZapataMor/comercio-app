<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Historial;
use App\Support\Parcial;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

/** Historial del panel del administrador: inicios de sesión y acciones de los usuarios. */
class HistorialController extends Controller
{
    public function __invoke(Request $request): View|Response
    {
        $filtros = array_filter($request->validate([
            'buscar' => ['nullable', 'string', 'max:100'],
            'grupo' => ['nullable', Rule::in(array_keys(Historial::GRUPOS))],
            'origen' => ['nullable', Rule::in(array_keys(Historial::ORIGENES))],
            'desde' => ['nullable', 'date_format:Y-m-d'],
            'hasta' => ['nullable', 'date_format:Y-m-d'],
            // Desde la ficha de una persona.
            'usuario' => ['nullable', 'integer'],
        ]), 'filled');

        $consulta = DB::table('historial as h')
            ->leftJoin('users as u', 'u.id', '=', 'h.user_id')
            ->leftJoin('negocios as n', 'n.id', '=', 'h.negocio_id')
            ->select('h.*', 'u.id as usuario_id', 'u.name', 'u.apellidos', 'n.nombre as negocio')
            ->when($filtros['grupo'] ?? null, fn ($q, $v) => $q->where('h.grupo', $v))
            ->when($filtros['origen'] ?? null, fn ($q, $v) => $q->where('h.origen', $v))
            ->when($filtros['usuario'] ?? null, fn ($q, $v) => $q->where('h.user_id', $v))
            ->when($filtros['desde'] ?? null, fn ($q, $v) => $q->where('h.created_at', '>=', $v.' 00:00:00'))
            ->when($filtros['hasta'] ?? null, fn ($q, $v) => $q->where('h.created_at', '<=', $v.' 23:59:59'));

        // Cada palabra puede estar en un lado distinto: «Ana pedido», «Ana Pérez».
        foreach (preg_split('/\s+/', trim($filtros['buscar'] ?? ''), -1, PREG_SPLIT_NO_EMPTY) as $palabra) {
            $consulta->where(function ($q) use ($palabra) {
                foreach (['h.texto', 'u.name', 'u.apellidos', 'u.username', 'u.telefono', 'n.nombre'] as $columna) {
                    $q->orWhere($columna, 'like', '%'.$palabra.'%');
                }
            });
        }

        $filas = $consulta->orderByDesc('h.id')->paginate(30)->withQueryString();
        $n = $filas->total();
        $cuentaTexto = number_format($n, 0, ',', '.').' '.($n === 1 ? 'registro' : 'registros');
        $persona = isset($filtros['usuario']) ? User::find($filtros['usuario']) : null;

        return Parcial::o($request, 'admin.historial', compact('filas', 'filtros', 'cuentaTexto', 'persona'), ['resultados' => 'admin._historial-lista']);
    }
}
