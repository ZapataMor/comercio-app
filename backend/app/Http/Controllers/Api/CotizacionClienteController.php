<?php

namespace App\Http\Controllers\Api;

use App\Gestion\Cotizaciones;
use App\Gestion\Gestion;
use App\Http\Controllers\Controller;
use App\Models\Cotizacion;
use App\Models\User;
use App\Notifications\CotizacionRespondida;
use App\Support\EnVivo;
use App\Support\Push;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * «Mis cotizaciones» del cliente en la app: las que le mandaron los negocios
 * a su celular verificado (Cotizacion::scopeParaCliente). Las ve, las aprueba
 * (nace el trabajo en curso del negocio) o las rechaza, y después sigue cómo
 * va el trabajo y su garantía. Reglas de estados en App\Gestion\Cotizaciones.
 */
class CotizacionClienteController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $cotizaciones = Cotizacion::paraCliente($request->user())
            ->with('negocio:id,nombre,imagen,telefono')
            ->orderByRaw("CASE WHEN estado = 'enviada' THEN 0 ELSE 1 END")
            ->latest('enviada_at')->orderByDesc('id')
            ->limit(50)->get();

        return response()->json(['cotizaciones' => $cotizaciones->map(fn (Cotizacion $c) => self::payload($c))->values()]);
    }

    /** Abrirla la marca como vista (el negocio lo ve en el panel). */
    public function ver(Request $request, int $id): JsonResponse
    {
        $c = $this->cotizacion($request, $id);
        if ($c->vista_cliente_at === null) {
            $c->forceFill(['vista_cliente_at' => now()])->saveQuietly();
            EnVivo::medida($c->negocio_id);
        }

        return response()->json(['cotizacion' => self::payload($c, detalle: true)]);
    }

    public function aprobar(Request $request, int $id): JsonResponse
    {
        $c = $this->responder($request, $id, 'aprobar');

        return response()->json(['message' => '¡Listo! '.$c->negocio->nombre.' ya sabe que la aprobaste.', 'cotizacion' => self::payload($c, detalle: true)]);
    }

    public function rechazar(Request $request, int $id): JsonResponse
    {
        $c = $this->responder($request, $id, 'rechazar');

        return response()->json(['message' => 'Le avisamos a '.$c->negocio->nombre.' que no la aceptas.', 'cotizacion' => self::payload($c, detalle: true)]);
    }

    private function responder(Request $request, int $id, string $accion): Cotizacion
    {
        $datos = $request->validate(['motivo' => ['nullable', 'string', 'max:500']], [], ['motivo' => 'motivo']);
        $c = DB::transaction(function () use ($request, $id, $accion, $datos) {
            $c = $this->cotizacion($request, $id, bloquear: true);
            if ($c->negocio->archivado_at) {
                throw ValidationException::withMessages(['cotizacion' => 'Este negocio ya no está en Vitrina.']);
            }
            if (! $c->respondibleDesdeApp()) {
                throw ValidationException::withMessages(['cotizacion' => $c->estadoActual() === 'vencida'
                    ? 'Esta cotización ya venció. Pídele al negocio que te la actualice.'
                    : 'Esta cotización ya tiene respuesta.']);
            }
            $motivo = trim((string) ($datos['motivo'] ?? ''));
            Cotizaciones::cambiarEstado($c, $accion, $accion === 'rechazar' ? ($motivo !== '' ? $motivo : 'El cliente no la aceptó (respondió desde la app).') : null);
            $c->forceFill(['respondida_por' => $request->user()->id, 'vista_cliente_at' => $c->vista_cliente_at ?? now()])->save();

            return $c;
        });
        Push::enviar(self::quienesCotizan($c), new CotizacionRespondida($c));

        return $c;
    }

    /** El dueño (es miembro) y quienes del equipo pueden cotizar. @return \Illuminate\Support\Collection<int, User> */
    private static function quienesCotizan(Cotizacion $c)
    {
        $negocio = $c->negocio;

        return $negocio->miembrosActivos()->get()->filter(fn (User $u) => Gestion::puede($u, $negocio, 'medida.cotizar'))->values();
    }

    private function cotizacion(Request $request, int $id, bool $bloquear = false): Cotizacion
    {
        // El negocio completo: para saber quién del equipo cotiza hacen falta sus módulos y su dueño.
        return Cotizacion::paraCliente($request->user())->with('negocio')
            ->when($bloquear, fn ($q) => $q->lockForUpdate())->findOrFail($id);
    }

    public static function payload(Cotizacion $c, bool $detalle = false): array
    {
        $fecha = fn ($f) => $f?->format('Y-m-d');
        $base = [
            'id' => $c->id,
            'codigo' => $c->codigo(),
            'titulo' => $c->titulo,
            'total' => (int) $c->total,
            'estado' => $c->estadoActual(),
            'estado_texto' => $c->estadoTexto(),
            'puede_responder' => $c->respondibleDesdeApp(),
            'enviada_at' => $c->enviada_at?->toIso8601String(),
            'valida_hasta' => $fecha($c->valida_hasta),
            'entrega_estimada' => $fecha($c->entrega_estimada),
            'negocio' => ['id' => $c->negocio_id, 'nombre' => $c->negocio?->nombre, 'imagen' => $c->negocio?->imagen, 'telefono' => $c->negocio?->telefono],
            'trabajo' => $c->trabajo_estado ? [
                'estado' => $c->trabajo_estado,
                'texto' => $c->trabajoTexto(),
                'entregado_at' => $c->entregado_at?->toIso8601String(),
                'garantia_hasta' => $fecha($c->garantia_hasta),
                'en_garantia' => $c->enGarantia(),
            ] : null,
        ];
        if (! $detalle) {
            return $base;
        }

        return $base + [
            'descripcion' => $c->descripcion,
            'medidas' => $c->medidas,
            'lineas' => $c->lineasConSubtotal(),
            'fotos' => array_values($c->fotos ?? []),
            'notas' => $c->notas,
            'garantia_texto' => $c->garantiaTexto(),
            'garantia_meses' => (int) $c->garantia_meses,
            'aprobada_at' => $c->aprobada_at?->toIso8601String(),
            'rechazada_at' => $c->rechazada_at?->toIso8601String(),
            'motivo_rechazo' => $c->estado === 'rechazada' ? $c->motivo_rechazo : null,
            'respondida_en_app' => $c->respondida_por !== null,
        ];
    }
}
