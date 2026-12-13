<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\Solicitud;
use App\Models\SolicitudNegocio;
use App\Models\User;
use App\Rules\Direccion;
use App\Rules\Telefono;
use App\Support\ConsultaDrogueria;
use App\Support\FotoOptimizada;
use App\Support\Solicitudes;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Consultas abiertas, lado de la PERSONA que pregunta: «Tengo cólicos» y las
 * droguerías cercanas le ofrecen sus productos. Elige la que prefiera (en el
 * orden en que llegaron) y queda un pedido normal, sin comisiones.
 */
class SolicitudController extends Controller
{
    /** Publicar una consulta: les llega a los negocios abiertos y cercanos de ese tipo. */
    public function store(Request $request): JsonResponse
    {
        $yo = $request->user();
        foreach (['texto', 'alergias'] as $campo) {
            if (is_string($request->input($campo))) {
                $request->merge([$campo => trim(preg_replace('/\s+/', ' ', $request->input($campo)))]);
            }
        }
        $datos = $request->validate([
            'tipo' => ['required', Rule::in(Solicitud::TIPOS)],
            'texto' => ['required', 'string', 'min:4', 'max:300'],
            'para' => ['required', Rule::in(array_keys(Solicitud::PARA))],
            'alergias' => ['nullable', 'string', 'max:120'],
            'desde' => ['required', Rule::in(array_keys(Solicitud::DESDE))],
            'direccion_id' => ['required', 'integer'],
            'formula' => ['nullable', 'image', 'max:8192'],
            // Ya vio el aviso de urgencias y quiere publicar igual.
            'confirmo_alerta' => ['sometimes', 'boolean'],
            // Aceptó que su consulta (sin su nombre) la lean las droguerías cercanas.
            'acepto_datos' => ['accepted'],
        ], [
            'texto.required' => 'Cuéntanos qué sientes o qué necesitas.',
            'texto.min' => 'Cuéntanos un poco más de lo que sientes.',
            'para.required' => 'Dinos para quién es.',
            'desde.required' => 'Dinos desde cuándo te pasa.',
            'direccion_id.required' => 'Elige a dónde te lo llevan.',
            'formula.image' => 'La fórmula debe ser una foto.',
            'formula.max' => 'La foto de la fórmula es muy pesada (máximo 8 MB).',
            'acepto_datos.accepted' => 'Para publicarla, acepta que las droguerías cercanas lean tu consulta.',
        ]);

        // Primero la seguridad: lo que parece urgencia no va a una droguería.
        $alerta = ConsultaDrogueria::alerta($datos['texto']);
        if ($alerta && ! ($datos['confirmo_alerta'] ?? false)) {
            return response()->json(['message' => $alerta['mensaje'], 'codigo' => 'senal_alarma', 'alerta' => $alerta], 422);
        }

        $direccion = $yo->clienteDirecciones()->find($datos['direccion_id']);
        if (! $direccion || ! $direccion->tieneUbicacion()) {
            throw ValidationException::withMessages(['direccion_id' => 'Edita la dirección: marca tu casa en el mapa.']);
        }

        $negocios = Solicitudes::negociosCerca($datos['tipo'], $direccion->lat, $direccion->lng, $yo);
        if ($negocios->isEmpty()) {
            return response()->json([
                'message' => 'Ahora no hay droguerías abiertas cerca de esa dirección. Prueba más tarde o busca en el catálogo.',
                'codigo' => 'sin_negocios',
            ], 422);
        }

        $foto = $request->file('formula') ? FotoOptimizada::guardarEn($request->file('formula'), 'formulas', 'local') : null;

        $solicitud = DB::transaction(function () use ($yo, $datos, $direccion, $negocios, $foto, $alerta) {
            // Dos toques seguidos no publican dos consultas.
            User::whereKey($yo->id)->lockForUpdate()->first();
            Solicitudes::vencerDe($yo);
            $activas = Solicitud::where('user_id', $yo->id)->where('estado', 'abierta')->count();
            abort_if($activas >= (int) config('solicitudes.max_activas'), 409,
                'Ya tienes '.$activas.' consultas abiertas. Elige una oferta o cancela una antes de hacer otra.');

            $s = Solicitud::create([
                'user_id' => $yo->id,
                'tipo' => $datos['tipo'],
                'texto' => $datos['texto'],
                'datos' => array_filter([
                    'para' => $datos['para'],
                    'alergias' => $datos['alergias'] ?? null,
                    'desde' => $datos['desde'],
                ]),
                'formula_foto' => $foto,
                'direccion_id' => $direccion->id,
                'barrio' => $direccion->barrio,
                'lat' => $direccion->lat,
                'lng' => $direccion->lng,
                'alerta_confirmada' => $alerta !== null,
                'expira_at' => now()->addMinutes((int) Solicitudes::config($datos['tipo'], 'minutos')),
            ]);
            foreach ($negocios as $d) {
                $s->destinos()->create(['negocio_id' => $d['negocio']->id, 'distancia_m' => $d['distancia_m']]);
            }

            return $s;
        });

        foreach ($negocios as $d) {
            Solicitudes::avisar(
                Solicitudes::equipo($d['negocio']),
                $solicitud,
                'Consulta nueva cerca 💊',
                '«'.\Illuminate\Support\Str::limit($solicitud->texto, 70).'» · a '.self::distancia($d['distancia_m']).'. Ofrécele lo que tengas.',
                'solicitud_negocio',
                $d['negocio']->id,
            );
        }

        return response()->json(['solicitud' => Solicitudes::paraCliente($solicitud)], 201);
    }

