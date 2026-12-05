<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BloqueoDomiciliario;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * El cliente bloquea a un domiciliario que le llevó un pedido (y lo
 * desbloquea). Los usuarios no se ven entre sí: se bloquea desde el pedido,
 * sin ids de cuentas, y la lista solo trae el nombre que ya vio en el pedido.
 */
class BloqueoDomiciliarioController extends Controller
{
    /** Bloquear al domiciliario que llevó (o lleva) este pedido mío. */
    public function store(Request $request, int $id): JsonResponse
    {
        $pedido = $request->user()->pedidos()->find($id);
        abort_if(! $pedido, 404, 'Pedido no encontrado.');
        abort_if($pedido->domiciliario_id === null, 422, 'Este pedido no tuvo domiciliario.');
        abort_if($pedido->domiciliario_id === $request->user()->id, 422, 'No puedes bloquearte a ti mismo.');

        BloqueoDomiciliario::firstOrCreate(['user_id' => $request->user()->id, 'domiciliario_id' => $pedido->domiciliario_id]);

        $enCurso = in_array($pedido->estado, ['tomado', 'recogido', 'en_camino'], true);

        return response()->json([
            'message' => $enCurso
                ? 'Lo bloqueaste. Este pedido sigue su curso, pero no volverá a llevarte otro.'
                : 'Lo bloqueaste. No volverá a llevarte pedidos ni verá los que te llevó.',
        ]);
    }

    /** Domiciliarios que bloqueé, para desbloquearlos. */
    public function index(Request $request): JsonResponse
    {
        $bloqueos = BloqueoDomiciliario::where('user_id', $request->user()->id)
            ->with('domiciliario')
            ->latest()
            ->get()
            ->map(fn (BloqueoDomiciliario $b) => [
                'id' => $b->id,
                'nombre' => $b->domiciliario?->nombre_completo ?? 'Domiciliario',
                'desde' => $b->created_at?->format('d/m/Y'),
            ]);

        return response()->json(['bloqueos' => $bloqueos]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $borrados = BloqueoDomiciliario::whereKey($id)->where('user_id', $request->user()->id)->delete();
        abort_if(! $borrados, 404, 'No encontramos ese bloqueo.');

        return response()->json(['message' => 'Lo desbloqueaste. Podrá volver a llevarte pedidos.']);
    }
}
