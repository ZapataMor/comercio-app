<?php

namespace App\Gestion;

use App\Models\Cotizacion;
use App\Models\Negocio;
use App\Models\User;
use App\Rules\Telefono;
use App\Support\FotoOptimizada;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/**
 * Reglas de las cotizaciones de «Pedidos a la medida».
 *
 * Ciclo: borrador → enviada → aprobada | rechazada. Mientras el cliente no
 * responda (borrador o enviada) se puede cambiar; aprobada o rechazada queda
 * fija. Solo un borrador se borra: lo que ya vio el cliente queda en la lista.
 * El cliente todavía responde por teléfono o WhatsApp: el negocio marca la
 * respuesta a mano (aprobarla desde la app va en una parte siguiente).
 */
final class Cotizaciones
{
    public const MAX_LINEAS = 30;

    public const MAX_FOTOS = 6;

    public const PERMISO = 'medida.cotizar';

    /**
     * Valida el formulario. Las líneas llegan como filas sueltas; las vacías se
     * ignoran y el precio puede venir con puntos (90.000).
     *
     * @return array<string, mixed>
     */
    public static function validar(Request $request, ?Cotizacion $cotizacion = null): array
    {
        $lineas = collect((array) $request->input('lineas', []))->filter(fn ($l) => is_array($l))
            ->map(fn ($l) => [
                'descripcion' => trim((string) ($l['descripcion'] ?? '')),
                'cantidad' => Inventario::leerNumero($l['cantidad'] ?? null) ?? '1',
                'precio' => preg_replace('/\D/', '', (string) ($l['precio'] ?? '')),
            ])
            ->filter(fn ($l) => $l['descripcion'] !== '' || $l['precio'] !== '')
            ->values()->all();
        $request->merge(['lineas' => $lineas]);

        $datos = $request->validate([
            'cliente_nombre' => ['required', 'string', 'max:150'],
            'cliente_telefono' => ['nullable', 'string', new Telefono],
            'titulo' => ['required', 'string', 'max:150'],
            'descripcion' => ['nullable', 'string', 'max:3000'],
            'medidas' => ['nullable', 'string', 'max:500'],
            'lineas' => ['required', 'array', 'min:1', 'max:'.self::MAX_LINEAS],
            'lineas.*.descripcion' => ['required', 'string', 'max:200'],
            'lineas.*.cantidad' => ['required', 'numeric', 'gt:0', 'max:99999'],
            'lineas.*.precio' => ['required', 'integer', 'min:0', 'max:1000000000'],
            'entrega_estimada' => ['nullable', 'date_format:Y-m-d'],
            'valida_hasta' => ['nullable', 'date_format:Y-m-d'],
            'notas' => ['nullable', 'string', 'max:2000'],
            'garantia_meses' => ['nullable', 'integer', 'min:0', 'max:'.Cotizacion::MAX_GARANTIA_MESES],
            'fotos' => ['sometimes', 'array', 'max:'.self::MAX_FOTOS],
            'fotos.*' => ['image', 'max:4096'],
            'conservar_fotos' => ['sometimes', 'array'],
            'conservar_fotos.*' => ['string'],
        ], [
            'lineas.required' => 'Agrega al menos una línea con lo que se cobra.',
            'lineas.*.descripcion.required' => 'Cada línea necesita una descripción.',
            'lineas.*.precio.required' => 'Cada línea necesita un precio (puede ser 0).',
            'lineas.*.cantidad.gt' => 'La cantidad de cada línea debe ser mayor que 0.',
        ], [
            'cliente_nombre' => 'nombre del cliente', 'cliente_telefono' => 'celular del cliente', 'titulo' => 'qué se cotiza',
            'descripcion' => 'descripción', 'medidas' => 'medidas', 'entrega_estimada' => 'fecha de entrega',
            'valida_hasta' => 'válida hasta', 'notas' => 'notas', 'garantia_meses' => 'garantía', 'fotos' => 'fotos', 'fotos.*' => 'foto',
        ]);

        $conservar = array_values(array_intersect((array) ($datos['conservar_fotos'] ?? []), $cotizacion?->fotos ?? []));
        if (count($conservar) + count($request->file('fotos', [])) > self::MAX_FOTOS) {
            throw ValidationException::withMessages(['fotos' => 'Puedes poner hasta '.self::MAX_FOTOS.' fotos por cotización.']);
        }
        $datos['conservar_fotos'] = $conservar;
        // Sin decirlo, la garantía de siempre: 12 meses (o la que ya tenía).
        $datos['garantia_meses'] = (int) ($datos['garantia_meses'] ?? $cotizacion?->garantia_meses ?? 12);
        $datos['lineas'] = array_map(fn ($l) => [
            'descripcion' => $l['descripcion'],
            'cantidad' => round((float) $l['cantidad'], 3),
            'precio' => (int) $l['precio'],
        ], $datos['lineas']);

        return $datos;
    }

