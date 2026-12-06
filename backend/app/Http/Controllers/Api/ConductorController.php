<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Conductor;
use App\Models\User;
use App\Models\Viaje;
use App\Models\ViajeOferta;
use App\Support\TarifaViaje;
use App\Support\TiempoEntrega;
use App\Support\UbicacionDomiciliario;
use App\Support\Viajes;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Transporte, lado del CONDUCTOR: registrar su vehículo, ponerse «en línea»,
 * ver las solicitudes cercanas, aceptar el precio del pasajero u ofrecer
 * otro, y llevar el viaje: «Ya llegué» → «Empezar viaje» → «Terminar».
 *
 * Cualquier persona con cuenta puede ser conductor (y sigue siendo cliente).
 * Lo que cobra es todo suyo: Vitrina no cobra comisión.
 */
class ConductorController extends Controller
{
    /** Mi perfil de conductor (null si no lo soy), cómo me ha ido y el viaje que llevo. */
    public function show(Request $request): JsonResponse
    {
        $yo = $request->user();

        return response()->json($this->estado($yo));
    }

    /** Registrarme como conductor o cambiar mi vehículo. */
    public function guardar(Request $request): JsonResponse
    {
        $yo = $request->user();
        foreach (['marca', 'color', 'placa'] as $campo) {
            if (is_string($request->input($campo))) {
                $request->merge([$campo => trim(preg_replace('/\s+/', ' ', $request->input($campo)))]);
            }
        }
        if (is_string($request->input('placa'))) {
            $request->merge(['placa' => strtoupper(str_replace([' ', '-'], '', $request->input('placa')))]);
        }
        $datos = $request->validate([
            'vehiculo' => ['required', Rule::in(Conductor::VEHICULOS)],
            'marca' => ['required', 'string', 'min:2', 'max:60'],
            'color' => ['required', 'string', 'min:3', 'max:30', 'regex:/\A[\p{L} ]+\z/u'],
            // Placas de Colombia: ABC123 (carro), ABC12D (moto) o parecidas.
            'placa' => ['required', 'string', 'regex:/\A[A-Z]{3}[0-9]{2}[0-9A-Z]\z/'],
        ], [
            'marca.required' => 'Escribe la marca y la referencia (ej.: AKT 125, Chevrolet Spark).',
            'color.required' => 'Escribe el color del vehículo.',
            'color.regex' => 'El color solo lleva letras (ej.: rojo, gris plata).',
            'placa.required' => 'Escribe la placa.',
            'placa.regex' => 'Revisa la placa: tres letras y tres números o letras (ej.: ABC123 o ABC12D).',
        ]);
        abort_if(blank($yo->telefono), 422, 'Agrega tu celular en Mi información: el pasajero lo usa para llamarte.');

        $conductor = $yo->conductor()->first();
        if ($conductor && $conductor->vehiculo !== $datos['vehiculo'] && Viajes::conduciendo($yo)) {
            abort(409, 'Termina el viaje que llevas antes de cambiar de vehículo.');
        }
        $nuevo = ! $conductor;
        $conductor = $yo->conductor()->updateOrCreate([], $datos);
        if ($nuevo) {
            // Recién registrado queda en línea: puede empezar de una.
            $conductor->update(['en_linea' => true]);
        }

        return response()->json($this->estado($yo->fresh()) + [
            'message' => $nuevo ? '¡Listo! Ya puedes recibir solicitudes de viaje.' : 'Guardamos los datos de tu vehículo.',
        ], $nuevo ? 201 : 200);
    }

