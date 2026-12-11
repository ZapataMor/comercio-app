<?php

namespace App\Gestion;

use App\Models\Cotizacion;
use App\Models\Negocio;
use App\Models\User;
use App\Models\VisitaMedida;
use App\Rules\Telefono;
use App\Support\AgendaCitas;
use App\Support\FotoOptimizada;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Reglas de las visitas para medir de «Pedidos a la medida».
 *
 * Ciclo: pendiente → hecha (con medidas, notas y fotos) | cancelada. Una
 * pendiente cuya hora ya pasó sale «sin marcar». Con lo medido se hace la
 * cotización (aCotizacion): nace en borrador con el cliente, las medidas y
 * las fotos, y solo falta ponerle precios.
 *
 * A quien va no se le cruza la visita con sus citas de la Agenda ni con otras
 * visitas suyas pendientes.
 */
final class Visitas
{
    public const PERMISO = 'medida.visitas';

    public const MAX_FOTOS = 8;

    /**
     * Valida los datos para agendar o cambiar una visita.
     *
     * @return array<string, mixed>
     */
    public static function validar(Request $request, Negocio $negocio, ?VisitaMedida $visita = null): array
    {
        $datos = $request->validate([
            'cliente_nombre' => ['required', 'string', 'max:150'],
            'cliente_telefono' => ['nullable', 'string', new Telefono],
            'direccion' => ['required', 'string', 'max:255'],
            'titulo' => ['required', 'string', 'max:150'],
            'fecha' => ['required', 'date_format:Y-m-d'],
            'hora' => ['required', 'date_format:H:i'],
            'duracion_minutos' => ['required', 'integer', Rule::in(array_keys(VisitaMedida::DURACIONES))],
            'trabajador_id' => ['nullable', 'integer', Rule::in(self::equipo($negocio)->pluck('id')->all())],
        ], [
            'trabajador_id.in' => 'Elige a alguien del equipo para que vaya.',
        ], [
            'cliente_nombre' => 'nombre del cliente', 'cliente_telefono' => 'celular del cliente', 'direccion' => 'dirección',
            'titulo' => 'qué hay que medir', 'fecha' => 'fecha', 'hora' => 'hora', 'duracion_minutos' => 'duración', 'trabajador_id' => 'quién va',
        ]);

        $datos['inicio'] = Carbon::createFromFormat('Y-m-d H:i', $datos['fecha'].' '.$datos['hora'])->startOfMinute();
        $cambioHora = ! $visita || ! $visita->inicio->equalTo($datos['inicio']);
        if ($cambioHora && $datos['inicio']->lt(today())) {
            throw ValidationException::withMessages(['fecha' => 'La visita no puede quedar en un día que ya pasó.']);
        }
        unset($datos['fecha'], $datos['hora']);

        return $datos;
    }

    /** Agenda una visita nueva o cambia una (si estaba cancelada, vuelve a quedar pendiente). */
    public static function agendar(Negocio $negocio, User $quien, array $datos, ?VisitaMedida $visita = null): VisitaMedida
    {
        if ($visita && $visita->estado === 'hecha') {
            throw ValidationException::withMessages(['visita' => 'Esta visita ya se hizo: si hay que volver, agenda otra.']);
        }

        return DB::transaction(function () use ($negocio, $quien, $datos, $visita) {
            $v = $visita ?? new VisitaMedida;
            $v->fill($datos);
            $fin = $v->inicio->copy()->addMinutes((int) $v->duracion_minutos);
            if ($v->trabajador_id) {
                self::validarLibre((int) $v->trabajador_id, $v->inicio, $fin, $v->id);
            }
            if ($v->estado === 'cancelada') {
                $v->forceFill(['estado' => 'pendiente', 'cancelada_at' => null, 'motivo_cancelacion' => null]);
            }
            if (! $v->exists) {
                // El consecutivo se toma con el negocio bloqueado: dos a la vez no repiten número.
                Negocio::whereKey($negocio->id)->lockForUpdate()->first();
                $v->negocio_id = $negocio->id;
                $v->creada_por = $quien->id;
                $v->numero = (int) VisitaMedida::where('negocio_id', $negocio->id)->max('numero') + 1;
            }
            $v->save();

            return $v;
        });
    }

    /**
     * Anota lo medido y la deja hecha (o corrige lo anotado en una ya hecha).
     *
     * @param  list<\Illuminate\Http\UploadedFile>  $fotosNuevas
     * @param  list<string>  $conservar
     */
    public static function anotar(VisitaMedida $visita, array $datos, array $fotosNuevas = [], array $conservar = []): VisitaMedida
    {
        if ($visita->estado === 'cancelada') {
            throw ValidationException::withMessages(['visita' => 'La visita está cancelada. Reagéndala si al final se hizo.']);
        }
        $anteriores = $visita->fotos ?? [];
        $fotos = array_values(array_intersect($conservar, $anteriores));
        if (count($fotos) + count($fotosNuevas) > self::MAX_FOTOS) {
            throw ValidationException::withMessages(['fotos' => 'Puedes poner hasta '.self::MAX_FOTOS.' fotos por visita.']);
        }
        if (trim((string) ($datos['medidas'] ?? '')) === '' && trim((string) ($datos['notas'] ?? '')) === '' && ! $fotos && ! $fotosNuevas) {
            throw ValidationException::withMessages(['medidas' => 'Anota las medidas, una nota o al menos una foto de lo que se midió.']);
        }
        foreach ($fotosNuevas as $foto) {
            $fotos[] = FotoOptimizada::guardar($foto, 'visitas');
        }

        $visita->forceFill([
            'medidas' => trim((string) ($datos['medidas'] ?? '')) ?: null,
            'notas' => trim((string) ($datos['notas'] ?? '')) ?: null,
            'fotos' => $fotos,
            'estado' => 'hecha',
            'hecha_at' => $visita->hecha_at ?? now(),
        ])->save();
        self::borrarFotos(array_diff($anteriores, $fotos));

        return $visita;
    }

