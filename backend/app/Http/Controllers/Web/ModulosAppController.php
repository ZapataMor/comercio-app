<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Support\ModulosApp;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

/**
 * Panel del administrador → «Módulos de la app»: qué catálogos ven las
 * personas en la app (Productos, Servicios, Transporte…). La app lo lee de
 * /api/ajustes al abrir Explorar y «Mi espacio».
 */
class ModulosAppController extends Controller
{
    public function index(): View
    {
        return view('admin.modulos', ['modulos' => ModulosApp::MODULOS, 'estado' => ModulosApp::estado()]);
    }

    public function update(Request $request): RedirectResponse
    {
        $datos = $request->validate([
            'activos' => ['required', 'array', 'min:1'],
            'activos.*' => ['string', Rule::in(array_keys(ModulosApp::MODULOS))],
        ], [
            'activos.required' => 'Deja al menos un módulo encendido: sin ninguno la app quedaría vacía.',
            'activos.min' => 'Deja al menos un módulo encendido: sin ninguno la app quedaría vacía.',
        ]);

        ModulosApp::guardar(array_values(array_unique($datos['activos'])));

        // Para el registro de acciones: cómo quedó cada módulo.
        $request->attributes->set('admin_detalle', collect(ModulosApp::estado())
            ->mapWithKeys(fn (bool $activo, string $m) => [ModulosApp::MODULOS[$m]['nombre'] => $activo ? 'encendido' : 'apagado'])->all());

        return redirect()->route('admin.modulos')->with('ok', 'Módulos guardados. La app los muestra así al volver a abrir Explorar.');
    }
}