    /** Dejar de ser conductor (sin viajes en curso). */
    public function destroy(Request $request): JsonResponse
    {
        $yo = $request->user();
        abort_if(Viajes::conduciendo($yo) !== null, 409, 'Tienes un viaje en curso. Termínalo antes de dejar de ser conductor.');
        DB::transaction(function () use ($yo) {
            ViajeOferta::where('conductor_id', $yo->id)->where('estado', 'pendiente')->update(['estado' => 'retirada']);
            $yo->conductor()->delete();
        });
        $yo->unsetRelation('conductor');
        if (! UbicacionDomiciliario::debeCompartir($yo)) {
            UbicacionDomiciliario::borrar($yo);
        }

        return response()->json($this->estado($yo) + ['message' => 'Ya no eres conductor. Sigues siendo cliente.']);
    }

    /** Ponerme en línea (me llegan solicitudes) o salir. */
    public function enLinea(Request $request): JsonResponse
    {
        $yo = $request->user();
        $datos = $request->validate(['en_linea' => ['required', 'boolean']]);
        $conductor = $this->perfil($yo);
        abort_if($datos['en_linea'] && $yo->suspendido_at, 403, 'Tu cuenta está suspendida.');
        $conductor->update(['en_linea' => $datos['en_linea']]);
        if (! $datos['en_linea']) {
            // Fuera de línea, mis ofertas sin responder ya no valen.
            ViajeOferta::where('conductor_id', $yo->id)->where('estado', 'pendiente')->update(['estado' => 'retirada']);
            if (! UbicacionDomiciliario::debeCompartir($yo)) {
                UbicacionDomiciliario::borrar($yo);
            }
        }

        return response()->json($this->estado($yo->fresh()) + [
            'message' => $datos['en_linea'] ? 'Estás en línea: te avisamos de las solicitudes cercanas.' : 'Saliste de línea: ya no te llegan solicitudes.',
        ]);
    }

    /**
     * Solicitudes que puedo tomar: de mi tipo de vehículo, cerca de donde
     * estoy, la más cercana primero, con mi oferta si ya respondí.
     */
    public function solicitudes(Request $request): JsonResponse
    {
        $yo = $request->user();
        $conductor = $this->perfil($yo);
        $posicion = UbicacionDomiciliario::de($yo);
        if (! $conductor->en_linea || $yo->suspendido_at || Viajes::conduciendo($yo)) {
            return response()->json(['solicitudes' => []] + $this->estado($yo));
        }

        $radio = (float) config('viajes.radio_km');
        $viajes = Viaje::query()->buscando()->where('vehiculo', $conductor->vehiculo)
            ->where('pasajero_id', '!=', $yo->id)
            ->whereHas('pasajero', fn ($q) => $q->whereNull('suspendido_at')->whereNull('eliminado_at'))
            // Si el pasajero ya me dijo que no, no la vuelvo a ver.
            ->whereDoesntHave('ofertas', fn ($q) => $q->where('conductor_id', $yo->id)->where('estado', 'rechazada'))
            ->with('pasajero')->latest('id')->limit(50)->get();

        $ofertas = ViajeOferta::where('conductor_id', $yo->id)->whereIn('viaje_id', $viajes->pluck('id'))->get()->keyBy('viaje_id');
        $lista = $viajes
            ->map(fn (Viaje $v) => [$v, $posicion ? TiempoEntrega::km($posicion['lat'], $posicion['lng'], $v->origen_lat, $v->origen_lng) : null])
            ->filter(fn ($par) => $par[1] === null || $par[1] <= $radio)
            ->sortBy(fn ($par) => $par[1] ?? 0)
            ->map(fn ($par) => Viajes::payload($par[0], $yo, $ofertas->get($par[0]->id), $par[1]))
            ->values();

        return response()->json(['solicitudes' => $lista] + $this->estado($yo));
    }

