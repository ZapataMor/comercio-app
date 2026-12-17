<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\ServicioGeneral;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;

/**
 * Panel del administrador → «Servicios de la app»: los servicios generales
 * (plomería, latonería, aires…) que se ven en la sección Servicios de la app.
 * Los marcados como «más pedidos» salen en la cuadrícula de arriba (hasta
 * siete); todos salen en «Más servicios», por grupo.
 */
class ServiciosGeneralesController extends Controller
{
    /** ?editar={id}: el formulario de arriba se llena con ese servicio. */
    public function index(Request $request): View
    {
        $servicios = ServicioGeneral::query()->orderBy('orden')->orderBy('nombre')->get();

        return view('admin.servicios', [
            'destacados' => $servicios->where('destacado', true)->values(),
            'porGrupo' => $servicios->groupBy('grupo'),
            'grupos' => ServicioGeneral::GRUPOS,
            'iconos' => ServicioGeneral::ICONOS,
            'maximo' => ServicioGeneral::MAX_DESTACADOS,
            'editando' => $request->filled('editar') ? ServicioGeneral::find((int) $request->query('editar')) : null,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $servicio = ServicioGeneral::create($this->validar($request));
        $request->attributes->set('admin_detalle', $this->detalle($servicio));

        return redirect()->route('admin.servicios')->with('ok', "«{$servicio->nombre}» quedó en la app.");
    }

    public function update(Request $request, ServicioGeneral $servicio): RedirectResponse
    {
        $servicio->update($this->validar($request, $servicio));
        $request->attributes->set('admin_detalle', $this->detalle($servicio));

        return redirect()->route('admin.servicios')->with('ok', "Guardaste «{$servicio->nombre}».");
    }

    public function destroy(Request $request, ServicioGeneral $servicio): RedirectResponse
    {
        $request->attributes->set('admin_detalle', $this->detalle($servicio));
        $servicio->delete();

        return redirect()->route('admin.servicios')->with('ok', "Quitaste «{$servicio->nombre}» de la app.");
    }

    private function validar(Request $request, ?ServicioGeneral $actual = null): array
    {
        $datos = $request->validate([
            'nombre' => ['required', 'string', 'max:40'],
            'icono' => ['required', Rule::in(array_keys(ServicioGeneral::ICONOS))],
            'grupo' => ['required', Rule::in(array_keys(ServicioGeneral::GRUPOS))],
            'buscar' => ['nullable', 'string', 'max:60'],
            'destacado' => ['sometimes', 'boolean'],
            'orden' => ['nullable', 'integer', 'between:0,999'],
            'activo' => ['sometimes', 'boolean'],
        ], [], ['nombre' => 'nombre', 'icono' => 'ícono', 'grupo' => 'grupo', 'buscar' => 'palabra para buscar', 'orden' => 'orden']);

        $destacado = (bool) ($datos['destacado'] ?? false);
        $activo = (bool) ($datos['activo'] ?? true);

        // La cuadrícula tiene siete casillas: la octava es «Más servicios».
        if ($destacado && $activo) {
            $otros = ServicioGeneral::where('destacado', true)->where('activo', true)
                ->when($actual, fn ($q) => $q->whereKeyNot($actual->getKey()))->count();
            if ($otros >= ServicioGeneral::MAX_DESTACADOS) {
                throw ValidationException::withMessages(['destacado' => 'Ya hay '.ServicioGeneral::MAX_DESTACADOS
                    .' servicios en «Servicios más pedidos». Quita uno antes de poner otro.']);
            }
        }

        return [
            'nombre' => trim($datos['nombre']),
            'icono' => $datos['icono'],
            'grupo' => $datos['grupo'],
            'buscar' => trim((string) ($datos['buscar'] ?? '')) ?: null,
            'destacado' => $destacado,
            'orden' => (int) ($datos['orden'] ?? 0),
            'activo' => $activo,
        ];
    }

    /** Para el registro de acciones. */
    private function detalle(ServicioGeneral $s): array
    {
        return [
            'Servicio' => $s->nombre,
            'Grupo' => ServicioGeneral::GRUPOS[$s->grupo] ?? $s->grupo,
            'Más pedidos' => $s->destacado ? 'sí (puesto '.$s->orden.')' : 'no',
            'Visible' => $s->activo ? 'sí' : 'no',
        ];
    }
}
