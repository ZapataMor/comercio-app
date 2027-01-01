<?php

namespace App\Support;

use App\Models\Producto;
use App\Models\TipoProducto;
use Illuminate\Support\Collection;

/**
 * Lo que el cliente puede elegir en una línea del pedido, según el tipo del
 * producto: talla y color (ropa y calzado) o, en la comida, los ingredientes
 * que quita (solo los que se pueden quitar) y los extras que pide aparte, con
 * cuántas porciones de cada uno. Aparte del tipo, cualquier producto con una
 * lista de sabores pide repartir sus porciones entre ellos (3 bolas: 2 de
 * vainilla y 1 de mora), y las características que puso el negocio (color,
 * relleno, mensaje…) se eligen también en cualquiera: ver Personalizacion.
 *
 * El carrito vive en el teléfono y su copia del producto puede estar vieja:
 * aquí se compara siempre contra el producto actual, y el precio de cada extra
 * sale del producto, nunca de lo que mande la app.
 */
class OpcionesPedido
{
    /** Porciones máximas de un mismo extra en una unidad del producto. */
    public const MAX_PORCIONES_EXTRA = 10;

    /**
     * Mensaje para el cliente si la línea no se puede pedir así, o null si está
     * bien. Solo la talla, el color, los sabores y las características lo
     * impiden: sin ellos el negocio no sabría qué despachar.
     *
     * @param  array<string, mixed>  $item
     */
    public static function problema(Producto $producto, array $item): ?string
    {
        $esRopa = $producto->tipoProducto?->slug === TipoProducto::SLUG_ROPA;

        return ($esRopa ? self::problemaDe('la talla', $item['talla'] ?? null, $producto->atributos ?? [], $producto) : null)
            ?? ($esRopa ? self::problemaDe('el color', $item['color'] ?? null, $producto->colores ?? [], $producto) : null)
            ?? self::problemaSabores($producto, $item)
            ?? Personalizacion::problema($producto->personalizacion, $item['elecciones'] ?? null, $producto->nombre);
    }

    /**
     * Opciones listas para guardar en la línea, o null si no hay ninguna.
     * De los ingredientes solo pasan los que trae el producto y se pueden
     * quitar, y de los extras solo los que ofrece hoy, con su precio de hoy: si
     * el negocio quitó uno después de que el cliente lo marcó, se ignora.
     *
     * @param  array<string, mixed>  $item
     * @return array{talla?: string, color?: string, sin?: array<int, string>, extras?: array<int, array{nombre: string, cantidad: int, precio: float}>, sabores?: array<int, array{nombre: string, cantidad: int}>, elecciones?: array<int, array>}|null
     */
    public static function normalizar(Producto $producto, array $item): ?array
    {
        $opciones = match ($producto->tipoProducto?->slug) {
            TipoProducto::SLUG_ROPA => [
                'talla' => $item['talla'] ?? null,
                'color' => $item['color'] ?? null,
            ],
            TipoProducto::SLUG_COMIDA => [
                'sin' => self::sinIngredientes($producto, $item['sin'] ?? []),
                'extras' => self::extras($producto, $item['extras'] ?? []),
            ],
            default => [],
        };
        $opciones['sabores'] = self::sabores($producto, $item['sabores'] ?? []);
        $opciones['elecciones'] = Personalizacion::normalizar($producto->personalizacion, $item['elecciones'] ?? null);

        return array_filter($opciones) ?: null;
    }

    /**
     * Lo que suman los extras y las características elegidas a UNA unidad del
     * producto, según las opciones ya normalizadas (o las guardadas en una línea).
     *
     * @param  array<string, mixed>|null  $opciones
     */
    public static function costoExtras(?array $opciones): float
    {
        return round(collect($opciones['extras'] ?? [])
            ->sum(fn ($extra) => (float) ($extra['precio'] ?? 0) * (int) ($extra['cantidad'] ?? 0)) + Personalizacion::costo($opciones['elecciones'] ?? null), 2);
    }

    /**
     * @param  array<int, mixed>  $pedidos
     * @return array<int, string>
     */
    private static function sinIngredientes(Producto $producto, array $pedidos): array
    {
        $quitables = array_diff($producto->atributos ?? [], $producto->ingredientes_fijos ?? []);

        return array_values(array_intersect($quitables, $pedidos));
    }

