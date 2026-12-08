<?php

namespace App\Support;

use App\Models\Producto;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Validation\ValidationException;

/**
 * Cotización verificable del precio de un producto para el carrito de un
 * cliente. El carrito ya no vence: la cotización solo prueba que el producto y
 * el cliente son los del carrito, y el pedido se cobra al precio vigente (si
 * cambió, la app lo muestra antes con el total esperado).
 */
class PrecioCarrito
{
    public static function reserva(string $token): array
    {
        return json_decode(Crypt::decryptString($token), true, flags: JSON_THROW_ON_ERROR);
    }

    public static function cotizar(Producto $producto, ?int $usuarioId): array
    {
        // Solo sirve para avisar a quien lo tiene en el carrito si cambia el
        // precio (ver carrito_reservas); el carrito no vence.
        $vence = now()->addDays(30);

        return [
            'precio_token' => Crypt::encryptString(json_encode([
                'producto_id' => $producto->id, 'usuario_id' => $usuarioId,
                'precio' => (float) $producto->precio, 'vence' => $vence->timestamp,
            ], JSON_THROW_ON_ERROR)),
            'precio_vence_at' => $vence->toIso8601String(),
        ];
    }

    public const MOTIVO_INVALIDO = 'No pudimos confirmar su precio. Quítalo y agrégalo de nuevo desde la tienda.';

    /**
     * ¿La cotización es de este producto y de este cliente (o de nadie)? Sin
     * cuenta: lo agregó explorando antes de entrar, o la cotizó el catálogo
     * público. Igual se cobra el precio vigente: la cotización no fija precio.
     */
    public static function valida(Producto $producto, array $item, int $usuarioId): bool
    {
        if (empty($item['precio_token'])) {
            return true;
        }
        try {
            $reserva = self::reserva($item['precio_token']);

            return $reserva['producto_id'] === $producto->id
                && in_array($reserva['usuario_id'] ?? null, [null, $usuarioId], true)
                && (float) $reserva['precio'] > 0;
        } catch (\Throwable) {
            // Una cotización alterada nunca permite fijar el precio desde la app.
            return false;
        }
    }

    public static function deItem(Producto $producto, array $item, int $usuarioId): float
    {
        if (! self::valida($producto, $item, $usuarioId)) {
            throw ValidationException::withMessages(['items' => 'Un producto del carrito ya no es válido. Quítalo y agrégalo de nuevo.']);
        }

        return (float) $producto->precio;
    }
}
