<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\LugarReferencia;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

/**
 * Panel del administrador → «Lugares cercanos»: supermercados (D1, ARA,
 * Olímpica), restaurantes, bancos… que no tienen cuenta en Vitrina. Salen en el
 * buscador de los mapas de la app y alrededor de la casa que se está mirando.
 */
class LugaresController extends Controller
{
    /** ?editar={id}: el formulario de arriba se llena con ese lugar. */
    public function index(Request $request): View
    {
        return view('admin.lugares', [
            'lugares' => LugarReferencia::query()->orderBy('categoria')->orderBy('nombre')->get(),
            'categorias' => LugarReferencia::CATEGORIAS,
            'editando' => $request->filled('editar') ? LugarReferencia::find((int) $request->query('editar')) : null,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $lugar = LugarReferencia::create($this->validar($request));
        $request->attributes->set('admin_detalle', $this->detalle($lugar));

        return redirect()->route('admin.lugares')->with('ok', "«{$lugar->nombre}» ya se encuentra en los mapas de la app.");
    }

    public function update(Request $request, LugarReferencia $lugar): RedirectResponse
    {
        $lugar->update($this->validar($request));
        $request->attributes->set('admin_detalle', $this->detalle($lugar));

        return redirect()->route('admin.lugares')->with('ok', "Guardaste «{$lugar->nombre}».");
    }

    public function destroy(Request $request, LugarReferencia $lugar): RedirectResponse
    {
        $request->attributes->set('admin_detalle', $this->detalle($lugar));
        $lugar->delete();

        return redirect()->route('admin.lugares')->with('ok', "Quitaste «{$lugar->nombre}».");
    }

    private function validar(Request $request): array
    {
        $datos = $request->validate([
            'nombre' => ['required', 'string', 'max:60'],
            'categoria' => ['required', Rule::in(array_keys(LugarReferencia::CATEGORIAS))],
            'direccion' => ['nullable', 'string', 'max:120'],
            // La Guajira: un punto fuera es un error al marcarlo.
            'lat' => ['required', 'numeric', 'between:10.3,12.6'],
            'lng' => ['required', 'numeric', 'between:-73.8,-71'],
            'activo' => ['sometimes', 'boolean'],
        ], [
            'lat.required' => 'Marca el lugar en el mapa.',
            'lng.required' => 'Marca el lugar en el mapa.',
            'lat.between' => 'El lugar quedó fuera de La Guajira: revisa su punto en el mapa.',
            'lng.between' => 'El lugar quedó fuera de La Guajira: revisa su punto en el mapa.',
        ], ['nombre' => 'nombre', 'categoria' => 'categoría', 'direccion' => 'dirección']);

        return [
            'nombre' => trim($datos['nombre']),
            'categoria' => $datos['categoria'],
            'direccion' => trim((string) ($datos['direccion'] ?? '')) ?: null,
            'lat' => round((float) $datos['lat'], 7),
            'lng' => round((float) $datos['lng'], 7),
            'activo' => (bool) ($datos['activo'] ?? true),
        ];
    }

    /** Para el registro de acciones. */
    private function detalle(LugarReferencia $l): array
    {
        return [
            'Lugar' => $l->nombre,
            'Categoría' => LugarReferencia::CATEGORIAS[$l->categoria] ?? $l->categoria,
            'Punto' => $l->lat.', '.$l->lng,
            'Visible' => $l->activo ? 'sí' : 'no',
        ];
    }
}
