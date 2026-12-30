<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Conductor;
use App\Models\Salida;
use App\Models\User;
use App\Models\Viaje;
use App\Models\ViajeOferta;
use App\Support\AprobacionConductores;
use App\Support\FotoOptimizada;
use App\Support\GananciasConductor;
use App\Support\Salidas;
use App\Support\TarifaViaje;
use App\Support\TiempoEntrega;
use App\Support\UbicacionDomiciliario;
use App\Support\Viajes;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Transporte, lado del CONDUCTOR: registrar su vehículo, ponerse «en línea»,
 * ver las solicitudes cercanas, aceptar el precio del pasajero u ofrecer
 * otro, y llevar el viaje: «Ya llegué» → «Empezar viaje» → «Terminar».
 *
 * Cualquier persona con cuenta puede pedir ser conductor (y sigue siendo
 * cliente); trabaja cuando el administrador lo aprueba.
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

    /**
     * Registrarme como conductor o cambiar mis datos: mi foto, la del vehículo
     * y mis documentos (licencia, SOAT y técnico-mecánica, con su fecha). El
     * administrador los revisa antes de que pueda trabajar. Si ya estoy
     * aprobado y solo renuevo un documento, sigo trabajando mientras lo mira.
     */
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
        $conductor = $yo->conductor()->first();
        $tiene = fn (string $foto) => (bool) $conductor?->{'foto_'.$foto};
        $nueva = $request->boolean('tecnomecanica_nueva');
        $fecha = fn (string $hasta) => ['date_format:Y-m-d', 'after_or_equal:today', 'before:'.$hasta];
        $foto = fn (string $doc, bool $obligatoria = true) => [$obligatoria && ! $tiene($doc) ? 'required' : 'sometimes', 'image', 'mimes:jpg,jpeg,png,webp', 'max:10240'];
        $datos = $request->validate([
            'vehiculo' => ['required', Rule::in(Conductor::VEHICULOS)],
            'marca' => ['required', 'string', 'min:2', 'max:60'],
            'color' => ['required', 'string', 'min:3', 'max:30', 'regex:/\A[\p{L} ]+\z/u'],
            // Placas de Colombia: ABC123 (carro), ABC12D (moto); los motocarros, 123ABC.
            'placa' => ['required', 'string', $request->input('vehiculo') === 'motocarro'
                ? 'regex:/\A([0-9]{3}[A-Z]{3}|[A-Z]{3}[0-9]{2}[0-9A-Z])\z/'
                : 'regex:/\A[A-Z]{3}[0-9]{2}[0-9A-Z]\z/'],
            'foto_persona' => [$conductor?->foto_persona ? 'sometimes' : 'required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:10240'],
            'foto_vehiculo' => [$conductor?->foto_vehiculo ? 'sometimes' : 'required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:10240'],
            // La licencia dura hasta 10 años; el SOAT y la técnico-mecánica, uno.
            'foto_licencia' => $foto('licencia'),
            'licencia_vence' => ['required', ...$fecha(today()->addYears(11)->toDateString())],
            'foto_soat' => $foto('soat'),
            'soat_vence' => ['required', ...$fecha(today()->addMonths(13)->toDateString())],
            'tecnomecanica_nueva' => ['sometimes', 'boolean'],
            'foto_tecnomecanica' => $foto('tecnomecanica', ! $nueva),
            'tecnomecanica_vence' => [$nueva ? 'nullable' : 'required', ...$fecha(today()->addMonths(13)->toDateString())],
        ], [
            'foto_licencia.required' => 'Falta la foto de tu licencia de conducción.',
            'foto_soat.required' => 'Falta la foto del SOAT del vehículo.',
            'foto_tecnomecanica.required' => 'Falta la foto de la revisión técnico-mecánica (o marca que el vehículo es nuevo).',
            'licencia_vence.required' => 'Escribe hasta cuándo vale tu licencia.',
            'soat_vence.required' => 'Escribe hasta cuándo vale el SOAT.',
            'tecnomecanica_vence.required' => 'Escribe hasta cuándo vale la técnico-mecánica.',
            '*_vence.date_format' => 'Revisa la fecha: día, mes y año.',
            'licencia_vence.after_or_equal' => 'Tu licencia ya venció: renuévala para poder llevar pasajeros.',
            'soat_vence.after_or_equal' => 'El SOAT ya venció: renuévalo para poder llevar pasajeros.',
            'tecnomecanica_vence.after_or_equal' => 'La técnico-mecánica ya venció: renuévala para poder llevar pasajeros.',
            '*_vence.before' => 'Revisa el año de la fecha: parece mal escrito.',
            'foto_licencia.max' => 'La foto de la licencia puede pesar hasta 10 MB.',
            'foto_soat.max' => 'La foto del SOAT puede pesar hasta 10 MB.',
            'foto_tecnomecanica.max' => 'La foto de la técnico-mecánica puede pesar hasta 10 MB.',
            'marca.required' => 'Escribe la marca y la referencia (ej.: AKT 125, Chevrolet Spark).',
            'color.required' => 'Escribe el color del vehículo.',
            'color.regex' => 'El color solo lleva letras (ej.: rojo, gris plata).',
            'placa.required' => 'Escribe la placa.',
            'placa.regex' => 'Revisa la placa (ej.: carro ABC123, moto ABC12D, motocarro 123ABC).',
            'foto_persona.required' => 'Falta tu foto: el pasajero la usa para reconocerte.',
            'foto_vehiculo.required' => 'Falta la foto del vehículo, con la placa a la vista.',
            'foto_persona.max' => 'Tu foto puede pesar hasta 10 MB.',
            'foto_vehiculo.max' => 'La foto del vehículo puede pesar hasta 10 MB.',
        ]);
        abort_if(blank($yo->telefono), 422, 'Agrega tu celular en Mi información: el pasajero lo usa para llamarte.');
        abort_if(blank($yo->name) || blank($yo->apellidos), 422, 'Completa tu nombre y tus apellidos en Mi información: el pasajero los ve.');
        $vehiculo = collect($datos)->only(['vehiculo', 'marca', 'color', 'placa'])->all();

        $nuevo = ! $conductor;
        $conductor ??= $yo->conductor()->make();
        $conductor->fill($vehiculo);
        $subidas = array_values(array_filter(Conductor::FOTOS, fn (string $tipo) => $request->hasFile('foto_'.$tipo)));
        // La cara, el vehículo o la placa (o corrige lo que le pidieron): se revisa todo otra vez.
        $cambioVehiculo = $conductor->isDirty() || array_intersect($subidas, ['persona', 'vehiculo']) !== [];
        $conductor->forceFill([
            'licencia_vence' => $datos['licencia_vence'],
            'soat_vence' => $datos['soat_vence'],
            'tecnomecanica_vence' => $nueva ? null : $datos['tecnomecanica_vence'],
            'tecnomecanica_nueva' => $nueva,
        ]);
        $cambioDocumentos = $conductor->isDirty(['licencia_vence', 'soat_vence', 'tecnomecanica_vence', 'tecnomecanica_nueva'])
            || array_intersect($subidas, array_keys(Conductor::DOCUMENTOS)) !== [];
        // Ya aprobado y solo renueva documentos: sigue trabajando y el administrador los mira.
        $renueva = ! $nuevo && $conductor->aprobado() && ! $cambioVehiculo && $cambioDocumentos;
        $revisar = ! $renueva && ($nuevo || $cambioVehiculo || $cambioDocumentos || $conductor->rechazado_at !== null);
        abort_if($revisar && ! $nuevo && Viajes::conduciendo($yo) !== null, 409, 'Termina el viaje que llevas antes de cambiar tus datos.');
        // Quien apartó cupos espera ese vehículo.
        abort_if(! $nuevo && $conductor->isDirty(['vehiculo', 'placa']) && Salida::where('conductor_id', $yo->id)->whereIn('estado', Salida::ACTIVAS)->exists(),
            409, 'Tienes viajes programados con este vehículo: cancélalos o termínalos antes de cambiarlo.');
        if ($renueva) {
            // Una fecha nueva con la foto vieja no se puede revisar.
            foreach (Conductor::DOCUMENTOS as $doc => $nombre) {
                abort_if($conductor->isDirty($doc.'_vence') && $conductor->{$doc.'_vence'} !== null && ! in_array($doc, $subidas, true), 422,
                    "Sube también la foto de tu {$nombre} nuevo: con ella revisamos la fecha.");
            }
        }

        if ($revisar || $renueva) {
            $viejas = [];
            foreach ($subidas as $tipo) {
                if ($tipo === 'tecnomecanica' && $nueva) {
                    continue;
                }
                $ruta = FotoOptimizada::guardarEn($request->file('foto_'.$tipo), 'conductores', 'local');
                abort_if($ruta === '', 500, 'No se pudo guardar la foto. Intenta de nuevo.');
                $viejas[] = $conductor->{'foto_'.$tipo};
                $conductor->{'foto_'.$tipo} = $ruta;
            }
            if ($nueva && $conductor->foto_tecnomecanica) {
                $viejas[] = $conductor->foto_tecnomecanica;
                $conductor->foto_tecnomecanica = null;
            }
            DB::transaction(function () use ($conductor, $revisar) {
                if ($revisar) {
                    $conductor->forceFill(['aprobado_at' => null, 'aprobado_por' => null, 'rechazado_at' => null, 'rechazo_motivo' => null, 'documentos_revisar_at' => null])->save();
                    AprobacionConductores::sacarDeLinea($conductor);
                } else {
                    $conductor->forceFill(['documentos_revisar_at' => now()])->save();
                }
            });
            Storage::disk('local')->delete(array_values(array_filter($viejas)));
            $revisar
                ? AprobacionConductores::avisarAdministradores($conductor)
                : AprobacionConductores::avisarDocumentosRenovados($conductor, array_values(array_intersect_key(Conductor::DOCUMENTOS, array_flip($subidas))));
        }

        return response()->json($this->estado($yo->fresh()) + [
            'message' => match (true) {
                $renueva => 'Recibimos tus documentos. Puedes seguir trabajando mientras los revisamos.',
                $revisar => 'Recibimos tus datos. Te avisamos cuando puedas empezar.',
                default => 'No cambiaste nada: todo sigue igual.',
            },
        ], $nuevo ? 201 : 200);
    }

    /**
     * Una foto del conductor. Sin sesión pero con enlace firmado y temporal:
     * solo lo tiene quien recibió sus datos (él, su pasajero o el administrador).
     */
    public function foto(Conductor $conductor, string $tipo): StreamedResponse
    {
        $ruta = $conductor->{'foto_'.$tipo};
        abort_unless($ruta && Storage::disk('local')->exists($ruta), 404);

        return Storage::disk('local')->response($ruta, null, ['Cache-Control' => 'private, max-age=86400', 'X-Content-Type-Options' => 'nosniff']);
    }

    /** Dejar de ser conductor (sin viajes en curso). */
    public function destroy(Request $request): JsonResponse
    {
        $yo = $request->user();
        abort_if(Viajes::conduciendo($yo) !== null, 409, 'Tienes un viaje en curso. Termínalo antes de dejar de ser conductor.');
        abort_if(Salida::where('conductor_id', $yo->id)->where('estado', 'en_camino')->exists(), 409, 'Tienes un viaje programado en camino. Termínalo antes de dejar de ser conductor.');
        Salidas::cancelarDeConductor($yo->id, 'El conductor ya no trabaja en Vitrina.');
        $fotos = array_filter($yo->conductor()->first()?->only(array_map(fn ($f) => 'foto_'.$f, Conductor::FOTOS)) ?? []);
        DB::transaction(function () use ($yo) {
            ViajeOferta::where('conductor_id', $yo->id)->where('estado', 'pendiente')->update(['estado' => 'retirada']);
            $yo->conductor()->delete();
        });
        Storage::disk('local')->delete(array_values($fotos));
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
        abort_if($datos['en_linea'] && ! $conductor->aprobado(), 409, match ($conductor->estadoRevision()) {
            'incompleto' => 'Sube tu foto y la de tu vehículo para poder trabajar.',
            'rechazado' => 'Corrige lo que te pedimos para poder trabajar.',
            default => 'Estamos revisando tus datos. Te avisamos cuando puedas empezar.',
        });
        $pendiente = $conductor->documentoPendiente();
        if ($datos['en_linea'] && $pendiente) {
            abort(409, $pendiente['estado'] === 'vencido'
                ? "Tu {$pendiente['nombre']} venció. Sube el nuevo en «Editar» para seguir trabajando."
                : "Sube la foto de tu {$pendiente['nombre']} en «Editar» para poder trabajar.");
        }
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
        $posicion = Viajes::posicion($yo);
        // Sin saber dónde está no se le puede decir qué le queda cerca.
        if (! $posicion || ! $conductor->en_linea || ! $conductor->puedeTrabajar() || $yo->suspendido_at || Viajes::conduciendo($yo)) {
            return response()->json(['solicitudes' => [], 'sin_ubicacion' => ! $posicion] + $this->estado($yo));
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
            ->map(fn (Viaje $v) => [$v, TiempoEntrega::km($posicion['lat'], $posicion['lng'], $v->origen_lat, $v->origen_lng)])
            ->filter(fn ($par) => $par[1] <= $radio)
            ->sortBy(fn ($par) => $par[1])
            ->map(fn ($par) => Viajes::payload($par[0], $yo, $ofertas->get($par[0]->id), $par[1]))
            ->values();

        return response()->json(['solicitudes' => $lista, 'sin_ubicacion' => false] + $this->estado($yo));
    }

    /** Cuánto he ganado por día en una semana o un mes, y a qué horas piden más. */
    public function ganancias(Request $request): JsonResponse
    {
        $yo = $request->user();
        $conductor = $this->perfil($yo);
        $datos = $request->validate([
            'periodo' => ['nullable', Rule::in(['semana', 'mes'])],
            'atras' => ['nullable', 'integer', 'between:0,60'],
        ]);

        return response()->json(GananciasConductor::periodo($yo->id, $datos['periodo'] ?? 'semana', (int) ($datos['atras'] ?? 0))
            + ['horas' => GananciasConductor::horas($conductor->vehiculo)]);
    }

    /**
     * Viajes para más tarde: los que tomé y los que siguen libres para mi
     * vehículo. Se ven sin estar en línea y sin importar dónde esté.
     */
    public function agendados(Request $request): JsonResponse
    {
        $yo = $request->user();
        $conductor = $this->perfil($yo);
        $libres = ! $conductor->puedeTrabajar() || $yo->suspendido_at ? collect() : Viaje::where('estado', Viaje::AGENDADO)->whereNull('conductor_id')
            ->where('vehiculo', $conductor->vehiculo)->where('pasajero_id', '!=', $yo->id)
            ->whereHas('pasajero', fn ($q) => $q->whereNull('suspendido_at')->whereNull('eliminado_at'))
            ->whereDoesntHave('ofertas', fn ($q) => $q->where('conductor_id', $yo->id)->where('estado', 'rechazada'))
            ->with('pasajero')->orderBy('programado_para')->limit(30)->get();
        $mios = Viaje::where('estado', Viaje::AGENDADO)->where('conductor_id', $yo->id)->with('pasajero')->orderBy('programado_para')->get();
        $ver = fn ($viajes) => $viajes->map(fn (Viaje $v) => Viajes::payload($v, $yo))->values();

        return response()->json(['libres' => $ver($libres), 'mios' => $ver($mios)]);
    }

    /** Me comprometo con un viaje para más tarde, por el precio del pasajero. */
    public function tomarAgendado(Request $request, int $id): JsonResponse
    {
        $yo = $request->user();
        $conductor = $this->perfil($yo);
        $viaje = DB::transaction(function () use ($yo, $conductor, $id) {
            abort_if($yo->suspendido_at, 403, 'Tu cuenta está suspendida.');
            abort_unless($conductor->puedeTrabajar(), 409, 'Necesitas estar aprobado y con los documentos al día.');
            $viaje = Viaje::lockForUpdate()->findOrFail($id);
            User::whereKey($yo->id)->lockForUpdate()->first();
            abort_if($viaje->pasajero_id === $yo->id, 422, 'Es tu propio viaje.');
            abort_unless($viaje->agendado() && $viaje->conductor_id === null, 409, 'Otro conductor ya lo tomó, o el pasajero canceló.');
            abort_unless($viaje->vehiculo === $conductor->vehiculo, 422, 'Este viaje es para otro tipo de vehículo.');
            $hora = $viaje->programado_para;
            if ($doc = Salidas::documentoVencidoPara($conductor, $hora)) {
                abort(409, "Tu {$doc} vence antes de ese día: renuévalo para tomar este viaje.");
            }
            $ocupado = Salidas::choca($yo->id, $hora) || Viaje::where('conductor_id', $yo->id)->where('estado', Viaje::AGENDADO)
                ->whereBetween('programado_para', [$hora->copy()->subMinutes(44), $hora->copy()->addMinutes(44)])->exists();
            abort_if($ocupado, 409, 'Ya tienes otro viaje a esa hora.');
            $viaje->update(['conductor_id' => $yo->id, 'precio_final' => $viaje->precio_ofrecido, 'aceptado_at' => now()]);

            return $viaje->fresh();
        });
        Viajes::avisar($viaje->pasajero, $viaje, $yo->name.' '.($viaje->para() ? 'recoge a '.$viaje->para() : 'te recoge').' 🙌',
            Salidas::cuando($viaje->programado_para).'. '.(Conductor::NOMBRES[$conductor->vehiculo] ?? 'Vehículo').' de placa '.$conductor->placa.'.');

        return response()->json(['viaje' => Viajes::payload($viaje, $yo)]);
    }

    /** «Voy en camino» a un viaje agendado, desde una hora antes: sigue como cualquier viaje. */
    public function salirAgendado(Request $request, int $id): JsonResponse
    {
        $yo = $request->user();
        $conductor = $this->perfil($yo);
        $viaje = DB::transaction(function () use ($yo, $conductor, $id) {
            $viaje = Viaje::where('conductor_id', $yo->id)->lockForUpdate()->findOrFail($id);
            User::whereKey($yo->id)->lockForUpdate()->first();
            abort_unless($viaje->agendado(), 409, 'Actualiza la pantalla: el viaje cambió.');
            abort_if($viaje->programado_para->gt(now()->addMinutes((int) config('viajes.agendados.minutos_recordatorio'))), 409, 'Todavía falta: es '.Salidas::cuando($viaje->programado_para).'.');
            abort_unless($conductor->puedeTrabajar() && ! $yo->suspendido_at, 409, 'Necesitas estar aprobado y con los documentos al día.');
            abort_if(Viajes::conduciendo($yo) !== null, 409, 'Termina el viaje que llevas antes de salir por este.');
            $viaje->update(['estado' => 'aceptado', 'aceptado_at' => now()]);
            // Va ocupado: las ofertas que tenía en otros viajes se retiran.
            ViajeOferta::where('conductor_id', $yo->id)->where('estado', 'pendiente')->update(['estado' => 'retirada']);

            return $viaje->fresh();
        });
        Viajes::avisar($viaje->pasajero, $viaje, $yo->name.' va por '.($viaje->para() ?? 'ti').' 🙌',
            'Ya salió. Míralo acercarse en el mapa. '.(Conductor::NOMBRES[$conductor->vehiculo] ?? 'Vehículo').' de placa '.$conductor->placa.'.');

        return response()->json(['viaje' => Viajes::payload($viaje, $yo)]);
    }

    /**
     * Responder una solicitud: aceptar el precio del pasajero (el mismo) o
     * proponer uno mayor, y en cuántos minutos llego. Se puede cambiar
     * mientras el pasajero no elija. Si el viaje es «automático», aceptar su
     * precio me lo asigna de una vez.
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
            abort_unless($conductor->en_linea && $conductor->puedeTrabajar(), 409, 'Ponte en línea para responder solicitudes.');
            abort_if($yo->suspendido_at, 403, 'Tu cuenta está suspendida.');
            // Primero los bloqueos (en el mismo orden que al elegir una oferta):
            // aceptar dos viajes a la vez no le deja los dos.
            $viaje = Viaje::lockForUpdate()->findOrFail($id);
            User::whereKey($yo->id)->lockForUpdate()->first();
            abort_if(Viajes::conduciendo($yo) !== null, 409, 'Ya llevas un viaje: termínalo para tomar otro.');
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
            if ($viaje->automatico && $oferta->precio === $viaje->precio_ofrecido) {
                Viajes::asignar($viaje, $oferta);
            }

            return [$viaje, $oferta->wasRecentlyCreated || $existente?->estado !== 'pendiente'];
        });

        if ($viaje->estado === 'aceptado') {
            Viajes::avisar($viaje->pasajero, $viaje, $yo->name.' va por '.($viaje->para() ?? 'ti').' 🙌',
                'Llega en unos '.$datos['minutos'].' min. '.(Conductor::NOMBRES[$conductor->vehiculo] ?? 'Vehículo').' de placa '.$conductor->placa.'.');

            return response()->json(['viaje' => Viajes::payload($viaje->fresh(), $yo)]);
        }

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
        Viajes::avisar($viaje->pasajero, $viaje, 'Tu conductor llegó 📍', ($viaje->para() ? 'Avísale a '.$viaje->para().' que salga: ' : 'Sal al punto de recogida: ').$viaje->conductor->conductor?->descripcion().'.');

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
        Viajes::avisar($viaje->pasajero, $viaje, $viaje->para() ? $viaje->para().' llegó a su destino ✅' : 'Llegaste a tu destino ✅', ($viaje->para() ? 'El viaje cuesta ' : 'Págale ').Viajes::pesos($viaje->precio_final).($viaje->para() ? '. Si no le han pagado al conductor, págale tú, y califica cómo les fue.' : ' al conductor y califica cómo te fue.'));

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

    /**
     * Sus documentos para él o el administrador (nunca para el pasajero): la
     * foto, hasta cuándo vale y cómo está.
     *
     * @return list<array{clave: string, nombre: string, vence: ?string, dias: ?int, estado: string, foto: ?string}>
     */
    public static function documentos(Conductor $c): array
    {
        return collect($c->documentos())->map(fn (array $d, string $clave) => [
            'clave' => $clave,
            'nombre' => $d['nombre'],
            'vence' => $d['vence']?->toDateString(),
            'dias' => $d['dias'],
            'estado' => $d['estado'],
            'foto' => $c->urlFoto($clave),
        ])->values()->all();
    }

    /** Lo que la pantalla del conductor necesita saber siempre. */
    private function estado(User $yo): array
    {
        $c = $yo->conductor()->first();
        if (! $c) {
            return ['conductor' => null, 'viaje_actual' => null, 'compartir_ubicacion' => UbicacionDomiciliario::debeCompartir($yo)];
        }
        $actual = Viajes::conduciendo($yo);
        $stats = Viajes::estadisticas([$yo->id], 'conductor')[$yo->id] ?? null;

        return [
            'conductor' => [
                'vehiculo' => $c->vehiculo,
                'marca' => $c->marca,
                'color' => $c->color,
                'placa' => $c->placa,
                'foto_persona' => $c->urlFoto('persona'),
                'foto_vehiculo' => $c->urlFoto('vehiculo'),
                'revision' => $c->estadoRevision(),
                'motivo' => $c->rechazo_motivo,
                'documentos' => self::documentos($c),
                'tecnomecanica_nueva' => $c->tecnomecanica_nueva,
                'documentos_por_revisar' => $c->documentos_revisar_at !== null,
                'puede_trabajar' => $c->puedeTrabajar(),
                'en_linea' => $c->en_linea,
                'estrellas' => $stats['estrellas'] ?? null,
                'viajes' => $stats['viajes'] ?? 0,
                'hoy' => GananciasConductor::hoy($yo->id),
            ],
            'viaje_actual' => $actual ? Viajes::payload($actual, $yo) : null,
            'compartir_ubicacion' => UbicacionDomiciliario::debeCompartir($yo),
        ];
    }
}
