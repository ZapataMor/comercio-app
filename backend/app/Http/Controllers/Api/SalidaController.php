<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Salida;
use App\Models\SalidaAviso;
use App\Models\SalidaSerie;
use App\Models\User;
use App\Support\AjustesTransporte;
use App\Support\AvisosSalida;
use App\Support\Salidas;
use App\Support\SeriesSalida;
use App\Support\UbicacionDomiciliario;
use App\Support\Viajes;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Transporte: viajes programados con cupos. Un conductor de carro, taxi o
 * camión publica cuándo sale, a dónde y cuántos cupos lleva; la gente busca
 * por fecha, ve cuántos quedan y aparta los suyos. Se le paga al conductor.
 *
 * Carro y taxi, solo a otro municipio; el camión también dentro del mismo.
 */
class SalidaController extends Controller
{
    /**
     * Las salidas que vienen, la más próxima primero, con los cupos que le
     * quedan a cada una (las llenas también salen). `dias` dice cuántas hay
     * cada día con los mismos filtros, sin contar la fecha.
     */
    public function index(Request $request): JsonResponse
    {
        $f = $request->validate([
            'fecha' => ['nullable', 'date_format:Y-m-d'],
            'origen' => ['nullable', 'string', 'max:60'],
            'destino' => ['nullable', 'string', 'max:60'],
            'tipo' => ['nullable', Rule::in(['personas', 'carga'])],
        ]);
        $yo = $request->user('sanctum');
        $todas = Salida::query()->abiertas()
            ->when($f['origen'] ?? null, fn ($q, $v) => $q->where('origen', $v))
            ->when($f['destino'] ?? null, fn ($q, $v) => $q->where('destino', $v))
            ->when($f['tipo'] ?? null, fn ($q, $v) => $q->where('vehiculo', $v === 'carga' ? '=' : '!=', 'carga'))
            ->unless(AjustesTransporte::municipios(), fn ($q) => $q->whereColumn('origen', 'destino'))
            ->with(['conductor.conductor', 'reservas'])
            ->orderBy('sale_at')->orderBy('id')->limit(500)->get()
            ->filter(fn (Salida $s) => Salidas::visible($s));
        $lista = $todas->when($f['fecha'] ?? null, fn ($l, $dia) => $l->filter(fn (Salida $s) => $s->sale_at->toDateString() === $dia))->take(60);
        $stats = Viajes::estadisticas($lista->pluck('conductor_id')->unique()->values()->all(), 'conductor');

        return response()->json([
            'salidas' => $lista->map(fn (Salida $s) => Salidas::payload($s, $yo, $stats, true))->values(),
            'dias' => (object) $todas->countBy(fn (Salida $s) => $s->sale_at->toDateString())->all(),
            'municipios' => Salidas::municipios(),
            'avisos' => AvisosSalida::de($yo),
        ]);
    }

    /** Las mías que siguen en pie o terminaron hace poco: las que publiqué y en las que aparté. */
    public function mias(Request $request): JsonResponse
    {
        $yo = $request->user();
        $vigentes = fn ($q) => $q->where(fn ($w) => $w->whereIn('estado', Salida::ACTIVAS)->orWhere('sale_at', '>=', now()->subDays(7)))
            ->with(['conductor.conductor', 'reservas'])->orderBy('sale_at')->limit(50)->get()
            ->map(fn (Salida $s) => Salidas::payload($s, $yo, null, true))->values();

        return response()->json([
            'publicadas' => $vigentes(Salida::where('conductor_id', $yo->id)),
            'apartadas' => $vigentes(Salida::whereHas('reservas', fn ($q) => $q->where('pasajero_id', $yo->id)->where('estado', 'confirmada'))),
            'municipios' => Salidas::municipios(),
            'cupos_maximos' => config('viajes.salidas.cupos_maximos'),
            // Para el conductor: cuánta gente espera un viaje y a dónde.
            'esperan' => AvisosSalida::esperan($yo),
        ]);
    }

