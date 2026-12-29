<?php

namespace App\Support;

use App\Models\ListaSabores;
use App\Models\Negocio;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Crear y editar las listas de sabores de un negocio. Lo usan la app
 * (ListaSaboresController) y el panel web, con las mismas reglas.
 */
class EditorSabores
{
    /** @return array<string, mixed> */
    public static function reglas(Negocio $negocio, ?ListaSabores $lista = null): array
    {
        $requerido = $lista ? 'sometimes' : 'required';

        return [
            'nombre' => [$requerido, 'string', 'max:60',
                Rule::unique('listas_sabores', 'nombre')->where('negocio_id', $negocio->id)->ignore($lista?->id)],
            'sabores' => [$requerido, 'array', 'min:1', 'max:'.ListaSabores::MAX_SABORES],
            // nullable: Laravel convierte '' en null; luego se descartan.
            'sabores.*.nombre' => ['nullable', 'string', 'max:60'],
            'sabores.*.disponible' => ['sometimes', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public static function mensajes(): array
    {
        return [
            'nombre.required' => 'Ponle un nombre a la lista, por ejemplo «Sabores de helado».',
            'nombre.unique' => 'Ya tienes una lista con ese nombre.',
            'sabores.required' => 'Agrega al menos un sabor.',
            'sabores.min' => 'Agrega al menos un sabor.',
            'sabores.max' => 'Una lista tiene máximo '.ListaSabores::MAX_SABORES.' sabores.',
        ];
    }

    /** Crea la lista (sin `$lista`) o guarda los cambios, con los datos ya validados. */
    public static function guardar(Negocio $negocio, array $data, ?ListaSabores $lista = null): ListaSabores
    {
        if (array_key_exists('sabores', $data)) {
            $data['sabores'] = self::limpiar($data['sabores']);
        }
        if ($lista) {
            $lista->update($data);

            return $lista;
        }

        return $negocio->listasSabores()->create($data);
    }

    /** «Se acabó la fresa» o «ya hay»: cambia un solo sabor y deja los demás como estén. */
    public static function disponible(ListaSabores $lista, string $sabor, bool $disponible): ListaSabores
    {
        $sabores = collect($lista->sabores);
        if (! $sabores->contains('nombre', $sabor)) {
            throw ValidationException::withMessages(['nombre' => 'Ese sabor ya no está en la lista.']);
        }
        $lista->update(['sabores' => $sabores
            ->map(fn ($s) => $s['nombre'] === $sabor ? ['nombre' => $sabor, 'disponible' => $disponible] : $s)->all()]);

        return $lista;
    }

    /**
     * Sin vacíos ni repetidos (sin importar mayúsculas).
     *
     * @return array<int, array{nombre: string, disponible: bool}>
     */
    private static function limpiar(array $sabores): array
    {
        $limpios = collect($sabores)
            ->map(fn ($s) => [
                'nombre' => trim((string) ($s['nombre'] ?? '')),
                'disponible' => filter_var($s['disponible'] ?? true, FILTER_VALIDATE_BOOLEAN),
            ])
            ->filter(fn ($s) => $s['nombre'] !== '')
            ->unique(fn ($s) => mb_strtolower($s['nombre']))
            ->values()
            ->all();
        if ($limpios === []) {
            throw ValidationException::withMessages(['sabores' => 'Agrega al menos un sabor.']);
        }

        return $limpios;
    }
}
