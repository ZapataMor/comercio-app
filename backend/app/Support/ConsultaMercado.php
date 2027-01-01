<?php

namespace App\Support;

use App\Models\Negocio;
use App\Models\Producto;
use App\Models\Solicitud;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/**
 * Lo propio de las listas de mercado a las tiendas de barrio:
 *
 *  - La persona arma su lista («Arroz ×2», «Huevos ×30») y las tiendas
 *    cercanas la cotizan: el total con lo que tienen, qué les falta y qué
 *    cambiarían por otra marca (si la persona acepta reemplazos).
 *  - Para cada producto de la lista, la tienda ve los de su catálogo que se
 *    parecen: cotiza con un toque.
 */
class ConsultaMercado
{
    /** Palabras de medida y presentación que no sirven para buscar («1 kg», «x 500 g»). */
    private const MEDIDAS = [
        'x', 'kg', 'kilo', 'kilos', 'g', 'gr', 'grs', 'gramos', 'lb', 'lbs', 'libra', 'libras', 'ml', 'l', 'lt', 'lts',
        'litro', 'litros', 'und', 'unds', 'unidad', 'unidades', 'paquete', 'paquetes', 'bolsa', 'bolsas', 'docena',
        'docenas', 'media', 'medio', 'cubeta', 'cubetas', 'caja', 'cajas', 'botella', 'botellas', 'lata', 'latas',
        'grande', 'pequeno', 'pequena', 'mediano', 'mediana',
    ];

    /**
     * La lista limpia: sin espacios de más y los repetidos sumados en uno
     * («arroz» y «Arroz» son el mismo).
     *
     * @param  list<array{nombre: string, cantidad: int}>  $lista
     * @return list<array{nombre: string, cantidad: int}>
     */
    public static function limpiar(array $lista): array
    {
        $porNombre = [];
        foreach ($lista as $item) {
            $nombre = Str::limit(trim(preg_replace('/\s+/', ' ', (string) $item['nombre'])), 80, '');
            $clave = Str::lower(Str::ascii($nombre));
            if (isset($porNombre[$clave])) {
                $porNombre[$clave]['cantidad'] = min(99, $porNombre[$clave]['cantidad'] + (int) $item['cantidad']);
            } else {
                $porNombre[$clave] = ['nombre' => Str::ucfirst($nombre), 'cantidad' => (int) $item['cantidad']];
            }
        }

        return array_values($porNombre);
    }

    /** «Arroz, Huevos, Aceite y 5 más»: lo que ven la persona y la tienda en la bandeja. */
    public static function resumen(array $lista): string
    {
        $nombres = array_column($lista, 'nombre');
        $primeros = array_slice($nombres, 0, 3);
        $resto = count($nombres) - count($primeros);
        $texto = match (true) {
            $resto > 0 => implode(', ', $primeros).' y '.$resto.' más',
            count($primeros) > 1 => implode(', ', array_slice($primeros, 0, -1)).' y '.end($primeros),
            default => $primeros[0] ?? 'Lista de mercado',
        };

        return Str::limit($texto, 300, '…');
    }

    /** Palabras de búsqueda de un producto de la lista: sin números ni medidas. */
    public static function terminos(string $nombre): array
    {
        $palabras = collect(preg_split('/[^a-z0-9ñ]+/', Str::lower(Str::ascii($nombre)), -1, PREG_SPLIT_NO_EMPTY))
            ->reject(fn ($p) => ctype_digit($p) || preg_match('/^\d+(g|gr|kg|ml|l|lb|cc)$/', $p) || in_array($p, self::MEDIDAS, true));

        return $palabras->isEmpty() ? [] : Busqueda::terminos($palabras->implode(' '));
    }

    /**
     * Para cada producto de la lista, hasta 3 del catálogo de la tienda que
     * se le parecen: primero los que tienen más palabras en común.
     *
     * Cada uno dice cuántos hay que cobrar (`cantidad`) y, si es un paquete,
     * cuántas unidades trae (`trae`): 30 huevos es un panal x30, no 30 panales.
     *
     * @return list<array{item: int, nombre: string, cantidad: int, productos: list<array>}>
     */
    public static function sugeridos(Negocio $negocio, Solicitud $s): array
    {
        $lista = $s->datos['lista'] ?? [];
        $resultado = [];
        foreach ($lista as $i => $item) {
            $terminos = self::terminos($item['nombre']);
            $productos = ($terminos === [] ? collect() : self::parecidos($negocio, $terminos))
                ->map(fn (array $p) => $p + self::paquetes($item['nombre'], (int) $item['cantidad'], $p['nombre']))
                // Entre los que se parecen igual, primero el paquete que cubre lo que pidió.
                ->sortBy([['puntos', 'desc'], fn ($a, $b) => ($b['trae'] !== null) <=> ($a['trae'] !== null)])
                ->take(3)
                ->map(fn (array $p) => Arr::except($p, 'puntos'))->values();
            $resultado[] = [
                'item' => $i,
                'nombre' => $item['nombre'],
                'cantidad' => (int) $item['cantidad'],
                'productos' => $productos->all(),
            ];
        }

        return $resultado;
    }

