<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Conductor;
use App\Models\User;
use App\Models\Viaje;
use App\Notifications\AvisoConductor;
use App\Support\AjustesTransporte;
use App\Support\DestinosViaje;
use App\Support\Push;
use App\Support\TarifaViaje;
use App\Support\TiempoEntrega;
use App\Support\UbicacionDomiciliario;
use App\Support\Viajes;
use App\Support\ViajesAgendados;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Transporte, lado del PASAJERO (y lo que comparten los dos en un viaje).
 *
 * El pasajero elige a dónde va y en qué, y pide con el precio que Vitrina le
 * sugiere (o el que proponga). El primer conductor cercano que acepta ese
 * precio va por él (`automatico`); si alguno propone más, el pasajero decide.
 * Se le paga todo al conductor: sin comisiones.
 */
class ViajeController extends Controller
{
    /**
     * Los destinos que se eligen con un toque o, con ?buscar=, los que se
     * llaman así. Se ve sin cuenta: «mi casa» y los últimos, solo con ella.
     */
    public function destinos(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'buscar' => ['nullable', 'string', 'max:80'],
            'lat' => ['nullable', 'required_with:lng', 'numeric', 'between:-90,90'],
            'lng' => ['nullable', 'required_with:lat', 'numeric', 'between:-180,180'],
        ]);
        $buscar = trim((string) ($datos['buscar'] ?? ''));
        if ($buscar !== '') {
            return response()->json(['resultados' => DestinosViaje::buscar(
                $buscar,
                cerca: isset($datos['lat']) ? ['lat' => (float) $datos['lat'], 'lng' => (float) $datos['lng']] : null,
                soloMaicao: ! AjustesTransporte::municipios(),
            )]);
        }
        $yo = $request->user('sanctum');

        return response()->json([
            'casa' => $yo ? DestinosViaje::casa($yo) : null,
            'recientes' => $yo ? DestinosViaje::recientes($yo) : [],
            'lugares' => DestinosViaje::lugares(),
            'municipios' => DestinosViaje::municipios(),
        ]);
    }

    /** Distancia, tiempo y precio sugerido en cada vehículo, antes de pedir. */
    public function cotizar(Request $request): JsonResponse
    {
        [$desde, $hasta, $parada] = $this->puntos($datos = $request->validate($this->reglasPuntos()));

        $cotizacion = TarifaViaje::cotizar($desde, $hasta, ViajesAgendados::hora($datos['para'] ?? null), $parada);
        $cotizacion['minimos'] = collect(Conductor::VEHICULOS)
            ->mapWithKeys(fn ($v) => [$v => TarifaViaje::ofertaMinima($v, $cotizacion['precios'][$v])])->all();

        return response()->json($cotizacion);
    }

    /**
     * Pedir un viaje: queda «buscando» y les llega a los conductores cercanos.
     * Con `para` es para más tarde y queda «agendado».
     */
    public function store(Request $request): JsonResponse
    {
        $yo = $request->user();
        foreach (['origen_texto', 'parada_texto', 'destino_texto', 'notas', 'para_nombre'] as $campo) {
            if (is_string($request->input($campo))) {
                $request->merge([$campo => trim(preg_replace('/\s+/', ' ', $request->input($campo)))]);
            }
        }
        $datos = $request->validate($this->reglasPuntos() + [
            'vehiculo' => ['required', Rule::in(Conductor::VEHICULOS)],
            'origen_texto' => ['nullable', 'string', 'max:120'],
            'parada_texto' => ['nullable', 'string', 'max:120'],
            'destino_texto' => ['required', 'string', 'min:3', 'max:120'],
            'precio' => ['required', 'integer', 'min:1'],
            'notas' => ['nullable', 'string', 'max:200'],
            'automatico' => ['sometimes', 'boolean'],
            // Para otra persona: a quién recoge el conductor y a qué celular la llama.
            'para_nombre' => ['nullable', 'required_with:para_telefono', 'string', 'min:2', 'max:60'],
            'para_telefono' => ['nullable', 'required_with:para_nombre', 'regex:/^3[0-9]{9}$/'],
        ], [
            'para_nombre.*' => 'Escribe el nombre de quien va a viajar.',
            'para_telefono.*' => 'Escribe el celular de quien va a viajar (10 números, empieza por 3).',
            'destino_texto.required' => 'Escribe a dónde vas (el barrio o el sitio).',
            'destino_texto.min' => 'Escribe a dónde vas (el barrio o el sitio).',
            'precio.required' => 'Escribe cuánto ofreces pagar.',
        ]);
        abort_if(blank($yo->telefono), 422, 'Agrega tu celular en Mi información: el conductor lo usa para llamarte.');

        [$desde, $hasta, $parada] = $this->puntos($datos);
        // Con una parada sí puede volver al mismo sitio: ir por algo y regresar.
        if (! $parada && TiempoEntrega::km($desde['lat'], $desde['lng'], $hasta['lat'], $hasta['lng']) < 0.15) {
            throw ValidationException::withMessages(['destino_lat' => ['El destino está pegado al punto de recogida: muévelo a donde vas.']]);
        }
        $cuando = ViajesAgendados::hora($datos['para'] ?? null);
        $cotizacion = TarifaViaje::cotizar($desde, $hasta, $cuando, $parada);
        if (in_array($datos['vehiculo'], $cotizacion['no_disponibles'], true)) {
            throw ValidationException::withMessages(['vehiculo' => ['Para ir a otro municipio pide un taxi, un carro o un camión.']]);
        }
        $sugerido = $cotizacion['precios'][$datos['vehiculo']];
        $this->validarPrecio($datos['vehiculo'], $sugerido, (int) $datos['precio']);

        $viaje = DB::transaction(function () use ($yo, $datos, $cotizacion, $sugerido, $cuando, $parada) {
            // Bloquea a la persona: dos toques seguidos no piden dos viajes.
            User::whereKey($yo->id)->lockForUpdate()->first();
            $actual = $cuando ? null : Viaje::where('pasajero_id', $yo->id)->whereIn('estado', Viaje::ACTIVOS)->latest('id')->first();
            if ($actual && in_array(Viajes::vencer($actual)->estado, Viaje::ACTIVOS, true)) {
                abort(409, 'Ya tienes un viaje en curso. Termínalo o cancélalo antes de pedir otro.');
            }
            if ($cuando) {
                $mios = Viaje::where('pasajero_id', $yo->id)->where('estado', Viaje::AGENDADO);
                abort_if((clone $mios)->whereBetween('programado_para', [$cuando->copy()->subMinutes(29), $cuando->copy()->addMinutes(29)])->exists(), 409, 'Ya tienes un viaje agendado a esa hora.');
                abort_if($mios->count() >= (int) config('viajes.agendados.maximos'), 409, 'Ya tienes '.config('viajes.agendados.maximos').' viajes agendados. Cancela uno para pedir otro.');
            }
            abort_if(! $cuando && Viajes::conduciendo($yo) !== null, 409, 'Estás llevando a un pasajero: termina ese viaje antes de pedir uno.');

            return Viaje::create([
                'pasajero_id' => $yo->id,
                'vehiculo' => $datos['vehiculo'],
                'origen_texto' => $datos['origen_texto'] ?? null,
                'origen_lat' => $datos['origen_lat'],
                'origen_lng' => $datos['origen_lng'],
                'parada_texto' => $parada ? ($datos['parada_texto'] ?? null) : null,
                'parada_lat' => $parada['lat'] ?? null,
                'parada_lng' => $parada['lng'] ?? null,
                'destino_texto' => $datos['destino_texto'],
                'destino_lat' => $datos['destino_lat'],
                'destino_lng' => $datos['destino_lng'],
                'distancia_m' => $cotizacion['distancia_m'],
                'duracion_s' => $cotizacion['duracion_s'],
                'precio_sugerido' => $sugerido,
                'precio_ofrecido' => (int) $datos['precio'],
                'automatico' => $cuando ? true : $datos['automatico'] ?? false,
                'estado' => $cuando ? Viaje::AGENDADO : Viaje::BUSCANDO,
                'programado_para' => $cuando,
                'para_nombre' => $datos['para_nombre'] ?? null,
                'para_telefono' => $datos['para_telefono'] ?? null,
                'notas' => $datos['notas'] ?? null,
                'expira_at' => $cuando ? null : Viajes::nuevaExpiracion(),
            ]);
        });
        if ($cuando) {
            ViajesAgendados::anunciar($viaje, 'Viaje para más tarde 🗓️');

            return response()->json(['viaje' => Viajes::payload($viaje, $yo)], 201);
        }

        Viajes::avisar(
            Viajes::conductoresCerca($viaje),
            $viaje,
            'Nueva solicitud de '.Viajes::vehiculoTexto($viaje->vehiculo).' cerca 📍',
            $viaje->hacia().' · ofrece '.Viajes::pesos($viaje->precio_ofrecido).'. '.($viaje->automatico ? 'Acéptalo y es tuyo, o propón tu precio.' : 'Acepta o propón tu precio.'),
            'solicitudes',
        );

        return response()->json(['viaje' => Viajes::payload($viaje, $yo)], 201);
    }

    /**
     * Mi viaje de ahora como pasajero: el que busca o va en curso, o el último
     * que terminó hace poco y aún no califico. null si no hay ninguno.
     */
    public function actual(Request $request): JsonResponse
    {
        $yo = $request->user();
        $viaje = Viaje::where('pasajero_id', $yo->id)->whereIn('estado', Viaje::ACTIVOS)->latest('id')->first();
        if ($viaje) {
            Viajes::vencer($viaje);
        }
        if (! $viaje || ! in_array($viaje->estado, Viaje::ACTIVOS, true)) {
            $viaje = Viaje::where('pasajero_id', $yo->id)->where('estado', 'terminado')
                ->whereNull('estrellas_conductor')->where('terminado_at', '>=', now()->subHours(2))
                ->latest('id')->first();
        }

        return response()->json(['viaje' => $viaje ? Viajes::payload($viaje, $yo) : null]);
    }

    /** Los que pedí para más tarde. */
    public function agendados(Request $request): JsonResponse
    {
        $yo = $request->user();
        $viajes = Viaje::where('pasajero_id', $yo->id)->where('estado', Viaje::AGENDADO)->orderBy('programado_para')->get();

        return response()->json(['viajes' => $viajes->map(fn (Viaje $v) => Viajes::payload($v, $yo))->values()]);
    }

    /** Un viaje mío, como pasajero o como conductor. */
    public function show(Request $request, int $id): JsonResponse
    {
        $yo = $request->user();
        $viaje = Viajes::vencer($this->mio($yo, $id));

        return response()->json(['viaje' => Viajes::payload($viaje, $yo)]);
    }

    /** Mis últimos viajes (como pasajero y como conductor). */
    public function historial(Request $request): JsonResponse
    {
        $yo = $request->user();
        $viajes = Viaje::where(fn ($q) => $q->where('pasajero_id', $yo->id)->orWhere('conductor_id', $yo->id))
            ->whereIn('estado', ['terminado', 'cancelado'])
            // Una búsqueda que nadie tomó no le sirve de nada al historial.
            ->where(fn ($q) => $q->where('estado', 'terminado')->orWhereNotNull('aceptado_at'))
            ->with(['pasajero', 'conductor.conductor'])
            ->latest('id')->limit(30)->get();

        return response()->json(['viajes' => $viajes->map(fn (Viaje $v) => Viajes::payload($v, $yo))->values()]);
    }

    /** Subir lo que ofrezco para que más conductores se animen (renueva la búsqueda). */
    public function precio(Request $request, int $id): JsonResponse
    {
        $yo = $request->user();
        $datos = $request->validate(['precio' => ['required', 'integer', 'min:1']]);

        $viaje = DB::transaction(function () use ($yo, $id, $datos) {
            $viaje = Viaje::where('pasajero_id', $yo->id)->lockForUpdate()->findOrFail($id);
            abort_unless(($viaje->buscando() && ! $viaje->vencido()) || ($viaje->agendado() && $viaje->conductor_id === null), 409, 'Este viaje ya no está buscando conductor.');
            abort_if($datos['precio'] <= $viaje->precio_ofrecido, 422, 'Para cambiar la oferta, ofrece más que antes.');
            $this->validarPrecio($viaje->vehiculo, $viaje->precio_sugerido, (int) $datos['precio']);
            $viaje->update(['precio_ofrecido' => $datos['precio'], 'expira_at' => $viaje->agendado() ? null : Viajes::nuevaExpiracion()]);
            // Las ofertas por menos de lo que ahora ofrezco ya no tienen sentido.
            $viaje->ofertas()->where('estado', 'pendiente')->where('precio', '<', $datos['precio'])->update(['estado' => 'retirada']);

            return $viaje;
        });

        // Un aviso por minuto: si la sube varias veces seguidas no les suena cada vez.
        if (Cache::add("viaje-subio:{$viaje->id}", true, 60)) {
            $viaje->agendado()
                ? ViajesAgendados::anunciar($viaje, 'El pasajero subió su oferta 💰')
                : Viajes::avisar(Viajes::conductoresCerca($viaje), $viaje, 'El pasajero subió su oferta 💰',
                    $viaje->hacia().' · ahora ofrece '.Viajes::pesos($viaje->precio_ofrecido).'.', 'solicitudes');
        }

        return response()->json(['viaje' => Viajes::payload($viaje, $yo)]);
    }

    /** Elegir la oferta de un conductor: el viaje es suyo y va por mí. */
    public function aceptarOferta(Request $request, int $id, int $oferta): JsonResponse
    {
        $yo = $request->user();

        $viaje = DB::transaction(function () use ($yo, $id, $oferta) {
            $viaje = Viaje::where('pasajero_id', $yo->id)->lockForUpdate()->findOrFail($id);
            abort_unless($viaje->buscando() && ! $viaje->vencido(), 409, 'Este viaje ya no está buscando conductor.');
            $o = $viaje->ofertas()->whereKey($oferta)->lockForUpdate()->firstOrFail();
            abort_unless($o->estado === 'pendiente', 409, 'Esa oferta ya no está disponible. Elige otra.');

            // El conductor no puede quedar con dos pasajeros.
            $conductor = User::whereKey($o->conductor_id)->lockForUpdate()->first();
            if (! $conductor || $conductor->suspendido_at || ! $conductor->conductor?->puedeTrabajar() || Viajes::conduciendo($conductor)) {
                $o->update(['estado' => 'retirada']);
                abort(409, 'Ese conductor ya no está disponible. Elige otra oferta.');
            }

            Viajes::asignar($viaje, $o);

            return $viaje->fresh();
        });

        Viajes::avisar(
            $viaje->conductor,
            $viaje,
            '¡Te eligieron! Ve por '.($viaje->para() ?? $yo->name).' 🚀',
            'Recógelo en '.($viaje->origen_texto ?: 'el punto del mapa').' · '.Viajes::pesos($viaje->precio_final).' en efectivo o transferencia.',
        );

        return response()->json(['viaje' => Viajes::payload($viaje, $yo)]);
    }

    /** «No, gracias» a una oferta: desaparece de mi lista. */
    public function rechazarOferta(Request $request, int $id, int $oferta): JsonResponse
    {
        $yo = $request->user();
        $viaje = Viaje::where('pasajero_id', $yo->id)->findOrFail($id);
        $viaje->ofertas()->whereKey($oferta)->where('estado', 'pendiente')->update(['estado' => 'rechazada']);

        return response()->json(['viaje' => Viajes::payload($viaje, $yo)]);
    }

    /**
     * Cancelar. El pasajero, mientras no se haya subido. Si cancela el
     * conductor, el viaje vuelve a buscar otro y el pasajero no tiene que
     * pedirlo de nuevo.
     */
    public function cancelar(Request $request, int $id): JsonResponse
    {
        $yo = $request->user();
        $datos = $request->validate(['motivo' => ['nullable', 'string', 'max:200']]);

        [$viaje, $quien] = DB::transaction(function () use ($yo, $id, $datos) {
            $viaje = Viaje::lockForUpdate()->findOrFail($id);
            $soyPasajero = $viaje->pasajero_id === $yo->id;
            abort_unless($soyPasajero || $viaje->conductor_id === $yo->id, 404);

            if ($soyPasajero) {
                abort_unless(in_array($viaje->estado, ['agendado', 'buscando', 'aceptado', 'en_sitio'], true), 409,
                    $viaje->estado === 'en_curso' ? 'Ya vas en el viaje: cuando llegues, el conductor lo termina.' : 'Este viaje ya terminó.');
                $viaje->update([
                    'estado' => 'cancelado',
                    'cancelado_at' => now(),
                    'cancelado_por' => 'pasajero',
                    'motivo_cancelacion' => $datos['motivo'] ?? null,
                ]);
                $viaje->ofertas()->where('estado', 'pendiente')->update(['estado' => 'rechazada']);

                return [$viaje, 'pasajero'];
            }

            if ($viaje->agendado()) {
                ViajesAgendados::liberar($viaje);

                return [$viaje, 'agendado'];
            }
            abort_unless(in_array($viaje->estado, ['aceptado', 'en_sitio'], true), 409,
                $viaje->estado === 'en_curso' ? 'El pasajero ya va contigo: termina el viaje al llegar.' : 'Este viaje ya no es tuyo.');
            // No vuelve a ofrecerle al mismo pasajero.
            $viaje->ofertas()->where('conductor_id', $yo->id)->update(['estado' => 'rechazada']);
            $viaje->update([
                'estado' => 'buscando',
                'conductor_id' => null,
                'precio_final' => null,
                'aceptado_at' => null,
                'en_sitio_at' => null,
                'expira_at' => Viajes::nuevaExpiracion(),
            ]);

            return [$viaje, 'conductor'];
        });

        if ($quien === 'agendado') {
            ViajesAgendados::avisarSuelto($viaje);

            return response()->json(['message' => 'Le avisamos al pasajero y buscamos otro conductor.', 'viaje' => null]);
        }
        if ($quien === 'pasajero') {
            $conductor = $viaje->conductor_id ? User::find($viaje->conductor_id) : null;
            if ($conductor) {
                Viajes::avisar($conductor, $viaje, 'El pasajero canceló el viaje', 'Ya no tienes que ir por '.($viaje->para() ?? $yo->name).'. Puedes tomar otra solicitud.');
            }
        } else {
            Viajes::avisar($viaje->pasajero, $viaje, 'El conductor canceló 😕', 'Tranquilo: seguimos buscando otro conductor con tu misma oferta.');
            Viajes::avisar(Viajes::conductoresCerca($viaje), $viaje, 'Solicitud de nuevo disponible 📍',
                $viaje->hacia().' · ofrece '.Viajes::pesos($viaje->precio_ofrecido).'.', 'solicitudes');
        }

        return response()->json(['viaje' => Viajes::payload($viaje->fresh(), $yo)]);
    }

    /** Estrellas (1 a 5) al terminar: el pasajero al conductor, y el conductor al pasajero. */
    public function calificar(Request $request, int $id): JsonResponse
    {
        $yo = $request->user();
        $datos = $request->validate(['estrellas' => ['required', 'integer', 'between:1,5']], [
            'estrellas.required' => 'Elige de 1 a 5 estrellas.',
        ]);
        $viaje = $this->mio($yo, $id);
        abort_unless($viaje->estado === 'terminado', 409, 'Podrás calificar cuando termine el viaje.');
        $viaje->update([$viaje->pasajero_id === $yo->id ? 'estrellas_conductor' : 'estrellas_pasajero' => $datos['estrellas']]);

        return response()->json(['viaje' => Viajes::payload($viaje, $yo), 'message' => '¡Gracias por calificar!']);
    }

    /**
     * Alguno de los dos tocó «Llamar al 123»: se le avisa al administrador con
     * el conductor y dónde iba. Tocarlo varias veces no repite el aviso.
     */
    public function emergencia(Request $request, int $id): JsonResponse
    {
        $yo = $request->user();
        $emergencia = DB::transaction(function () use ($yo, $id) {
            $viaje = Viaje::lockForUpdate()->findOrFail($this->mio($yo, $id)->id);
            abort_unless($viaje->permiteEmergencia(), 409, 'Este viaje no tiene conductor en este momento. Si necesitas ayuda, llama al 123.');
            if ($viaje->emergencias()->sinAtender()->where('user_id', $yo->id)->exists()) {
                return null;
            }
            $donde = UbicacionDomiciliario::de($viaje->conductor, true);

            return $viaje->emergencias()->create([
                'user_id' => $yo->id,
                'conductor_id' => $viaje->conductor_id,
                'lat' => $donde['lat'] ?? $viaje->origen_lat,
                'lng' => $donde['lng'] ?? $viaje->origen_lng,
            ]);
        });

        if ($emergencia) {
            $conductor = $emergencia->conductor;
            Push::enviar(User::role('administrador')->whereNull('suspendido_at')->get(), new AvisoConductor(
                'Emergencia en un viaje 🚨',
                "{$yo->nombre_completo} pidió ayuda. Conductor: {$conductor->nombre_completo}, placa {$conductor->conductor?->placa}. Mira Emergencias en el panel web.",
                'emergencia_viaje',
            ));
        }

        return response()->json(['message' => 'Le avisamos a Vitrina.']);
    }

    private function mio(User $yo, int $id): Viaje
    {
        return Viaje::where(fn ($q) => $q->where('pasajero_id', $yo->id)->orWhere('conductor_id', $yo->id))->findOrFail($id);
    }

    private function validarPrecio(string $vehiculo, int $sugerido, int $precio): void
    {
        $minimo = TarifaViaje::ofertaMinima($vehiculo, $sugerido);
        $maximo = TarifaViaje::ofertaMaxima($sugerido);
        if ($precio < $minimo) {
            throw ValidationException::withMessages(['precio' => ['Ofrece al menos '.Viajes::pesos($minimo).': con menos ningún conductor acepta.']]);
        }
        if ($precio > $maximo) {
            throw ValidationException::withMessages(['precio' => ['Eso es demasiado para este viaje. Revisa el precio.']]);
        }
    }

    private function reglasPuntos(): array
    {
        return [
            'origen_lat' => ['required', 'numeric', 'between:-90,90'],
            'origen_lng' => ['required', 'numeric', 'between:-180,180'],
            'destino_lat' => ['required', 'numeric', 'between:-90,90'],
            'destino_lng' => ['required', 'numeric', 'between:-180,180'],
            // Una parada en el camino, opcional.
            'parada_lat' => ['nullable', 'required_with:parada_lng', 'numeric', 'between:-90,90'],
            'parada_lng' => ['nullable', 'required_with:parada_lat', 'numeric', 'between:-180,180'],
            // Para más tarde: «2027-01-05 05:00», hora de Colombia.
            'para' => ['nullable', 'date_format:Y-m-d H:i'],
        ];
    }

    /** @return array{0: array{lat: float, lng: float}, 1: array{lat: float, lng: float}, 2: array{lat: float, lng: float}|null} De dónde, a dónde y la parada. */
    private function puntos(array $d): array
    {
        $desde = ['lat' => (float) $d['origen_lat'], 'lng' => (float) $d['origen_lng']];
        $hasta = ['lat' => (float) $d['destino_lat'], 'lng' => (float) $d['destino_lng']];
        if (TiempoEntrega::km($desde['lat'], $desde['lng'], $hasta['lat'], $hasta['lng']) > (float) config('viajes.max_km')) {
            throw ValidationException::withMessages(['destino_lat' => ['Ese destino está demasiado lejos para un viaje.']]);
        }
        $parada = isset($d['parada_lat']) ? ['lat' => (float) $d['parada_lat'], 'lng' => (float) $d['parada_lng']] : null;
        foreach ($parada ? [$desde, $hasta] : [] as $punta) {
            $km = TiempoEntrega::km($parada['lat'], $parada['lng'], $punta['lat'], $punta['lng']);
            if ($km < 0.1) {
                throw ValidationException::withMessages(['parada_lat' => ['La parada está pegada a la recogida o al destino: quítala o muévela.']]);
            }
            if ($km > (float) config('viajes.max_km')) {
                throw ValidationException::withMessages(['parada_lat' => ['Esa parada está demasiado lejos.']]);
            }
        }
        if (! AjustesTransporte::municipios() && TarifaViaje::otroMunicipio($desde, $hasta, $parada)) {
            throw ValidationException::withMessages(['destino_lat' => ['Por ahora no hacemos viajes a otros municipios.']]);
        }

        return [$desde, $hasta, $parada];
    }
}