    /**
     * Responder una solicitud: aceptar el precio del pasajero (el mismo) o
     * proponer uno mayor, y en cuántos minutos llego. Se puede cambiar
     * mientras el pasajero no elija.
     */
    public function ofertar(Request $request, int $id): JsonResponse
    {
        $yo = $request->user();
        $conductor = $this->perfil($yo);
        $datos = $request->validate([
            'precio' => ['required', 'integer', 'min:1'],
            'minutos' => ['required', 'integer', 'between:1,60'],
        ], ['minutos.required' => 'Elige en cuántos minutos llegas.']);

        [$viaje, $nueva] = DB::transaction(function () use ($yo, $conductor, $id, $datos) {
            abort_unless($conductor->en_linea, 409, 'Ponte en línea para responder solicitudes.');
            abort_if($yo->suspendido_at, 403, 'Tu cuenta está suspendida.');
            abort_if(Viajes::conduciendo($yo) !== null, 409, 'Ya llevas un viaje: termínalo para tomar otro.');
            $viaje = Viaje::lockForUpdate()->findOrFail($id);
            abort_if($viaje->pasajero_id === $yo->id, 422, 'Es tu propia solicitud.');
            abort_unless($viaje->buscando() && ! $viaje->vencido(), 409, 'El pasajero ya eligió conductor o canceló.');
            abort_unless($viaje->vehiculo === $conductor->vehiculo, 422, 'Esta solicitud es para otro tipo de vehículo.');
            if ($datos['precio'] < $viaje->precio_ofrecido) {
                throw ValidationException::withMessages(['precio' => ['No puedes ofrecer menos de lo que ofrece el pasajero ('.Viajes::pesos($viaje->precio_ofrecido).').']]);
            }
            if ($datos['precio'] > max($viaje->precio_ofrecido * 2, TarifaViaje::ofertaMaxima($viaje->precio_sugerido) / 2)) {
                throw ValidationException::withMessages(['precio' => ['Ese precio es demasiado alto para este viaje.']]);
            }

            $existente = $viaje->ofertas()->where('conductor_id', $yo->id)->first();
            abort_if($existente && $existente->estado === 'rechazada', 409, 'El pasajero ya rechazó tu oferta.');
            $oferta = $viaje->ofertas()->updateOrCreate(['conductor_id' => $yo->id], [
                'precio' => $datos['precio'],
                'minutos' => $datos['minutos'],
                'estado' => 'pendiente',
            ]);

            return [$viaje, $oferta->wasRecentlyCreated || $existente?->estado !== 'pendiente'];
        });

        $iguala = (int) $datos['precio'] === $viaje->precio_ofrecido;
        Viajes::avisar(
            $viaje->pasajero,
            $viaje,
            $nueva ? ($iguala ? $yo->name.' acepta tu precio 🙌' : 'Nueva oferta de '.$yo->name) : $yo->name.' cambió su oferta',
            Viajes::pesos((int) $datos['precio']).' · llega en '.$datos['minutos'].' min. Ábrela para elegir.',
        );

        return response()->json(['viaje' => Viajes::payload($viaje->fresh(), $yo, $viaje->ofertas()->where('conductor_id', $yo->id)->first())]);
    }

    /** Retirar mi oferta antes de que el pasajero elija. */
    public function retirarOferta(Request $request, int $id): JsonResponse
    {
        $yo = $request->user();
        $this->perfil($yo);
        ViajeOferta::where('viaje_id', $id)->where('conductor_id', $yo->id)->where('estado', 'pendiente')->update(['estado' => 'retirada']);

        return response()->json(['message' => 'Retiraste tu oferta.']);
    }

    /** Llegué al punto de recogida: el pasajero recibe el aviso. */
    public function llegue(Request $request, int $id): JsonResponse
    {
        $viaje = $this->avanzar($request, $id, ['aceptado'], ['estado' => 'en_sitio', 'en_sitio_at' => now()]);
        Viajes::avisar($viaje->pasajero, $viaje, 'Tu conductor llegó 📍', 'Sal al punto de recogida: '.$viaje->conductor->conductor?->descripcion().'.');

        return response()->json(['viaje' => Viajes::payload($viaje, $request->user())]);
    }

