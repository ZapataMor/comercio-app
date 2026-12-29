<?php

namespace App\Http\Controllers;

use App\Models\ListaSabores;
use App\Models\Negocio;
use App\Support\EditorSabores;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Listas de sabores de UN negocio («Sabores de helado»). Las maneja quien
 * tiene el permiso de inventario, como el resto del catálogo.
 */
class ListaSaboresController extends Controller
{
    public function index(Request $request, Negocio $negocio): JsonResponse
    {
        $this->autorizar($request, $negocio);

        return response()->json([
            'listas' => $negocio->listasSabores()->withCount('productos')->orderBy('nombre')->get()
                ->map(fn (ListaSabores $l) => $this->datos($l)),
        ]);
    }

    public function store(Request $request, Negocio $negocio): JsonResponse
    {
        $this->autorizar($request, $negocio);
        $lista = EditorSabores::guardar($negocio, $request->validate(EditorSabores::reglas($negocio), EditorSabores::mensajes()));

        return response()->json(['lista' => $this->datos($lista)], 201);
    }

    public function update(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        $this->autorizar($request, $negocio);
        $lista = $negocio->listasSabores()->findOrFail($id);
        EditorSabores::guardar($negocio, $request->validate(EditorSabores::reglas($negocio, $lista), EditorSabores::mensajes()), $lista);

        return response()->json(['lista' => $this->datos($lista)]);
    }

    /** Un solo sabor: «se acabó» o «ya hay». */
    public function disponible(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        $this->autorizar($request, $negocio);
        $datos = $request->validate(['nombre' => ['required', 'string', 'max:60'], 'disponible' => ['required', 'boolean']]);
        // Con bloqueo: dos trabajadores marcando a la vez no se pisan.
        $lista = DB::transaction(fn () => EditorSabores::disponible(
            $negocio->listasSabores()->lockForUpdate()->findOrFail($id), $datos['nombre'], (bool) $datos['disponible'],
        ));

        return response()->json(['lista' => $this->datos($lista)]);
    }

    /** Los productos que la usaban siguen a la venta, ya sin elegir sabor. */
    public function destroy(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        $this->autorizar($request, $negocio);
        $negocio->listasSabores()->findOrFail($id)->delete();

        return response()->json(['message' => 'Lista eliminada.']);
    }

    private function autorizar(Request $request, Negocio $negocio): void
    {
        abort_unless($negocio->puede($request->user(), 'modificar_inventario'), 403, 'No tienes acceso a este negocio.');
    }

    /** @return array{id: int, nombre: string, sabores: array, productos: int} */
    private function datos(ListaSabores $lista): array
    {
        return [
            'id' => $lista->id,
            'nombre' => $lista->nombre,
            'sabores' => $lista->sabores,
            'productos' => (int) ($lista->productos_count ?? $lista->productos()->count()),
        ];
    }
}