    /** Una salida: la puede ver cualquiera mientras esté abierta; después, quien va en ella. */
    public function show(Request $request, int $id): JsonResponse
    {
        $yo = $request->user('sanctum');
        $s = Salida::with(['conductor.conductor', 'reservas'])->findOrFail($id);
        $mia = $yo && ($s->conductor_id === $yo->id || $s->reservas->contains('pasajero_id', $yo->id));
        abort_unless($mia || ($s->abierta() && Salidas::visible($s)), 404, 'Este viaje ya no está disponible.');

        return response()->json(['salida' => Salidas::payload($s, $yo)]);
    }

    /**
     * El conductor publica una salida. Con `dias` (1 lunes a 7 domingo) se
     * repite cada semana desde esa fecha, hasta que la pare.
     */
    public function store(Request $request): JsonResponse
    {
        $yo = $request->user();
        $conductor = $yo->conductor()->first();
        abort_unless($conductor, 403, 'Primero registra tu vehículo para ser conductor.');
        abort_if($yo->suspendido_at, 403, 'Tu cuenta está suspendida.');
        abort_unless(in_array($conductor->vehiculo, Salida::VEHICULOS, true), 422, 'Los viajes programados son para taxi, carro o camión.');
        abort_unless($conductor->puedeTrabajar(), 409, 'Para publicar viajes necesitas estar aprobado y con los documentos al día.');

        $carga = $conductor->vehiculo === 'carga';
        $maximo = (int) config("viajes.salidas.cupos_maximos.{$conductor->vehiculo}");
        $dias = (int) config('viajes.salidas.dias_adelante');
        $datos = $request->validate([
            'origen' => ['required', Rule::in(Salidas::municipios())],
            'destino' => ['required', Rule::in(Salidas::municipios())],
            'punto_encuentro' => ['required', 'string', 'min:3', 'max:120'],
            'fecha' => ['required', 'date_format:Y-m-d'],
            'hora' => ['required', 'date_format:H:i'],
            'cupos' => ['required', 'integer', 'between:1,'.$maximo],
            'precio_cupo' => ['required', 'integer', 'between:1000,5000000'],
            'notas' => ['nullable', 'string', 'max:200'],
            'dias' => ['nullable', 'array', 'max:7'],
            'dias.*' => ['integer', 'between:1,7', 'distinct'],
        ], [
            'origen.*' => 'Elige de dónde sales.',
            'destino.*' => 'Elige a dónde vas.',
            'punto_encuentro.*' => 'Escribe dónde se encuentran (ej.: Terminal de transportes).',
            'fecha.*' => 'Elige el día.',
            'hora.*' => 'Elige la hora de salida.',
            'cupos.*' => "Puedes ofrecer de 1 a {$maximo} ".($carga ? 'espacios.' : 'cupos.'),
            'precio_cupo.*' => 'Escribe cuánto cuesta cada '.($carga ? 'espacio' : 'cupo').' (desde $1.000).',
        ]);
        if ($datos['origen'] === $datos['destino'] && ! $carga) {
            throw ValidationException::withMessages(['destino' => ['Los viajes programados en carro o taxi son a otra ciudad: elige otro destino.']]);
        }
        if ($datos['origen'] !== $datos['destino'] && ! AjustesTransporte::municipios()) {
            throw ValidationException::withMessages(['destino' => ['Por ahora no hacemos viajes a otros municipios.']]);
        }
        $repite = collect($datos['dias'] ?? [])->map(fn ($d) => (int) $d)->sort()->values()->all();
        $desde = Carbon::createFromFormat('Y-m-d H:i', $datos['fecha'].' '.$datos['hora'])->startOfMinute();
        $sale = $repite ? SeriesSalida::primera($desde, $datos['hora'], $repite) : $desde;
        $antes = (int) config('viajes.salidas.minutos_antes');
        if ($sale->lt(now()->addMinutes($antes))) {
            throw ValidationException::withMessages(['hora' => ["Publícalo al menos {$antes} minutos antes de salir."]]);
        }
        if ($sale->gt(now()->addDays($dias)->endOfDay())) {
            throw ValidationException::withMessages(['fecha' => ["Puedes publicar viajes hasta {$dias} días adelante."]]);
        }
        if ($doc = Salidas::documentoVencidoPara($conductor, $sale)) {
            throw ValidationException::withMessages(['fecha' => ["Tu {$doc} vence antes de ese día: renuévalo para publicar este viaje."]]);
        }

        $publicadas = DB::transaction(function () use ($yo, $conductor, $datos, $sale, $repite) {
            // Dos toques seguidos no la publican dos veces.
            User::whereKey($yo->id)->lockForUpdate()->first();
            $choca = Salidas::choca($yo->id, $sale);
            abort_if($choca !== null, 409, $choca ? 'Ya tienes un viaje a esa hora: '.$choca->ruta().', '.Salidas::cuando($choca->sale_at).'.' : '');

            $viaje = ['conductor_id' => $yo->id, 'vehiculo' => $conductor->vehiculo]
                + collect($datos)->only(['origen', 'destino', 'punto_encuentro', 'cupos', 'precio_cupo', 'notas'])->all();
            if (! $repite) {
                return collect([Salida::create($viaje + ['sale_at' => $sale])]);
            }
            abort_if(SalidaSerie::where('conductor_id', $yo->id)->where('activa', true)->count() >= 10, 409, 'Ya tienes 10 viajes que se repiten. Para uno antes de publicar otro.');

            return SeriesSalida::generar(SalidaSerie::create($viaje + ['dias' => $repite, 'hora' => $datos['hora'], 'desde' => $sale->toDateString()]));
        });
        $salida = $publicadas->first();
        AvisosSalida::publicadas($publicadas);

        return response()->json(['salida' => Salidas::payload($salida, $yo), 'message' => $repite
            ? 'Ya se ven los de las próximas dos semanas. Los demás salen solos hasta que lo pares.'
            : 'Tu viaje ya se ve. Te avisamos cuando aparten.'], 201);
    }

