<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ListaSabores;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Notifications\EstadoPedidoActualizado;
use App\Support\OpcionesPedido;
use App\Support\Personalizacion;
use App\Support\CantidadPedido;
use App\Support\ProductosParecidos;
use App\Support\Push;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PedidoIncidenciaController extends Controller
{
    /**
     * Productos del catálogo para ofrecer en lugar de los que faltan
     * (`?items[]=` ids de las líneas del pedido): los parecidos primero.
     */
    public function parecidos(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        abort_unless($negocio->puede($request->user(), 'gestionar_pedidos'), 403);
        $datos = $request->validate(['items' => ['nullable', 'array', 'max:99'], 'items.*' => ['integer']]);
        $pedido = $negocio->pedidos()->with('items')->findOrFail($id);
        $faltantes = $pedido->items->whereIn('id', $datos['items'] ?? []);

        return response()->json(['productos' => ProductosParecidos::para($negocio, $pedido, $faltantes)]);
    }

    /**
     * No hay un producto o ingrediente. Se dice cuáles líneas faltan (`items`)
     * y qué se ofrece en su lugar (`ofrecidos`), o se explica en `motivo`
     * (obligatorio si no se marcó ninguna línea).
     */
    public function faltante(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        abort_unless($negocio->puede($request->user(), 'gestionar_pedidos'), 403);
        $datos = $request->validate([
            'items' => ['nullable', 'array', 'max:99'], 'items.*' => ['integer'],
            'ofrecidos' => ['nullable', 'array', 'max:'.ProductosParecidos::MAX_OFRECIDOS], 'ofrecidos.*' => ['integer'],
            'motivo' => [empty($request->input('items')) ? 'required' : 'nullable', 'string', 'min:5', 'max:1000'],
        ]);
        $pedido = DB::transaction(function () use ($negocio, $id, $datos) {
            Negocio::whereKey($negocio->id)->lockForUpdate()->firstOrFail();
            $pedido = $negocio->pedidos()->lockForUpdate()->findOrFail($id);
            abort_unless(in_array($pedido->estado, ['pendiente', 'aceptado']), 409, 'Solo puedes informar faltantes antes de marcar listo el pedido.');
            // El total podría cambiar y ya no coincidiría con lo transferido.
            abort_if($pedido->metodo_pago === 'transferencia' && in_array($pedido->pago_estado, ['informado', 'confirmado'], true), 409,
                'El cliente ya pagó por transferencia: llámalo para acordar el cambio o cancela el pedido y devuélvele el dinero.');
            $faltan = $pedido->items()->whereIn('id', $datos['items'] ?? [])->get(['id', 'nombre']);
            abort_if(count($datos['items'] ?? []) !== $faltan->count(), 422, 'Uno de los productos marcados ya no está en el pedido. Actualiza el pedido.');
            $ofrecidos = collect($datos['ofrecidos'] ?? [])->unique()->values();
            $validos = $negocio->productos()->whereIn('id', $ofrecidos)->where('disponible', true)->where('precio', '>', 0)->pluck('id');
            abort_if($validos->count() !== $ofrecidos->count(), 422, 'Uno de los productos que ofreces ya no está disponible. Elige otro.');
            $motivo = trim((string) ($datos['motivo'] ?? ''));
            $pedido->update([
                'estado' => 'aceptado', 'aceptado_at' => $pedido->aceptado_at ?? now(),
                'faltante_motivo' => $motivo !== '' ? $motivo : self::motivoPorDefecto($faltan->pluck('nombre')->all(), $ofrecidos->isNotEmpty()),
                'faltante_at' => now(),
                'faltante_version' => (string) Str::uuid(),
                'faltante_items' => $faltan->isEmpty() ? null : $faltan->map(fn ($i) => ['item_id' => $i->id, 'nombre' => $i->nombre])->values()->all(),
                'faltante_ofrecidos' => $ofrecidos->isEmpty() ? null : $ofrecidos->all(),
            ]);

            return $pedido;
        });
        if ($pedido->cliente) {
            $cuerpo = rtrim($pedido->faltante_motivo, '. ').'. '.($pedido->faltante_ofrecidos
                ? 'Te ofrece otros productos: abre tu pedido para elegir o cancelarlo.'
                : 'Abre tu pedido para cambiarlo o cancelarlo.');
            Push::enviar($pedido->cliente, new EstadoPedidoActualizado($pedido, ['Un producto o ingrediente se agotó', $cuerpo]));
        }

        return response()->json(['message' => 'Avisamos al cliente. Espera su elección antes de marcar el pedido como listo.']);
    }

    /** «No hay Coca-Cola 400 ml ni Pan tajado.» */
    private static function motivoPorDefecto(array $nombres, bool $ofrece): string
    {
        $lista = count($nombres) > 1
            ? implode(', ', array_slice($nombres, 0, -1)).' ni '.end($nombres)
            : ($nombres[0] ?? 'uno de los productos');

        return Str::limit("No hay {$lista}", 900, '…').($ofrece ? '. Te ofrecemos productos parecidos.' : '.');
    }

    public function ajustar(Request $request, int $id): JsonResponse
    {
        $datos = $request->validate([
            'items' => ['required', 'array', 'min:1', 'max:99'],
            'items.*.producto_id' => ['required', 'integer'],
            'items.*.cantidad' => ['required', 'numeric', 'min:0.001', 'max:99'],
            'items.*.talla' => ['nullable', 'string', 'max:100'], 'items.*.color' => ['nullable', 'string', 'max:100'],
            'items.*.sin' => ['nullable', 'array', 'max:30'], 'items.*.sin.*' => ['string', 'max:100'],
            'items.*.extras' => ['nullable', 'array', 'max:20'], 'items.*.extras.*.nombre' => ['required', 'string', 'max:100'],
            'items.*.extras.*.cantidad' => ['required', 'integer', 'min:0', 'max:'.OpcionesPedido::MAX_PORCIONES_EXTRA],
            'items.*.sabores' => ['nullable', 'array', 'max:'.ListaSabores::MAX_SABORES],
            'items.*.sabores.*.nombre' => ['required', 'string', 'max:60'], 'items.*.sabores.*.cantidad' => ['required', 'integer', 'min:0', 'max:999'],
            ...Personalizacion::reglasEleccion('items.*.'),
            'items.*.extra' => ['nullable', 'array', 'max:30'], 'items.*.extra.*' => ['string', 'max:100'],
            'total_esperado' => ['required', 'numeric', 'min:0'],
            'faltante_version' => ['required', 'string'],
        ]);
        $pedido = $request->user()->pedidos()->findOrFail($id);
        $pedido = DB::transaction(function () use ($pedido, $datos) {
            Negocio::whereKey($pedido->negocio_id)->lockForUpdate()->firstOrFail();
            $pedido = Pedido::lockForUpdate()->findOrFail($pedido->id);
            // La versión impide aceptar una propuesta anterior si el comercio acaba de cambiarla.
            abort_unless($pedido->estado === 'aceptado' && $pedido->faltante_motivo && $pedido->faltante_version === $datos['faltante_version'], 409, 'La solicitud cambió o ya fue resuelta. Actualiza el pedido.');
            $productos = $pedido->negocio->productos()->with('tipoProducto')->whereIn('id', array_column($datos['items'], 'producto_id'))->lockForUpdate()->get()->keyBy('id');
            $anteriores = $pedido->items()->get()->keyBy('producto_id');
            $lineas = [];
            foreach ($datos['items'] as $item) {
                $producto = $productos->get($item['producto_id']);
                abort_unless($producto && $producto->disponible, 422, 'Uno de los productos ya no está disponible. Elige otro.');
                abort_if($problema = OpcionesPedido::problema($producto, $item), 422, $problema ?? 'Opciones no disponibles.');
                CantidadPedido::validar($producto, $item['cantidad']);
                // Se respeta el precio con el que pidió el producto (sin los
                // extras de esa línea); los extras se cobran a su precio actual.
                $anterior = $anteriores->get($producto->id);
                $base = $anterior ? (float) $anterior->precio - OpcionesPedido::costoExtras($anterior->opciones) : (float) $producto->precio;
                $opciones = OpcionesPedido::normalizar($producto, $item);
                $lineas[] = [
                    'unidad_medida' => $producto->unidad_medida,
                    'producto_id' => $producto->id, 'nombre' => $producto->nombre, 'cantidad' => $item['cantidad'],
                    'precio' => round($base + OpcionesPedido::costoExtras($opciones), 2),
                    'opciones' => $opciones,
                ];
            }
            $subtotal = collect($lineas)->sum(fn ($i) => round($i['cantidad'] * $i['precio'], 2));
            // Cliente preferencial: el mismo porcentaje con el que pidió.
            $rebaja = \App\Gestion\ClientesPreferenciales::rebaja($subtotal, $pedido->descuento_porcentaje);
            $subtotal -= $rebaja;
            abort_if(abs($subtotal + (float) $pedido->costo_domicilio - $datos['total_esperado']) >= 0.01, 409, 'El total cambió. Revisa los productos antes de confirmar el cambio.');
            $pedido->items()->delete();
            $pedido->items()->createMany($lineas);
            $pedido->update(['subtotal' => $subtotal, 'descuento' => $rebaja, 'total' => $subtotal + (float) $pedido->costo_domicilio, 'faltante_motivo' => null, 'faltante_items' => null, 'faltante_ofrecidos' => null, 'ajustado_at' => now()]);

            return $pedido;
        });
        Push::enviar($pedido->negocio->equipoConPermiso('gestionar_pedidos'), new EstadoPedidoActualizado($pedido, ['El cliente ajustó su pedido', 'Revisa los productos y los ingredientes elegidos antes de prepararlo.']));

        return response()->json(['message' => 'Cambios confirmados. El comercio recibió tu nueva elección.']);
    }

    public function devolucion(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        abort_unless($negocio->puede($request->user(), 'gestionar_pedidos'), 403);
        $pedido = $negocio->pedidos()->findOrFail($id);
        $cambio = Pedido::whereKey($id)->where('estado', 'devolviendo')->update([
            'estado' => 'cancelado', 'devuelto_at' => now(), 'devolucion_confirmada_por' => $request->user()->id,
            'cancelado_at' => now(), 'cancelado_por' => $pedido->cancelado_por ?? 'cliente_no_encontrado',
            'motivo_cancelacion' => $pedido->motivo_cancelacion ?? 'Cliente no encontrado. El comercio confirmó la devolución.',
            'codigo_confirmacion' => null,
        ]);
        abort_unless($cambio, 409, 'Este pedido no tiene una devolución pendiente.');
        $pedido->refresh();
        \App\Support\Reembolso::abrirSiCorresponde($pedido);
        $aviso = new EstadoPedidoActualizado($pedido, ['Devolución confirmada', 'El comercio recibió el pedido de vuelta. El pedido quedó cerrado.']);
        if ($pedido->cliente) {
            Push::enviar($pedido->cliente, $aviso);
        }
        if ($pedido->domiciliario) {
            Push::enviar($pedido->domiciliario, $aviso);
        }

        return response()->json(['message' => 'Devolución confirmada. Pedido cerrado.']);
    }
}