    /** El pasajero se subió. */
    public function iniciar(Request $request, int $id): JsonResponse
    {
        $viaje = $this->avanzar($request, $id, ['aceptado', 'en_sitio'], ['estado' => 'en_curso', 'inicio_at' => now()]);

        return response()->json(['viaje' => Viajes::payload($viaje, $request->user())]);
    }

    /** Llegamos: el pasajero paga lo acordado y los dos se califican. */
    public function terminar(Request $request, int $id): JsonResponse
    {
        $viaje = $this->avanzar($request, $id, ['en_curso'], ['estado' => 'terminado', 'terminado_at' => now()]);
        Viajes::avisar($viaje->pasajero, $viaje, 'Llegaste a tu destino ✅', 'Págale '.Viajes::pesos($viaje->precio_final).' al conductor y califica cómo te fue.');

        return response()->json(['viaje' => Viajes::payload($viaje, $request->user())]);
    }

    /**
     * Mi posición (GPS), para el mapa del pasajero y para ver solicitudes
     * cercanas. Sirve igual al domiciliario: es la misma posición. Responde
     * `compartir: false` cuando ya no hace falta enviarla.
     */
    public function ubicacion(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'lat' => ['required', 'numeric', 'between:-90,90'],
            'lng' => ['required', 'numeric', 'between:-180,180'],
        ]);
        $yo = $request->user();
        if (! UbicacionDomiciliario::debeCompartir($yo)) {
            UbicacionDomiciliario::borrar($yo);

            return response()->json(['compartir' => false]);
        }
        UbicacionDomiciliario::guardar($yo, (float) $datos['lat'], (float) $datos['lng']);

        return response()->json(['compartir' => true]);
    }

    private function avanzar(Request $request, int $id, array $desde, array $cambios): Viaje
    {
        $yo = $request->user();

        return DB::transaction(function () use ($yo, $id, $desde, $cambios) {
            $viaje = Viaje::where('conductor_id', $yo->id)->lockForUpdate()->findOrFail($id);
            abort_unless(in_array($viaje->estado, $desde, true), 409, match ($viaje->estado) {
                'cancelado' => 'El pasajero canceló este viaje.',
                'terminado' => 'Este viaje ya terminó.',
                default => 'Actualiza la pantalla: el viaje cambió.',
            });
            $viaje->update($cambios);

            return $viaje->fresh(['pasajero', 'conductor.conductor']);
        });
    }

    private function perfil(User $yo): Conductor
    {
        $conductor = $yo->conductor()->first();
        abort_unless($conductor, 403, 'Primero registra tu vehículo para ser conductor.');

        return $conductor;
    }

    /** Lo que la pantalla del conductor necesita saber siempre. */
    private function estado(User $yo): array
    {
        $c = $yo->conductor()->first();
        if (! $c) {
            return ['conductor' => null, 'viaje_actual' => null, 'compartir_ubicacion' => UbicacionDomiciliario::debeCompartir($yo)];
        }
        $actual = Viajes::conduciendo($yo);
        $hoy = Viaje::where('conductor_id', $yo->id)->where('estado', 'terminado')->where('terminado_at', '>=', today());
        $stats = Viajes::estadisticas([$yo->id], 'conductor')[$yo->id] ?? null;

        return [
            'conductor' => [
                'vehiculo' => $c->vehiculo,
                'marca' => $c->marca,
                'color' => $c->color,
                'placa' => $c->placa,
                'en_linea' => $c->en_linea,
                'estrellas' => $stats['estrellas'] ?? null,
                'viajes' => $stats['viajes'] ?? 0,
                'hoy' => ['viajes' => (clone $hoy)->count(), 'ganado' => (int) (clone $hoy)->sum('precio_final')],
            ],
            'viaje_actual' => $actual ? Viajes::payload($actual, $yo) : null,
            'compartir_ubicacion' => UbicacionDomiciliario::debeCompartir($yo),
        ];
    }
}
