<?php

namespace App\Gestion;

use App\Models\Cotizacion;
use App\Models\Negocio;
use App\Models\ReclamoGarantia;
use App\Models\User;
use App\Support\FotoOptimizada;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Reglas de los reclamos de garantía de «Pedidos a la medida».
 *
 * Solo se reclama un trabajo entregado. Al registrarlo se anota si todavía
 * estaba en garantía (fuera de ella se puede atender igual, cobrándolo).
 * Ciclo: recibido → en_revision → resuelto | no_procede (las dos con la
 * respuesta: qué se hizo o por qué no aplica). Uno cerrado se puede reabrir
 * si el problema volvió.
 */
final class Garantias
{
    public const PERMISO = 'medida.garantias';

    public const MAX_FOTOS = 6;

    /**
     * Valida el reclamo (nuevo: con el trabajo; cambiar: sin él).
     *
     * @return array<string, mixed>
     */
    public static function validar(Request $request, Negocio $negocio, bool $nuevo): array
    {
        $datos = $request->validate([
            'cotizacion_id' => [$nuevo ? 'required' : 'prohibited', 'integer', Rule::exists('cotizaciones', 'id')->where('negocio_id', $negocio->id)->where('trabajo_estado', 'entregado')],
            'problema' => ['required', 'string', 'max:150'],
            'detalle' => ['nullable', 'string', 'max:2000'],
            'reportado_el' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'revision_fecha' => ['nullable', 'date_format:Y-m-d', 'required_with:revision_hora'],
            'revision_hora' => ['nullable', 'date_format:H:i'],
            'atiende_id' => ['nullable', 'integer', Rule::in(Visitas::equipo($negocio)->pluck('id')->all())],
            'fotos' => ['sometimes', 'array', 'max:'.self::MAX_FOTOS],
            'fotos.*' => ['image', 'max:8192'],
            'conservar_fotos' => ['sometimes', 'array'],
            'conservar_fotos.*' => ['string'],
        ], [
            'cotizacion_id.required' => 'Elige el trabajo entregado del que reclama el cliente.',
            'cotizacion_id.exists' => 'Solo se reclama un trabajo ya entregado.',
            'reportado_el.before_or_equal' => 'La fecha del reclamo no puede ser más adelante que hoy.',
            'atiende_id.in' => 'Elige a alguien del equipo.',
        ], [
            'problema' => 'qué falla', 'detalle' => 'detalle', 'reportado_el' => 'cuándo avisó', 'revision_fecha' => 'día de la revisión',
            'revision_hora' => 'hora de la revisión', 'atiende_id' => 'quién lo atiende', 'fotos' => 'fotos', 'fotos.*' => 'foto',
        ]);
        $datos['revision_at'] = ! empty($datos['revision_fecha'])
            ? Carbon::createFromFormat('Y-m-d H:i', $datos['revision_fecha'].' '.($datos['revision_hora'] ?? '09:00'))->startOfMinute()
            : null;
        unset($datos['revision_fecha'], $datos['revision_hora']);

        return $datos;
    }

    /** @param  list<\Illuminate\Http\UploadedFile>  $fotos */
    public static function registrar(Negocio $negocio, User $quien, Cotizacion $trabajo, array $datos, array $fotos = []): ReclamoGarantia
    {
        if ($trabajo->negocio_id !== $negocio->id || $trabajo->trabajo_estado !== 'entregado') {
            throw ValidationException::withMessages(['cotizacion_id' => 'Solo se reclama un trabajo ya entregado.']);
        }
        $guardadas = array_map(fn ($f) => FotoOptimizada::guardar($f, 'garantias'), $fotos);

        return DB::transaction(function () use ($negocio, $quien, $trabajo, $datos, $guardadas) {
            $r = new ReclamoGarantia($datos);
            Negocio::whereKey($negocio->id)->lockForUpdate()->first();
            $r->forceFill([
                'negocio_id' => $negocio->id,
                'cotizacion_id' => $trabajo->id,
                'numero' => (int) ReclamoGarantia::where('negocio_id', $negocio->id)->max('numero') + 1,
                'creado_por' => $quien->id,
                'fotos' => $guardadas,
                'en_garantia' => $trabajo->enGarantia($r->reportado_el),
            ])->save();

            return $r;
        });
    }

    /**
     * Cambia los datos de un reclamo abierto (lo que falla, la revisión, quién lo atiende, fotos).
     *
     * @param  list<\Illuminate\Http\UploadedFile>  $fotosNuevas
     * @param  list<string>  $conservar
     */
    public static function cambiar(ReclamoGarantia $reclamo, array $datos, array $fotosNuevas = [], array $conservar = []): ReclamoGarantia
    {
        if (! $reclamo->abierto()) {
            throw ValidationException::withMessages(['reclamo' => 'El reclamo ya está cerrado. Reábrelo si el problema volvió.']);
        }
        $anteriores = $reclamo->fotos ?? [];
        $fotos = array_values(array_intersect($conservar, $anteriores));
        if (count($fotos) + count($fotosNuevas) > self::MAX_FOTOS) {
            throw ValidationException::withMessages(['fotos' => 'Puedes poner hasta '.self::MAX_FOTOS.' fotos por reclamo.']);
        }
        foreach ($fotosNuevas as $foto) {
            $fotos[] = FotoOptimizada::guardar($foto, 'garantias');
        }
        unset($datos['cotizacion_id'], $datos['fotos'], $datos['conservar_fotos']);
        $reclamo->fill($datos);
        $reclamo->forceFill(['fotos' => $fotos, 'en_garantia' => $reclamo->trabajo->enGarantia($reclamo->reportado_el)])->save();
        self::borrarFotos(array_diff($anteriores, $fotos));

        return $reclamo;
    }

    /** revisar, resolver, no_procede (estas dos con respuesta) o reabrir. */
    public static function mover(ReclamoGarantia $reclamo, string $accion, ?string $respuesta = null): ReclamoGarantia
    {
        $permitido = [
            'revisar' => ['recibido'],
            'resolver' => ReclamoGarantia::ABIERTOS,
            'no_procede' => ReclamoGarantia::ABIERTOS,
            'reabrir' => ['resuelto', 'no_procede'],
        ][$accion] ?? [];
        if (! in_array($reclamo->estado, $permitido, true)) {
            throw ValidationException::withMessages(['reclamo' => 'El reclamo ya cambió de estado. Actualiza la lista.']);
        }
        $respuesta = trim((string) $respuesta);
        if (in_array($accion, ['resolver', 'no_procede'], true) && $respuesta === '') {
            throw ValidationException::withMessages(['respuesta' => $accion === 'resolver'
                ? 'Anota qué se hizo para resolverlo (se cambió la bisagra, se repintó…).'
                : 'Anota por qué no procede (golpe, mal uso, ya no estaba en garantía…).']);
        }

        $reclamo->forceFill(match ($accion) {
            'revisar' => ['estado' => 'en_revision'],
            'resolver' => ['estado' => 'resuelto', 'respuesta' => $respuesta, 'cerrado_at' => now()],
            'no_procede' => ['estado' => 'no_procede', 'respuesta' => $respuesta, 'cerrado_at' => now()],
            default => ['estado' => 'en_revision', 'cerrado_at' => null],
        })->save();

        return $reclamo;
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