    /** Deja de repetirse. Los que ya tienen gente siguen en pie. */
    public function pararSerie(Request $request, int $id): JsonResponse
    {
        $quedan = SeriesSalida::parar(SalidaSerie::where('conductor_id', $request->user()->id)->findOrFail($id));

        return response()->json(['message' => match (true) {
            $quedan === 0 => 'Ya no se publican más.',
            $quedan === 1 => 'Queda uno, porque ya tiene gente. Si no puedes hacerlo, cancélalo.',
            default => "Quedan {$quedan}, porque ya tienen gente. Si no puedes hacerlos, cancélalos.",
        }]);
    }

    /** «Avísame si sale uno»: la ruta que nadie ha publicado todavía. */
    public function avisarme(Request $request): JsonResponse
    {
        $yo = $request->user();
        $datos = $request->validate([
            'tipo' => ['required', Rule::in(['personas', 'carga'])],
            'origen' => ['nullable', Rule::in(Salidas::municipios())],
            'destino' => ['nullable', 'required_without:origen', Rule::in(Salidas::municipios())],
            'fecha' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:today', 'before_or_equal:'.today()->addDays((int) config('viajes.salidas.dias_adelante'))->toDateString()],
        ], ['destino.*' => 'Elige a dónde vas.', 'origen.*' => 'Elige de dónde sales.', 'fecha.*' => 'Elige un día que todavía no pase.']);
        $buscado = ['user_id' => $yo->id, 'tipo' => $datos['tipo'], 'origen' => $datos['origen'] ?? null, 'destino' => $datos['destino'] ?? null];
        $fecha = $datos['fecha'] ?? null;

        DB::transaction(function () use ($yo, $buscado, $fecha) {
            User::whereKey($yo->id)->lockForUpdate()->first();
            $vence = $fecha ?? today()->addDays(30)->toDateString();
            $ya = SalidaAviso::where($buscado)->when($fecha, fn ($q) => $q->whereDate('fecha', $fecha), fn ($q) => $q->whereNull('fecha'))->first();
            if ($ya) {
                $ya->update(['vence' => $vence]);

                return;
            }
            abort_if(SalidaAviso::vigentes()->where('user_id', $yo->id)->count() >= 10, 409, 'Ya tienes 10 avisos. Quita uno que no necesites.');
            SalidaAviso::create($buscado + ['fecha' => $fecha, 'vence' => $vence]);
        });

        return response()->json(['avisos' => AvisosSalida::de($yo), 'message' => 'Te avisamos apenas un conductor lo publique.']);
    }