    /**
     * Los extras del producto con las porciones pedidas, en el orden del
     * producto. Un nombre repetido en la app cuenta una sola vez.
     *
     * @param  array<int, mixed>  $pedidos
     * @return array<int, array{nombre: string, cantidad: int, precio: float}>
     */
    private static function extras(Producto $producto, array $pedidos): array
    {
        $porciones = collect($pedidos)
            ->filter(fn ($e) => is_array($e) && isset($e['nombre']))
            ->mapWithKeys(fn ($e) => [(string) $e['nombre'] => (int) ($e['cantidad'] ?? 0)]);

        return collect($producto->extras ?? [])
            ->map(fn ($extra) => [
                'nombre' => $extra['nombre'],
                'cantidad' => min(self::MAX_PORCIONES_EXTRA, max(0, $porciones->get($extra['nombre'], 0))),
                'precio' => (float) ($extra['precio'] ?? 0),
            ])
            ->filter(fn ($extra) => $extra['cantidad'] > 0)
            ->values()
            ->all();
    }

    /**
     * Los sabores elegidos que hoy hay, en el orden de la lista del negocio.
     *
     * @return array<int, array{nombre: string, cantidad: int}>
     */
    private static function sabores(Producto $producto, ?array $pedidos): array
    {
        if (! $producto->pideSabores()) {
            return [];
        }
        $porciones = self::porcionesElegidas($pedidos);

        return collect($producto->listaSabores->disponibles())
            ->filter(fn (string $sabor) => $porciones->get($sabor, 0) > 0)
            ->map(fn (string $sabor) => ['nombre' => $sabor, 'cantidad' => $porciones->get($sabor)])
            ->values()
            ->all();
    }

    /**
     * Falta elegir, sobra o se acabó un sabor. Cada porción de un extra «con
     * sabor» (la bola adicional) suma una más por elegir.
     *
     * @param  array<string, mixed>  $item
     */
    private static function problemaSabores(Producto $producto, array $item): ?string
    {
        if (! $producto->pideSabores()) {
            return null;
        }
        $disponibles = $producto->listaSabores->disponibles();
        if ($disponibles === []) {
            return "No quedan sabores de \"{$producto->nombre}\" por ahora.";
        }
        $elegidos = self::porcionesElegidas($item['sabores'] ?? []);
        if ($elegidos->isEmpty()) {
            return "Falta elegir los sabores de \"{$producto->nombre}\". Quítalo del carrito y agrégalo de nuevo desde la tienda; si no te deja elegirlos, actualiza Vitrina.";
        }
        if ($agotado = $elegidos->keys()->first(fn ($sabor) => ! in_array((string) $sabor, $disponibles, true))) {
            return "Se acabó el sabor {$agotado} de \"{$producto->nombre}\". Elige otro en tu carrito.";
        }
        $porciones = $producto->porciones_sabor + self::porcionesExtraConSabor($producto, $item);
        if ($elegidos->sum() !== $porciones) {
            return "\"{$producto->nombre}\" lleva {$porciones} ".($porciones === 1 ? 'sabor' : 'sabores')." y elegiste {$elegidos->sum()}. Ajústalo en tu carrito.";
        }

        return null;
    }

    /** @param  array<string, mixed>  $item */
    private static function porcionesExtraConSabor(Producto $producto, array $item): int
    {
        if ($producto->tipoProducto?->slug !== TipoProducto::SLUG_COMIDA) {
            return 0;
        }
        $conSabor = collect($producto->extras ?? [])->filter(fn ($e) => ! empty($e['con_sabor']))->pluck('nombre')->all();

        return (int) collect(self::extras($producto, $item['extras'] ?? []))
            ->filter(fn ($e) => in_array($e['nombre'], $conSabor, true))->sum('cantidad');
    }

    /** Sabor => porciones pedidas; el mismo sabor dos veces se suma. */
    private static function porcionesElegidas(?array $pedidos): Collection
    {
        return collect($pedidos)
            ->filter(fn ($s) => is_array($s) && isset($s['nombre']) && (int) ($s['cantidad'] ?? 0) > 0)
            ->groupBy(fn ($s) => (string) $s['nombre'])
            ->map(fn (Collection $iguales) => (int) $iguales->sum(fn ($s) => (int) $s['cantidad']));
    }

    /** @param  array<int, string>  $disponibles */
    private static function problemaDe(string $que, ?string $elegido, array $disponibles, Producto $producto): ?string
    {
        if ($disponibles === []) {
            return null;
        }
        if ($elegido === null) {
            return "Falta elegir {$que} de \"{$producto->nombre}\". Quítalo del carrito y agrégalo de nuevo desde el catálogo.";
        }
        if (! in_array($elegido, $disponibles, true)) {
            return ucfirst($que)." {$elegido} de \"{$producto->nombre}\" ya no está disponible. Elige otra opción en tu carrito.";
        }

        return null;
    }
}