    /**
     * Crea (con el siguiente número del negocio) o cambia una cotización.
     *
     * @param  array<string, mixed>  $datos  lo que devolvió validar()
     * @param  list<\Illuminate\Http\UploadedFile>  $fotosNuevas
     */
    public static function guardar(Negocio $negocio, User $quien, array $datos, array $fotosNuevas = [], ?Cotizacion $cotizacion = null): Cotizacion
    {
        if ($cotizacion && ! $cotizacion->editable()) {
            throw ValidationException::withMessages(['cotizacion' => 'Esta cotización ya tiene la respuesta del cliente: no se puede cambiar.']);
        }

        $anteriores = $cotizacion?->fotos ?? [];
        $fotos = $cotizacion ? $datos['conservar_fotos'] : [];
        foreach ($fotosNuevas as $foto) {
            $fotos[] = FotoOptimizada::guardar($foto, 'cotizaciones');
        }

        $cotizacion = DB::transaction(function () use ($negocio, $quien, $datos, $fotos, $cotizacion) {
            $c = $cotizacion ?? new Cotizacion;
            $c->fill(collect($datos)->only($c->getFillable())->all());
            $c->fotos = array_values($fotos);
            $c->total = self::total($datos['lineas']);
            if (! $c->exists) {
                // El consecutivo se toma con el negocio bloqueado: dos a la vez no repiten número.
                Negocio::whereKey($negocio->id)->lockForUpdate()->first();
                $c->negocio_id = $negocio->id;
                $c->creada_por = $quien->id;
                $c->numero = (int) Cotizacion::where('negocio_id', $negocio->id)->max('numero') + 1;
            }
            $c->save();

            return $c;
        });

        self::borrarFotos(array_diff($anteriores, $cotizacion->fotos ?? []));

        return $cotizacion;
    }

    /** @param  list<array{cantidad: float|int, precio: int}>  $lineas */
    public static function total(array $lineas): int
    {
        return (int) array_sum(array_map(fn ($l) => (int) round((float) $l['cantidad'] * (int) $l['precio']), $lineas));
    }

    /**
     * Cambia el estado: enviar (borrador → enviada), aprobar o rechazar (enviada,
     * aunque esté vencida: el cliente pudo aceptar tarde y el negocio decide)
     * o volver a borrador para corregirla.
     */
    public static function cambiarEstado(Cotizacion $cotizacion, string $accion, ?string $motivo = null): Cotizacion
    {
        $permitido = [
            'enviar' => ['borrador'],
            'aprobar' => ['enviada', 'borrador'],
            'rechazar' => ['enviada', 'borrador'],
            'borrador' => ['enviada'],
        ][$accion] ?? [];
        if (! in_array($cotizacion->estado, $permitido, true)) {
            throw ValidationException::withMessages(['cotizacion' => 'La cotización ya cambió de estado. Actualiza la lista.']);
        }
        if (in_array($accion, ['enviar', 'aprobar'], true) && ! $cotizacion->lineas) {
            throw ValidationException::withMessages(['cotizacion' => 'Agrega lo que se cobra (edita la cotización) antes de marcarla.']);
        }
        if ($accion === 'rechazar' && trim((string) $motivo) === '') {
            throw ValidationException::withMessages(['motivo_rechazo' => 'Escribe por qué no se hizo (el cliente no aceptó el precio, lo hizo con otro…).']);
        }

        $cotizacion->forceFill(match ($accion) {
            'enviar' => ['estado' => 'enviada', 'enviada_at' => now()],
            // Al aprobarla se vuelve un trabajo en curso (App\Gestion\Trabajos).
            'aprobar' => ['estado' => 'aprobada', 'aprobada_at' => now(), 'enviada_at' => $cotizacion->enviada_at ?? now(), 'trabajo_estado' => 'por_empezar'],
            'rechazar' => ['estado' => 'rechazada', 'rechazada_at' => now(), 'motivo_rechazo' => trim((string) $motivo)],
            'borrador' => ['estado' => 'borrador', 'enviada_at' => null],
        })->save();

        return $cotizacion;
    }

    /** Solo un borrador se borra, con sus fotos. */
    public static function eliminar(Cotizacion $cotizacion): void
    {
        if ($cotizacion->estado !== 'borrador') {
            throw ValidationException::withMessages(['cotizacion' => 'Solo se borra un borrador. Si el cliente no la quiso, márcala como rechazada.']);
        }
        $fotos = $cotizacion->fotos ?? [];
        $cotizacion->delete();
        self::borrarFotos($fotos);
    }

    /** @param  iterable<string>  $fotos */
    private static function borrarFotos(iterable $fotos): void
    {
        foreach ($fotos as $foto) {
            if (is_string($foto) && str_starts_with($foto, '/storage/')) {
                Storage::disk('public')->delete(substr($foto, strlen('/storage/')));
            }
        }
    }
}