    public function quitarAviso(Request $request, int $id): JsonResponse
    {
        SalidaAviso::where('user_id', $request->user()->id)->whereKey($id)->delete();

        return response()->json(['avisos' => AvisosSalida::de($request->user())]);
    }

    /** Apartar cupos, o cambiar cuántos tengo. Bloquea la salida: nunca se apartan más de los que hay. */
    public function reservar(Request $request, int $id): JsonResponse
    {
        $yo = $request->user();
        $datos = $request->validate([
            'cupos' => ['required', 'integer', 'between:1,50'],
            'notas' => ['nullable', 'string', 'max:200'],
        ], ['cupos.*' => 'Elige cuántos cupos apartas.']);
        abort_if(blank($yo->telefono), 422, 'Agrega tu celular en Mi información: el conductor lo usa para llamarte.');

        [$salida, $antes] = DB::transaction(function () use ($yo, $id, $datos) {
            $s = Salida::lockForUpdate()->findOrFail($id);
            abort_if($s->conductor_id === $yo->id, 422, 'Es tu propio viaje.');
            abort_unless($s->abierta() && Salidas::visible($s), 409, 'Este viaje ya no recibe reservas.');
            if ($s->esCarga() && blank($datos['notas'] ?? null)) {
                throw ValidationException::withMessages(['notas' => ['Cuéntale al conductor qué vas a llevar.']]);
            }
            $mia = $s->reservas()->where('pasajero_id', $yo->id)->first();
            $libres = $s->cupos - (int) $s->confirmadas()->where('pasajero_id', '!=', $yo->id)->sum('cupos');
            if ($datos['cupos'] > $libres) {
                throw ValidationException::withMessages(['cupos' => [$libres > 0
                    ? 'Solo quedan '.Salidas::cupos($libres, $s->esCarga()).'.'
                    : 'Este viaje ya se llenó.']]);
            }
            $antes = $mia?->estado === 'confirmada' ? $mia->cupos : 0;
            $s->reservas()->updateOrCreate(['pasajero_id' => $yo->id], [
                'cupos' => $datos['cupos'], 'notas' => $datos['notas'] ?? null, 'estado' => 'confirmada', 'cancelada_at' => null,
            ]);

            return [$s, $antes];
        });

        $salida = $salida->fresh();
        if ($antes !== (int) $datos['cupos']) {
            Salidas::avisar($salida->conductor, $salida,
                $antes ? $yo->name.' cambió sus cupos' : $yo->name.' apartó '.Salidas::cupos($datos['cupos'], $salida->esCarga()).' 🙌',
                ($antes ? 'Ahora son '.Salidas::cupos($datos['cupos'], $salida->esCarga()).'. ' : '').$salida->ruta().', '.Salidas::cuando($salida->sale_at).'.');
        }

        return response()->json(['salida' => Salidas::payload($salida, $yo), 'message' => 'Listo: le pagas al conductor '.Viajes::pesos($salida->precio_cupo * $datos['cupos']).'.']);
    }

    /** Soltar mis cupos, mientras no haya salido. */
    public function soltar(Request $request, int $id): JsonResponse
    {
        $yo = $request->user();
        [$salida, $reserva] = DB::transaction(function () use ($yo, $id) {
            $s = Salida::lockForUpdate()->findOrFail($id);
            $r = $s->confirmadas()->where('pasajero_id', $yo->id)->firstOrFail();
            abort_unless($s->estado === 'programada', 409, $s->estado === 'en_camino' ? 'El viaje ya salió: habla con el conductor.' : 'Este viaje ya terminó.');
            $r->update(['estado' => 'cancelada', 'cancelada_at' => now()]);

            return [$s, $r];
        });
        Salidas::avisar($salida->conductor, $salida, $yo->name.' ya no va',
            'Se '.($reserva->cupos === 1 ? 'liberó ' : 'liberaron ').Salidas::cupos($reserva->cupos, $salida->esCarga()).' para '.$salida->ruta().', '.Salidas::cuando($salida->sale_at).'.');

        return response()->json(['salida' => Salidas::payload($salida->fresh(), $yo), 'message' => 'Soltaste tus cupos.']);
    }