    /** Mis consultas: las abiertas primero y las últimas cerradas. */
    public function index(Request $request): JsonResponse
    {
        $yo = $request->user();
        Solicitudes::vencerDe($yo);
        $lista = Solicitud::where('user_id', $yo->id)
            ->orderByRaw("case when estado = 'abierta' then 0 else 1 end")->latest('id')->limit(20)->get();

        return response()->json(['solicitudes' => $lista->map(fn (Solicitud $s) => Solicitudes::paraCliente($s))->values()]);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $s = Solicitudes::vencer($this->mia($request->user(), $id));

        return response()->json(['solicitud' => Solicitudes::paraCliente($s)]);
    }

    /**
     * Elegir una oferta: queda un pedido ya aceptado por el negocio, con la
     * forma de pago y de entrega que elija la persona.
     */
    public function elegir(Request $request, int $id, int $oferta): JsonResponse
    {
        $yo = $request->user();
        $datos = $request->validate([
            'metodo_pago' => ['required', Rule::in(Pedido::METODOS_PAGO)],
            'tipo_entrega' => ['required', Rule::in(Pedido::TIPOS_ENTREGA)],
            'telefono_contacto' => ['required', 'string', new Telefono],
            'paga_con' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:10000000'],
            // Otra dirección de las suyas, si no es la de la consulta.
            'direccion_id' => ['sometimes', 'nullable', 'integer'],
        ], [
            'metodo_pago.required' => 'Elige cómo vas a pagar.',
            'telefono_contacto.required' => 'Escribe tu celular para que te llamen.',
        ]);

        [$solicitud, $pedido] = DB::transaction(function () use ($yo, $id, $oferta, $datos) {
            $s = Solicitud::where('user_id', $yo->id)->lockForUpdate()->findOrFail($id);
            abort_unless($s->abierta() && ! $s->vencida(), 409, 'Esta consulta ya se cerró.');
            $o = $s->ofertas()->whereKey($oferta)->lockForUpdate()->firstOrFail();
            abort_unless($o->estado === 'pendiente', 409, 'Esa oferta ya no está disponible. Elige otra.');

            $negocio = Negocio::publicos()->whereKey($o->negocio_id)->lockForUpdate()->first();
            if (! $negocio || ! $negocio->activo) {
                $o->update(['estado' => 'retirada']);
                abort(409, 'Esa droguería acaba de cerrar. Elige otra oferta.');
            }
            $cliente = User::whereKey($yo->id)->lockForUpdate()->firstOrFail();
            abort_if($cliente->eliminado_at || $cliente->suspendido_at, 403, 'Tu cuenta no está habilitada para hacer pedidos.');

            $aDomicilio = $datos['tipo_entrega'] === 'domicilio';
            if ($aDomicilio && $o->costo_domicilio === null) {
                throw ValidationException::withMessages(['tipo_entrega' => $negocio->nombre.' no hace domicilios. Elige «Recoger en la tienda».']);
            }
            if ($datos['metodo_pago'] === 'transferencia' && ! $negocio->aceptaTransferencia()) {
                throw ValidationException::withMessages(['metodo_pago' => 'Esta droguería no recibe transferencias. Elige efectivo.']);
            }
            $direccion = $aDomicilio ? $this->direccionEntrega($cliente, $datos['direccion_id'] ?? $s->direccion_id) : null;

            $total = $o->subtotal + ($aDomicilio ? (int) $o->costo_domicilio : 0);
            $pagaCon = $datos['metodo_pago'] === 'efectivo' && ! empty($datos['paga_con']) ? (float) $datos['paga_con'] : null;
            if ($pagaCon !== null && $pagaCon < $total) {
                throw ValidationException::withMessages(['paga_con' => 'Ese billete no alcanza: el total es '.Solicitudes::pesos($total).'. Elige otro o el valor exacto.']);
            }

            $pedido = Solicitudes::crearPedido($s, $o, $negocio, $cliente, [
                'metodo_pago' => $datos['metodo_pago'],
                'tipo_entrega' => $datos['tipo_entrega'],
                'telefono_contacto' => $datos['telefono_contacto'],
                'paga_con' => $pagaCon,
            ], $direccion);

            return [$s->fresh(), $pedido];
        });

        if (blank($yo->telefono)) {
            $yo->update(['telefono' => $datos['telefono_contacto']]);
        }

        $elegida = $solicitud->ofertas()->with('negocio')->find($solicitud->oferta_id);
        Solicitudes::avisar(Solicitudes::equipo($elegida->negocio), $solicitud, '¡Te eligieron! Pedido #'.$pedido->codigo.' ✅',
            'Prepara '.count($elegida->lineas).' producto(s) por '.Solicitudes::pesos((int) $pedido->total).'. Ya está aceptado.',
            'solicitud_elegida', $elegida->negocio_id, $pedido->id);
        $solicitud->ofertas()->where('estado', 'no_elegida')->with('negocio')->get()
            ->each(fn ($o) => Solicitudes::avisar(Solicitudes::equipo($o->negocio), $solicitud, 'Eligieron otra oferta',
                'La persona de «'.\Illuminate\Support\Str::limit($solicitud->texto, 50).'» ya eligió. ¡Gracias por responder!',
                'solicitud_negocio', $o->negocio_id));

        return response()->json([
            'solicitud' => Solicitudes::paraCliente($solicitud),
            'pedido_id' => $pedido->id,
            'message' => $pedido->esperaPago()
                ? '¡Listo! Págale a la droguería por transferencia: abre el pedido para ver sus cuentas.'
                : '¡Listo! La droguería ya está preparando tu pedido.',
        ], 201);
    }