    /**
     * Cuántos paquetes cubren lo que pidió. Solo cuando pidió al menos lo que
     * trae uno («Huevos ×30» y el panal x30): con «Papel higiénico ×2» no se
     * sabe si quiere dos rollos o dos paquetes, y se deja como lo escribió.
     *
     * @return array{cantidad: int, trae: int|null}
     */
    public static function paquetes(string $pedido, int $cantidad, string $producto): array
    {
        $trae = self::unidadesQueTrae($producto);
        // «Huevos x30»: ya pidió por paquetes.
        if ($trae === null || $cantidad < $trae || self::unidadesQueTrae($pedido) !== null) {
            return ['cantidad' => $cantidad, 'trae' => null];
        }

        return ['cantidad' => (int) ceil($cantidad / $trae), 'trae' => $trae];
    }

    /** «Huevos AA x30» trae 30; «Arroz x 1000 g» es un peso, no un paquete. */
    private static function unidadesQueTrae(string $nombre): ?int
    {
        $n = preg_match('/\bx\s*(\d{1,3})\b(?!\s*(?:g|gr|grs|gramos|kg|kilos?|ml|cc|l|lt|lts|litros?|lb|libras?|oz|cm|mts?|m)\b)(?![.,]\d)/iu', $nombre, $m) ? (int) $m[1] : 0;

        return $n > 1 ? $n : null;
    }

    /**
     * Los del catálogo (con sus `puntos` de parecido) cuyo NOMBRE tiene las palabras del producto de la
     * lista. Se compara palabra por palabra (no «contiene»): «pan» no debe
     * traer «panela» ni un producto que lo diga en la descripción.
     *
     * @param  list<list<string>>  $terminos
     */
    private static function parecidos(Negocio $negocio, array $terminos): Collection
    {
        // También en singular: «huevos» debe encontrar «Huevo AA» (mismaPalabra hace el resto).
        $todas = collect($terminos)->flatten()
            ->flatMap(fn (string $t) => strlen($t) >= 5 && str_ends_with($t, 's') ? [$t, substr($t, 0, -1)] : [$t])
            ->unique()->values()->all();

        return $negocio->productos()
            ->ofrecibles()
            ->where(fn ($q) => Busqueda::orContiene($q, 'busqueda', $todas))
            ->orderBy('nombre')->limit(60)->get()
            ->map(function (Producto $p) use ($terminos) {
                $palabras = explode(' ', Busqueda::normalizar($p->nombre));
                $coincide = fn (array $alternativas) => collect($alternativas)->contains(
                    fn ($a) => collect($palabras)->contains(fn ($w) => self::mismaPalabra($w, $a))
                );
                $puntos = collect($terminos)->filter($coincide)->count();
                // La primera palabra suele ser lo que es («arroz» de «arroz diana»).
                if ($puntos > 0 && $coincide($terminos[0])) {
                    $puntos += 0.5;
                }

                return ['p' => $p, 'puntos' => $puntos];
            })
            ->filter(fn ($x) => $x['puntos'] >= 1)
            ->map(fn ($x) => ConsultaDrogueria::producto($x['p']) + ['puntos' => $x['puntos']])
            ->values();
    }

    /**
     * La misma palabra, o una que empieza por la otra cuando las dos son
     * largas (huevo / huevos, galleta / galletas). Las cortas, solo iguales.
     */
    private static function mismaPalabra(string $w, string $a): bool
    {
        if ($w === $a) {
            return true;
        }
        $corta = strlen($w) < strlen($a) ? $w : $a;
        $larga = $corta === $w ? $a : $w;

        return strlen($corta) >= 4 && str_starts_with($larga, $corta) && strlen($larga) - strlen($corta) <= 2;
    }

    /**
     * Qué de la lista cubre una oferta y qué le falta.
     *
     * @return array{tiene: int, de: int, faltan: list<string>, reemplazos: int}
     */
    public static function cobertura(Solicitud $s, array $lineas): array
    {
        $lista = $s->datos['lista'] ?? [];
        $cubiertos = collect($lineas)->pluck('item')->filter(fn ($i) => $i !== null)->map(fn ($i) => (int) $i)->unique();
        $faltan = collect($lista)->keys()->reject(fn ($i) => $cubiertos->contains($i))
            ->map(fn ($i) => $lista[$i]['nombre'])->values()->all();

        return [
            'tiene' => count($lista) - count($faltan),
            'de' => count($lista),
            'faltan' => $faltan,
            'reemplazos' => collect($lineas)->where('reemplazo', true)->count(),
        ];
    }
}