    public static function cancelar(VisitaMedida $visita, ?string $motivo): VisitaMedida
    {
        if ($visita->estado !== 'pendiente') {
            throw ValidationException::withMessages(['visita' => 'Solo se cancela una visita pendiente.']);
        }
        $visita->forceFill(['estado' => 'cancelada', 'cancelada_at' => now(), 'motivo_cancelacion' => trim((string) $motivo) ?: null])->save();

        return $visita;
    }

    /** Una hecha por error vuelve a pendiente (si todavía no tiene cotización). */
    public static function reabrir(VisitaMedida $visita): VisitaMedida
    {
        if ($visita->estado !== 'hecha' || $visita->cotizacion_id) {
            throw ValidationException::withMessages(['visita' => $visita->cotizacion_id ? 'Ya se cotizó con esta visita: no vuelve a pendiente.' : 'La visita ya cambió. Actualiza la lista.']);
        }
        $visita->forceFill(['estado' => 'pendiente', 'hecha_at' => null])->save();

        return $visita;
    }

    /**
     * Hace la cotización con lo medido: borrador con el cliente, lo que se
     * mide, las medidas, las notas y una copia de las fotos. Solo falta
     * ponerle lo que se cobra.
     */
    public static function aCotizacion(Negocio $negocio, User $quien, VisitaMedida $visita): Cotizacion
    {
        return DB::transaction(function () use ($negocio, $quien, $visita) {
            $visita = VisitaMedida::whereKey($visita->id)->lockForUpdate()->firstOrFail();
            if ($visita->estado !== 'hecha') {
                throw ValidationException::withMessages(['visita' => 'Primero anota las medidas de la visita.']);
            }
            if ($visita->cotizacion_id) {
                throw ValidationException::withMessages(['visita' => 'Ya se hizo la cotización de esta visita.']);
            }

            $cotizacion = Cotizaciones::guardar($negocio, $quien, [
                'cliente_nombre' => $visita->cliente_nombre,
                'cliente_telefono' => $visita->cliente_telefono,
                'titulo' => $visita->titulo,
                'medidas' => $visita->medidas,
                'descripcion' => $visita->notas,
                'lineas' => [],
                'valida_hasta' => today()->addDays(15)->format('Y-m-d'),
            ]);
            // Copia propia de las fotos: borrar una no deja a la otra sin ellas.
            $cotizacion->forceFill(['fotos' => array_values(array_filter(array_map(self::copiarFoto(...), $visita->fotos ?? [])))])->save();
            $visita->forceFill(['cotizacion_id' => $cotizacion->id])->save();

            return $cotizacion;
        });
    }

    /** Quienes pueden ir a medir: el equipo activo del negocio. */
    public static function equipo(Negocio $negocio)
    {
        return $negocio->miembrosActivos()->whereNull('users.suspendido_at')->orderBy('name')->get(['users.id', 'name', 'apellidos']);
    }

    /** Que no se le cruce con una cita de la Agenda ni con otra visita suya. */
    private static function validarLibre(int $trabajador, Carbon $inicio, Carbon $fin, ?int $excepto): void
    {
        $cita = AgendaCitas::ocupadas($trabajador)->where('inicio', '<', $fin)->where('fin', '>', $inicio)->lockForUpdate()->first(['inicio']);
        if ($cita) {
            throw ValidationException::withMessages(['hora' => 'Quien va ya tiene una cita en la Agenda a las '.$cita->inicio->format('g:i a').'. Elige otra hora u otra persona.']);
        }
        $otra = VisitaMedida::where('trabajador_id', $trabajador)->cruzanCon($inicio, $fin)
            ->when($excepto, fn ($q) => $q->whereKeyNot($excepto))->lockForUpdate()->first();
        if ($otra) {
            throw ValidationException::withMessages(['hora' => 'Quien va ya tiene la visita '.$otra->codigo().' a las '.$otra->inicio->format('g:i a').'. Elige otra hora u otra persona.']);
        }
    }

    private static function copiarFoto(string $foto): ?string
    {
        if (! str_starts_with($foto, '/storage/')) {
            return null;
        }
        $origen = substr($foto, strlen('/storage/'));
        $destino = 'cotizaciones/'.Str::random(40).'.'.pathinfo($origen, PATHINFO_EXTENSION);
        if (! Storage::disk('public')->exists($origen) || ! Storage::disk('public')->copy($origen, $destino)) {
            return null;
        }

        return '/storage/'.$destino;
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
