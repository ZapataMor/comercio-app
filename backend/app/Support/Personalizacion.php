<?php

namespace App\Support;

use Illuminate\Support\Collection;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Características que el comerciante deja elegir en un producto o un servicio:
 * el color, el relleno, el tamaño, el mensaje de una torta… Las escribe él, con
 * sus opciones y lo que suma cada una, y sirven para cualquier tipo de negocio.
 *
 * Cada característica es de un tipo: «una» (elige una opción), «varias» (elige
 * hasta `maximo`) o «texto» (el cliente escribe). Lo elegido se guarda copiado
 * en el pedido o la cita, con el precio de ese momento.
 *
 * Como en OpcionesPedido, lo que manda la app se compara siempre con lo que hay
 * hoy, y los precios salen de aquí, nunca de la app.
 */
class Personalizacion
{
    public const TIPOS = ['una', 'varias', 'texto'];

    public const MAX_CARACTERISTICAS = 10;

    public const MAX_OPCIONES = 30;

    /** Lo más que puede sumar una opción, en pesos. */
    public const PRECIO_MAX = 5000000;

    /** Letras que puede escribir el cliente en una característica de texto. */
    public const MAX_TEXTO = 200;

    /**
     * Reglas de lo que escribe el comerciante en su producto o servicio.
     *
     * @return array<string, mixed>
     */
    public static function reglas(): array
    {
        return [
            'personalizacion' => ['sometimes', 'nullable', 'array', 'max:'.self::MAX_CARACTERISTICAS],
            'personalizacion.*.nombre' => ['nullable', 'string', 'max:60'],
            'personalizacion.*.tipo' => ['required', Rule::in(self::TIPOS)],
            'personalizacion.*.obligatoria' => ['sometimes', 'nullable', 'boolean'],
            // Solo en «varias»: cuántas puede elegir (null = las que quiera).
            'personalizacion.*.maximo' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:'.self::MAX_OPCIONES],
            'personalizacion.*.opciones' => ['sometimes', 'nullable', 'array', 'max:'.self::MAX_OPCIONES],
            // nullable: Laravel convierte '' en null; las vacías se descartan.
            'personalizacion.*.opciones.*.nombre' => ['nullable', 'string', 'max:80'],
            'personalizacion.*.opciones.*.precio' => ['nullable', 'integer', 'min:0', 'max:'.self::PRECIO_MAX],
            'personalizacion.*.opciones.*.disponible' => ['sometimes', 'nullable', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public static function mensajes(): array
    {
        return [
            'personalizacion.max' => 'Puedes poner hasta '.self::MAX_CARACTERISTICAS.' características.',
            'personalizacion.*.nombre.max' => 'El nombre de una característica es muy largo (máximo 60 letras).',
            'personalizacion.*.tipo.*' => 'Elige cómo responde el cliente cada característica.',
            'personalizacion.*.maximo.*' => 'Revisa cuántas opciones puede elegir el cliente.',
            'personalizacion.*.opciones.max' => 'Una característica tiene máximo '.self::MAX_OPCIONES.' opciones.',
            'personalizacion.*.opciones.*.nombre.max' => 'El nombre de una opción es muy largo (máximo 80 letras).',
            'personalizacion.*.opciones.*.precio.*' => 'Escribe lo que suma cada opción en pesos, sin puntos ni comas (máximo $'.number_format(self::PRECIO_MAX, 0, ',', '.').').',
        ];
    }

    /**
     * Lista para guardar, con lo ya validado: sin vacías ni repetidas (sin
     * importar mayúsculas). null = el cliente no elige nada.
     *
     * @return array<int, array{nombre: string, tipo: string, obligatoria: bool, maximo: ?int, opciones: array<int, array{nombre: string, precio: int, disponible: bool}>}>|null
     */
    public static function limpiar(?array $caracteristicas): ?array
    {
        $limpias = [];
        foreach (array_values($caracteristicas ?? []) as $c) {
            $nombre = self::texto($c['nombre'] ?? '');
            $opciones = $c['tipo'] === 'texto' ? [] : self::limpiarOpciones($c['opciones'] ?? []);
            if ($nombre === '' && $opciones === []) {
                continue;
            }
            if ($nombre === '') {
                self::falla('Ponle nombre a cada característica, por ejemplo «Color» o «Relleno».');
            }
            if (isset($limpias[$clave = mb_strtolower($nombre)])) {
                self::falla("La característica «{$nombre}» está repetida.");
            }
            if ($c['tipo'] !== 'texto' && $opciones === []) {
                self::falla("Agrega las opciones de «{$nombre}» para que el cliente pueda elegir.");
            }
            $limpias[$clave] = [
                'nombre' => $nombre,
                'tipo' => $c['tipo'],
                'obligatoria' => (bool) ($c['obligatoria'] ?? false),
                'maximo' => $c['tipo'] === 'varias' && ! empty($c['maximo']) ? min((int) $c['maximo'], count($opciones)) : null,
                'opciones' => $opciones,
            ];
        }

        return array_values($limpias) ?: null;
    }

    /**
     * Reglas de lo que elige el cliente, bajo `$prefijo` («items.*.» en un pedido).
     *
     * @return array<string, mixed>
     */
    public static function reglasEleccion(string $prefijo = ''): array
    {
        $campo = $prefijo.'elecciones';

        return [
            $campo => ['nullable', 'array', 'max:'.self::MAX_CARACTERISTICAS],
            $campo.'.*.caracteristica' => ['required', 'string', 'max:60'],
            $campo.'.*.opciones' => ['nullable', 'array', 'max:'.self::MAX_OPCIONES],
            $campo.'.*.opciones.*.nombre' => ['required', 'string', 'max:80'],
            $campo.'.*.texto' => ['nullable', 'string', 'max:'.self::MAX_TEXTO],
        ];
    }

    /**
     * Por qué no se puede pedir así, o null si está bien. Una característica que
     * el negocio quitó no estorba; una opción que se acabó sí: el cliente la
     * pidió por algo y tiene que escoger otra.
     */
    public static function problema(?array $caracteristicas, ?array $elecciones, string $nombre): ?string
    {
        $elegido = self::porCaracteristica($elecciones);
        foreach ($caracteristicas ?? [] as $c) {
            $eleccion = $elegido->get($c['nombre'], []);
            if ($c['tipo'] === 'texto') {
                if ($c['obligatoria'] && self::texto($eleccion['texto'] ?? '') === '') {
                    return "Falta escribir «{$c['nombre']}» de \"{$nombre}\". ".self::COMO_ARREGLAR;
                }

                continue;
            }
            $hay = self::disponibles($c)->pluck('nombre');
            $pedidas = self::nombres($eleccion);
            if ($agotada = $pedidas->first(fn (string $o) => ! $hay->contains($o))) {
                return "Ya no hay «{$agotada}» en «{$c['nombre']}» de \"{$nombre}\". Elige otra opción.";
            }
            if ($pedidas->isEmpty() && $c['obligatoria']) {
                return $hay->isEmpty()
                    ? "No quedan opciones de «{$c['nombre']}» para \"{$nombre}\" por ahora."
                    : "Falta elegir «{$c['nombre']}» de \"{$nombre}\". ".self::COMO_ARREGLAR;
            }
            $maximo = self::maximo($c);
            if ($maximo !== null && $pedidas->count() > $maximo) {
                return "En «{$c['nombre']}» de \"{$nombre}\" se ".($maximo === 1 ? 'elige una sola opción.' : "eligen máximo {$maximo} opciones.");
            }
        }

        return null;
    }

    /** Una versión vieja de la app no muestra las características. */
    private const COMO_ARREGLAR = 'Ábrelo y elígelo; si no te aparece, actualiza Vitrina.';

    /**
     * Lo elegido, listo para guardar: en el orden del negocio, solo lo que hoy
     * ofrece y con su precio de hoy.
     *
     * @return array<int, array{caracteristica: string, opciones?: array<int, array{nombre: string, precio: float}>, texto?: string}>
     */
    public static function normalizar(?array $caracteristicas, ?array $elecciones): array
    {
        $elegido = self::porCaracteristica($elecciones);

        return collect($caracteristicas ?? [])->map(function (array $c) use ($elegido) {
            $eleccion = $elegido->get($c['nombre'], []);
            if ($c['tipo'] === 'texto') {
                $texto = self::texto($eleccion['texto'] ?? '');

                return $texto === '' ? null : ['caracteristica' => $c['nombre'], 'texto' => $texto];
            }
            $pedidas = self::nombres($eleccion);
            $opciones = self::disponibles($c)
                ->filter(fn (array $o) => $pedidas->contains($o['nombre']))
                ->take(self::maximo($c) ?? self::MAX_OPCIONES)
                ->map(fn (array $o) => ['nombre' => $o['nombre'], 'precio' => (float) $o['precio']])
                ->values()->all();

            return $opciones === [] ? null : ['caracteristica' => $c['nombre'], 'opciones' => $opciones];
        })->filter()->values()->all();
    }

    /** Lo que suma lo elegido a UNA unidad, ya normalizado (o guardado). */
    public static function costo(?array $elecciones): float
    {
        return round((float) collect($elecciones)->flatMap(fn (array $e) => $e['opciones'] ?? [])->sum(fn ($o) => (float) ($o['precio'] ?? 0)), 2);
    }

    /**
     * Para leerlo de corrido: ["Relleno: arequipe, mora", "Mensaje: «Feliz día»"].
     *
     * @return array<int, string>
     */
    public static function detalle(?array $elecciones): array
    {
        return collect($elecciones)->map(fn (array $e) => $e['caracteristica'].': '.(isset($e['texto'])
            ? "«{$e['texto']}»"
            : mb_strtolower(collect($e['opciones'] ?? [])->pluck('nombre')->implode(', '))))->values()->all();
    }

    /** Cuántas opciones se pueden elegir (null = las que quiera). */
    private static function maximo(array $c): ?int
    {
        return $c['tipo'] === 'una' ? 1 : ($c['maximo'] ?? null);
    }

    /** @return Collection<int, array{nombre: string, precio: int, disponible: bool}> */
    private static function disponibles(array $c): Collection
    {
        return collect($c['opciones'] ?? [])->filter(fn (array $o) => $o['disponible'] ?? true)->values();
    }

    /** Característica => lo que mandó la app; repetida, vale la primera. */
    private static function porCaracteristica(?array $elecciones): Collection
    {
        return collect($elecciones)->filter(fn ($e) => is_array($e) && isset($e['caracteristica']))
            ->unique('caracteristica')->keyBy('caracteristica');
    }

    /** @return Collection<int, string> */
    private static function nombres(array $eleccion): Collection
    {
        return collect($eleccion['opciones'] ?? [])->pluck('nombre')->map(fn ($n) => (string) $n)->unique()->values();
    }

    /** @return array<int, array{nombre: string, precio: int, disponible: bool}> */
    private static function limpiarOpciones(array $opciones): array
    {
        return collect($opciones)
            ->map(fn ($o) => [
                'nombre' => self::texto($o['nombre'] ?? ''),
                'precio' => (int) ($o['precio'] ?? 0),
                'disponible' => (bool) ($o['disponible'] ?? true),
            ])
            ->filter(fn ($o) => $o['nombre'] !== '')
            ->unique(fn ($o) => mb_strtolower($o['nombre']))
            ->values()->all();
    }

    /** Sin espacios de sobra ni saltos de línea: se lee de corrido en el pedido. */
    private static function texto(mixed $valor): string
    {
        return trim(preg_replace('/\s+/u', ' ', (string) $valor));
    }

    private static function falla(string $mensaje): never
    {
        throw ValidationException::withMessages(['personalizacion' => $mensaje]);
    }
}
