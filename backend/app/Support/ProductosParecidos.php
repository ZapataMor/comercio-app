<?php

namespace App\Support;

use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\PedidoItem;
use App\Models\Producto;
use Illuminate\Support\Collection;

/**
 * Cuando no hay un producto del pedido, el comerciante le ofrece al cliente
 * otros de su catálogo: aquí se ordenan los disponibles de más a menos
 * parecidos a los que faltan (misma sección, palabras del nombre en común,
 * mismo tipo y precio cercano). Los parecidos van primero; el resto sigue
 * por nombre para que pueda ofrecer cualquiera.
 */
class ProductosParecidos
{
    /** Cuántos productos puede ofrecer en un aviso. */
    public const MAX_OFRECIDOS = 8;

    /** Palabras que no dicen qué es el producto. */
    private const IGNORAR = ['de', 'del', 'con', 'sin', 'la', 'el', 'los', 'las', 'por', 'para', 'und', 'gr', 'kg', 'ml', 'lt', 'x'];

    /**
     * @param  Collection<int, PedidoItem>  $faltantes
     * @return list<array{id: int, nombre: string, precio: int, imagen: ?string, unidad_medida: ?string, parecido: bool}>
     */
    public static function para(Negocio $negocio, Pedido $pedido, Collection $faltantes): array
    {
        $enElPedido = $pedido->items->pluck('producto_id')->filter()->all();
        $originales = Producto::whereIn('id', $faltantes->pluck('producto_id')->filter())->get();

        $categorias = $originales->pluck('categoria_id')->filter()->unique();
        $tipos = $originales->pluck('tipo_producto_id')->filter()->unique();
        $palabras = collect($faltantes->pluck('nombre'))
            ->merge($originales->flatMap(fn (Producto $p) => $p->nombres_alternos ?? []))
            ->flatMap(fn ($t) => self::palabras((string) $t))
            ->unique();
        $precios = $faltantes->map(fn (PedidoItem $i) => (float) $i->precio)->filter(fn ($p) => $p > 0);

        return $negocio->productos()
            ->where('disponible', true)->where('precio', '>', 0)
            ->whereNotIn('id', $enElPedido)
            ->orderBy('nombre')->limit(500)->get()
            ->map(function (Producto $p) use ($categorias, $tipos, $palabras, $precios) {
                $puntos = 0;
                if ($p->categoria_id && $categorias->contains($p->categoria_id)) {
                    $puntos += 3;
                }
                $propias = collect([$p->nombre, ...($p->nombres_alternos ?? [])])->flatMap(fn ($t) => self::palabras((string) $t));
                $puntos += 2 * $propias->unique()->filter(fn ($w) => $palabras->contains(fn ($a) => self::mismaPalabra($w, $a)))->count();
                if ($p->tipo_producto_id && $tipos->contains($p->tipo_producto_id)) {
                    $puntos += 1;
                }
                $precio = (float) $p->precio;
                if ($precios->contains(fn ($x) => $precio >= $x * 0.5 && $precio <= $x * 1.5)) {
                    $puntos += 1;
                }

                return ['p' => $p, 'puntos' => $puntos];
            })
            // Estable: a igual puntaje sigue el orden por nombre.
            ->sortBy([['puntos', 'desc']])
            ->values()
            ->map(fn ($x) => ConsultaDrogueria::producto($x['p']) + ['parecido' => $x['puntos'] >= 3])
            ->all();
    }

    /**
     * Los productos que el negocio ofreció en lugar de los que faltan, con su
     * precio de hoy. Los que dejó de vender o agotó después no salen.
     *
     * @return list<array{id: int, nombre: string, precio: int, imagen: ?string, unidad_medida: ?string}>
     */
    public static function ofrecidos(Pedido $pedido): array
    {
        $ids = $pedido->faltante_ofrecidos ?? [];
        if ($ids === []) {
            return [];
        }
        $productos = Producto::whereIn('id', $ids)->where('negocio_id', $pedido->negocio_id)
            ->where('disponible', true)->get()->keyBy('id');

        return collect($ids)->map(fn ($id) => $productos->get($id))->filter()
            ->map(fn (Producto $p) => ConsultaDrogueria::producto($p))->values()->all();
    }

    /** @return list<string> */
    private static function palabras(string $texto): array
    {
        return array_values(array_filter(
            explode(' ', Busqueda::normalizar($texto)),
            fn ($w) => strlen($w) >= 3 && ! ctype_digit($w) && ! in_array($w, self::IGNORAR, true),
        ));
    }

    /** La misma palabra, o singular y plural (huevo / huevos). */
    private static function mismaPalabra(string $w, string $a): bool
    {
        if ($w === $a) {
            return true;
        }
        $corta = strlen($w) < strlen($a) ? $w : $a;
        $larga = $corta === $w ? $a : $w;

        return strlen($corta) >= 4 && str_starts_with($larga, $corta) && strlen($larga) - strlen($corta) <= 2;
    }
}