    /** «Esto no es serio» (precio absurdo, no era lo que pedí…): la oferta desaparece y cuenta contra el negocio. */
    public function reportar(Request $request, int $id, int $oferta): JsonResponse
    {
        $datos = $request->validate(['motivo' => ['required', 'string', 'min:3', 'max:200']], [
            'motivo.required' => 'Cuéntanos qué pasó con esta oferta.',
            'motivo.min' => 'Cuéntanos qué pasó con esta oferta.',
        ]);
        $s = $this->mia($request->user(), $id);
        $o = $s->ofertas()->whereKey($oferta)->firstOrFail();
        abort_unless(in_array($o->estado, ['pendiente', 'no_elegida'], true), 409, 'Esa oferta ya no se puede reportar.');
        $o->update(['estado' => 'reportada', 'motivo_reporte' => $datos['motivo'], 'reportada_at' => now()]);

        return response()->json(['solicitud' => Solicitudes::paraCliente($s), 'message' => 'Gracias: la quitamos y lo tendremos en cuenta.']);
    }

    /** Cancelar mientras sigue abierta: a los negocios ya no les sale. */
    public function cancelar(Request $request, int $id): JsonResponse
    {
        $s = DB::transaction(function () use ($request, $id) {
            $s = Solicitud::where('user_id', $request->user()->id)->lockForUpdate()->findOrFail($id);
            abort_unless($s->abierta(), 409, 'Esta consulta ya estaba cerrada.');
            $s->update(['estado' => 'cancelada', 'cerrada_at' => now()]);
            $s->ofertas()->where('estado', 'pendiente')->update(['estado' => 'no_elegida']);

            return $s;
        });

        return response()->json(['solicitud' => Solicitudes::paraCliente($s)]);
    }

    /** Foto de la fórmula: la ven quien consultó y el equipo de los negocios a los que les llegó. */
    public function formula(Request $request, int $id)
    {
        $yo = $request->user();
        $s = Solicitud::findOrFail($id);
        $puede = $s->user_id === $yo->id || SolicitudNegocio::where('solicitud_id', $s->id)->with('negocio')->get()
            ->contains(fn (SolicitudNegocio $d) => $d->negocio && $d->negocio->puede($yo, 'gestionar_pedidos'));
        abort_unless($puede, 403);
        abort_unless($s->formula_foto, 404);

        return Storage::disk('local')->response($s->formula_foto, null, ['Cache-Control' => 'private, no-store, max-age=0', 'X-Content-Type-Options' => 'nosniff']);
    }

    private function mia(User $yo, int $id): Solicitud
    {
        return Solicitud::where('user_id', $yo->id)->findOrFail($id);
    }

    /** Su dirección, con el punto en el mapa (y las fotos, si se exigen). */
    private function direccionEntrega(User $cliente, ?int $direccionId)
    {
        $direccion = $direccionId ? $cliente->clienteDirecciones()->find($direccionId) : null;
        $faltanFotos = config('vitrina.fotos_entrega_obligatorias')
            && count(array_intersect(['frente', 'izquierda', 'derecha'], array_keys($direccion?->fotos ?? []))) !== 3;
        if (! $direccion || ! $direccion->tieneUbicacion() || $faltanFotos) {
            throw ValidationException::withMessages(['direccion_id' => $faltanFotos
                ? 'Edita la dirección: marca tu casa en el mapa y añade las tres fotos.'
                : 'Edita la dirección: marca tu casa en el mapa.']);
        }
        validator(['direccion' => $direccion->direccion, 'barrio' => $direccion->barrio], [
            'direccion' => ['required', 'max:255', new Direccion],
            'barrio' => ['required', 'regex:'.Direccion::BARRIO],
        ])->validate();

        return $direccion;
    }

    public static function distancia(int $metros): string
    {
        return $metros < 1000 ? $metros.' m' : number_format($metros / 1000, 1, ',', '.').' km';
    }
}