    /** El conductor cancela la salida; a quienes apartaron se les avisa con el motivo. */
    public function cancelar(Request $request, int $id): JsonResponse
    {
        $yo = $request->user();
        $datos = $request->validate(['motivo' => ['nullable', 'string', 'max:150']]);
        $salida = Salida::where('conductor_id', $yo->id)->findOrFail($id);
        abort_unless(Salidas::cancelar($salida, $datos['motivo'] ?? 'El conductor no puede hacerlo.'), 409, 'Este viaje ya salió o ya estaba cancelado.');

        return response()->json(['salida' => Salidas::payload($salida->fresh(), $yo), 'message' => 'Cancelaste el viaje.']);
    }

    /** «Ya salimos»: desde una hora antes de la hora publicada. */
    public function salir(Request $request, int $id): JsonResponse
    {
        $salida = $this->avanzar($request, $id, 'programada', ['estado' => 'en_camino', 'inicio_at' => now()], function (Salida $s) use ($request) {
            abort_if($s->sale_at->gt(now()->addHour()), 409, 'Todavía falta para la hora de salida: '.Salidas::cuando($s->sale_at).'.');
            abort_unless($request->user()->conductor()->first()?->puedeTrabajar() ?? false, 409, 'Necesitas estar aprobado y con los documentos al día para salir.');
        });
        Salidas::avisar(Salidas::viajeros($salida), $salida, 'Tu viaje ya salió 🚗', $salida->ruta().'. '.($salida->esCarga() ? 'Desde aquí puedes compartir por dónde va.' : 'Desde aquí puedes compartirlo en vivo con tu familia.'));

        return response()->json(['salida' => Salidas::payload($salida, $request->user())]);
    }

    public function terminar(Request $request, int $id): JsonResponse
    {
        $salida = $this->avanzar($request, $id, 'en_camino', ['estado' => 'terminada', 'terminada_at' => now()]);
        if (! UbicacionDomiciliario::debeCompartir($request->user())) {
            UbicacionDomiciliario::borrar($request->user());
        }
        Salidas::avisar(Salidas::viajeros($salida), $salida, 'Llegaste a '.$salida->destino.' ✅', 'Págale al conductor lo que acordaron y cuéntanos cómo te fue.');

        return response()->json(['salida' => Salidas::payload($salida, $request->user())]);
    }

    /**
     * Estrellas (1 a 5) al terminar: quien viajó al conductor, y el conductor a
     * cada persona (`reserva_id`). También si se cerró sola: pudo no aparecer.
     */
    public function calificar(Request $request, int $id): JsonResponse
    {
        $yo = $request->user();
        $datos = $request->validate([
            'estrellas' => ['required', 'integer', 'between:1,5'],
            'reserva_id' => ['nullable', 'integer'],
        ], ['estrellas.*' => 'Elige de 1 a 5 estrellas.']);
        $salida = Salida::findOrFail($id);
        $conduje = $salida->conductor_id === $yo->id;
        $reserva = $conduje
            ? $salida->confirmadas()->findOrFail($datos['reserva_id'] ?? 0)
            : $salida->confirmadas()->where('pasajero_id', $yo->id)->firstOrFail();
        abort_unless($salida->estado === 'terminada', 409, 'Podrás calificar cuando termine el viaje.');
        $reserva->update([$conduje ? 'estrellas_pasajero' : 'estrellas_conductor' => $datos['estrellas']]);

        return response()->json(['salida' => Salidas::payload($salida->fresh(), $yo), 'message' => '¡Gracias por calificar!']);
    }

    private function avanzar(Request $request, int $id, string $desde, array $cambios, ?callable $revisar = null): Salida
    {
        return DB::transaction(function () use ($request, $id, $desde, $cambios, $revisar) {
            $s = Salida::where('conductor_id', $request->user()->id)->lockForUpdate()->findOrFail($id);
            abort_unless($s->estado === $desde, 409, 'Actualiza la pantalla: el viaje cambió.');
            if ($revisar) {
                $revisar($s);
            }
            $s->update($cambios);

            return $s->fresh();
        });
    }
}
