<?php

namespace App\Http\Controllers\Api;

use App\Gestion\Etapas;
use App\Http\Controllers\Controller;
use App\Jobs\EnviarCodigoPedido;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\ReputacionEvento;
use App\Notifications\EstadoPedidoActualizado;
use App\Models\Producto;
use App\Notifications\PedidoYaAtendido;
use App\Support\AtrasoPreparacion;
use App\Support\CancelarPedido;
use App\Support\OfrecerPedido;
use App\Support\PagoTransferencia;
use App\Support\Push;
use App\Support\Reembolso;
use App\Support\Reputacion;
use App\Support\UbicacionDomiciliario;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * API de pedidos del lado del NEGOCIO (app móvil): ver los pedidos que
 * recibe un negocio (por grupos, con resumen del día), aceptarlos, marcarlos
 * como "listos para recoger", entregárselos al domiciliario con su código o
 * rechazarlos. Puede hacerlo cualquier miembro activo (propietario o trabajador).
 */
class ComercioPedidoController extends Controller
{
    /** Qué estados entran en cada pestaña del historial. */
    private const GRUPOS = [
        'en_espera' => ['pendiente'],
        'en_curso' => ['aceptado', 'listo', 'tomado', 'recogido', 'en_camino', 'devolviendo'],
        'entregados' => ['entregado'],
        // Cancelados por alguien; los que vencieron sin aceptar van aparte.
        'cancelados' => ['cancelado'],
        'vencidos' => ['cancelado'],
    ];

    /**
     * Pedidos sin aceptar de todos mis negocios: la app hace sonar la alarma
     * mientras haya alguno, sin importar qué negocio tenga abierto.
     */
    public function porAceptar(Request $request): JsonResponse
    {
        $negocios = $request->user()->negociosActivos()->get()->filter(fn (Negocio $n) => $n->puede($request->user(), 'gestionar_pedidos'))->pluck('id');

        // Por negocio: ¿vende comida? (decide cómo se avisa el pedido nuevo).
        $comida = Negocio::whereIn('id', $negocios)->get()->mapWithKeys(fn (Negocio $n) => [$n->id => $n->vendeComida()]);
        $pedidos = Pedido::whereIn('negocio_id', $negocios)
            ->where('estado', 'pendiente')
            ->with('negocio:id,nombre')
            ->oldest()
            ->get()
            ->map(fn (Pedido $p) => [
                'id' => $p->id,
                'codigo' => $p->codigo,
                'negocio_id' => $p->negocio_id,
                'negocio' => $p->negocio?->nombre,
                'total' => (float) $p->total,
                'segundos' => $p->segundosParaAceptar(),
                // Lo que suelen tardar sus productos: la app lo sugiere al aceptar.
                'minutos_preparacion' => $p->minutos_preparacion,
                // Comida: aviso grande para aceptarlo ya. Otras tiendas: mensaje
                // arriba que abre el pedido para revisar si tienen los productos.
                'de_comida' => $comida[$p->negocio_id] ?? true,
            ]);

        return response()->json(['pedidos' => $pedidos]);
    }

    /**
     * Pedidos recibidos por el negocio.
     *
     * - Con `?grupo=en_espera|en_curso|entregados|cancelados|vencidos`: historial
     *   paginado (20 por página, `?page=`).
     * - Sin grupo (lo que consulta el Inicio cada pocos segundos): los que
     *   siguen en curso más los entregados de los últimos 7 días (ahí están
     *   los de "dinero por confirmar").
     */
    public function index(Request $request, Negocio $negocio): JsonResponse
    {
        if (! $negocio->puede($request->user(), 'gestionar_pedidos')) {
            return $this->sinAcceso();
        }

        $consulta = $negocio->pedidos()
            ->with(['cliente', 'items', 'domiciliario'])
            ->latest()
            ->latest('id');

        $grupo = $request->query('grupo');
        if ($grupo !== null) {
            if (! array_key_exists($grupo, self::GRUPOS)) {
                return response()->json(['message' => 'Grupo de pedidos no válido.'], 422);
            }

            $consulta->whereIn('estado', self::GRUPOS[$grupo]);
            // Vencidos: nadie del negocio los aceptó a tiempo (los canceló el sistema).
            if ($grupo === 'vencidos') {
                $consulta->where('cancelado_por', CancelarPedido::POR_SISTEMA);
            } elseif ($grupo === 'cancelados') {
                $consulta->where(fn ($q) => $q->whereNull('cancelado_por')->orWhere('cancelado_por', '!=', CancelarPedido::POR_SISTEMA));
            }
            $pagina = $consulta->paginate(20);

            return response()->json([
                'pedidos' => $pagina->getCollection()->map(fn ($p) => $this->map($p))->values(),
                'pagina' => $pagina->currentPage(),
                'ultima_pagina' => $pagina->lastPage(),
                'total' => $pagina->total(),
            ]);
        }

        $pedidos = $consulta
            ->where(fn ($q) => $q
                ->whereIn('estado', Pedido::EN_CURSO)
                ->orWhere(fn ($q) => $q->efectivoPendiente())
                ->orWhere(fn ($q2) => $q2->where('estado', 'entregado')->where('created_at', '>=', now()->subDays(7))))
            ->get()
            ->map(fn ($p) => $this->map($p));

        return response()->json(['pedidos' => $pedidos]);
    }

    /** Un pedido del negocio (p. ej. al abrirlo desde un push). */
    public function show(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        if (! $negocio->puede($request->user(), 'gestionar_pedidos')) {
            return $this->sinAcceso();
        }

        $pedido = $negocio->pedidos()->with(['cliente', 'items', 'domiciliario'])->find($id);
        if (! $pedido) {
            return response()->json(['message' => 'Pedido no encontrado.'], 404);
        }

        return response()->json($this->map($pedido));
    }

    /**
     * Resumen de HOY (hora de Colombia): pedidos recibidos, entregados,
     * cancelados, vencidos sin aceptar y ventas. Las ventas son el subtotal de lo entregado: el
     * domicilio no es del negocio.
     */
    public function resumen(Request $request, Negocio $negocio): JsonResponse
    {
        // Las ventas del día, con el mismo permiso que los pedidos en la web.
        if (! $negocio->puede($request->user(), 'gestionar_pedidos') && ! $negocio->puede($request->user(), 'cambiar_estado')) {
            return $this->sinAcceso();
        }

        $hoy = fn () => $negocio->pedidos()->where('created_at', '>=', now()->startOfDay());

        return response()->json([
            'pedidos' => $hoy()->count(),
            'en_curso' => $hoy()->whereIn('estado', Pedido::EN_CURSO)->count(),
            'entregados' => $hoy()->where('estado', 'entregado')->count(),
            'cancelados' => $hoy()->where('estado', 'cancelado')
                ->where(fn ($q) => $q->whereNull('cancelado_por')->orWhere('cancelado_por', '!=', CancelarPedido::POR_SISTEMA))->count(),
            'vencidos' => $hoy()->where('estado', 'cancelado')->where('cancelado_por', CancelarPedido::POR_SISTEMA)->count(),
            'ventas' => (float) $hoy()->where('estado', 'entregado')->sum('subtotal'),
        ]);
    }

    /**
     * Rechazar (pendiente) o cancelar (listo y sin domiciliario) un pedido,
     * con un motivo que ve el cliente. Ver App\Support\CancelarPedido.
     */
    public function cancelar(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        if (! $negocio->puede($request->user(), 'gestionar_pedidos')) {
            return $this->sinAcceso();
        }

        $datos = $request->validate([
            'motivo' => ['required', 'string', 'min:5', 'max:255'],
        ]);

        $pedido = $negocio->pedidos()->find($id);
        if (! $pedido || ! CancelarPedido::ejecutar($pedido, CancelarPedido::POR_NEGOCIO, $datos['motivo'] ?? null)) {
            return response()->json([
                'message' => 'Solo puedes cancelar antes de marcar el pedido como listo y debes escribir el motivo.',
            ], 409);
        }

        return response()->json(['message' => 'Pedido cancelado. Le avisamos al cliente.']);
    }

    /** Forma JSON de un pedido para el negocio. */
    private function map(Pedido $p): array
    {
        return [
            'id' => $p->id,
            'codigo' => $p->codigo,
            'estado' => $p->estado,
            'estado_label' => $p->estadoLabel(),
            'fecha' => $p->created_at->format('d/m/Y H:i'),
            'subtotal' => (float) $p->subtotal,
            // Cliente preferencial: lo que se le rebajó (el subtotal ya viene rebajado).
            'descuento' => $p->descuentoParaApp(),
            'costo_domicilio' => (float) $p->costo_domicilio,
            'total' => (float) $p->total,
            'metodo_pago' => $p->metodo_pago,
            // 'recoger': el cliente pasa por él y dicta su código en la tienda.
            'tipo_entrega' => $p->tipo_entrega ?? 'domicilio',
            // Transferencia: en qué va el pago y si el negocio puede confirmarlo.
            'pago' => PagoTransferencia::paraNegocio($p),
            // Por transferencia, el negocio le entrega el domicilio al domiciliario al recoger.
            'domicilio_lo_entrega_negocio' => $p->domicilioLoEntregaNegocio(),
            // El domiciliario dijo al salir que no se lo diste (y no ha dicho que ya se lo pagaste).
            'debe_domicilio' => $p->negocioDebeDomicilio(),
            'reembolso_solicitado' => $p->reembolso_solicitado_at !== null,
            // Devolución de la transferencia si se canceló.
            'reembolso' => Reembolso::datos($p),
            'direccion_entrega' => $p->direccion_entrega,
            'entrega_indicaciones' => $p->entrega_indicaciones,
            // Efectivo: con qué billete paga el cliente (null = el valor exacto).
            'paga_con' => $p->paga_con !== null ? (float) $p->paga_con : null,
            'telefono_contacto' => $p->telefono_contacto,
            'cliente' => $p->cliente?->nombre_completo,
            'domiciliario' => $p->domiciliario?->nombre_completo,
            // Para coordinar la recogida mientras el domiciliario lo lleva.
            'domiciliario_telefono' => in_array($p->estado, Pedido::EN_RUTA, true) ? $p->domiciliario?->telefono : null,
            'domiciliario_reputacion' => $p->domiciliario
                ? Reputacion::resumen(Reputacion::DOMICILIARIO, $p->domiciliario)
                : null,
            // Mapa: el negocio no le pierde el rastro hasta recibir el dinero.
            'domiciliario_ubicacion' => $p->negocioVeDomiciliario()
                ? UbicacionDomiciliario::de($p->domiciliario, aunqueSeaVieja: true)
                : null,
            // Sin aceptar: lo que suelen tardar sus productos (la app lo sugiere).
            // Aceptado: los minutos que el negocio dijo al aceptarlo.
            'minutos_preparacion' => $p->minutos_preparacion,
            // Minutos que pidió de más y para cuándo queda listo con ellos.
            'minutos_extra' => (int) $p->minutos_extra,
            'listo_prometido_at' => $p->listoPrometidoAt()?->toIso8601String(),
            // Se pasó del tiempo: la app pide confirmar y cuántos minutos más.
            'preparacion_atrasada' => $p->preparacionAtrasada(),
            // Domicilio listo: segundos que le quedan a la oferta a los domiciliarios,
            // si ya venció sin que nadie lo tomara y si ya se le avisó al cliente.
            'segundos_oferta' => OfrecerPedido::segundosRestantes($p),
            'oferta_vencida' => $p->estado === 'listo' && ! $p->domiciliario_id && $p->oferta_vencida_at !== null,
            'sin_domiciliario_avisado' => $p->sin_domiciliario_avisado_at !== null,
            // Sin aceptar: segundos que quedan antes de que venza.
            'segundos_para_aceptar' => $p->estado === 'pendiente' ? $p->segundosParaAceptar() : null,
            'novedad' => $p->novedad,
            'faltante_motivo' => $p->faltante_motivo,
            // Las líneas que no hay y lo que se le ofreció al cliente en su lugar.
            'faltante_items' => $p->faltante_motivo ? $p->faltante_items : null,
            'faltante_ofrecidos' => $p->faltante_motivo ? \App\Support\ProductosParecidos::ofrecidos($p) : null,
            'puede_confirmar_devolucion' => $p->estado === 'devolviendo',
            'cliente_no_encontrado_at' => $p->cliente_no_encontrado_at?->toIso8601String(),
            'dinero_estado' => $p->dinero_estado,
            'efectivo_ocupado_at' => $p->efectivo_ocupado_at?->toIso8601String(),
            'puede_confirmar_dinero' => $p->puedeConfirmarDinero(),
            'cancelado_por' => $p->cancelado_por,
            'motivo_cancelacion' => $p->motivo_cancelacion,
            'puede_cancelar' => CancelarPedido::puede($p, CancelarPedido::POR_NEGOCIO),
            // Cancelarlo ahora le bajaría la confiabilidad al negocio.
            'cancelar_penaliza' => CancelarPedido::penaliza($p),
            'motivos_cancelacion' => CancelarPedido::motivosNegocio($p),
            'items' => $p->items->map(fn ($i) => [
                // Para marcar cuál no hay al avisarle al cliente.
                'id' => $i->id,
                'producto_id' => $i->producto_id,
                'nombre' => $i->nombre,
                'unidad_medida' => $i->unidad_medida, 'cantidad' => $i->cantidad,
                // Talla, color o ingredientes: lo que el negocio debe preparar.
                'detalle' => $i->detalle(),
            ]),
        ];
    }

    /**
     * Aceptar un pedido: el negocio se compromete a prepararlo y la alarma se
     * calla en todos los teléfonos del equipo. Update condicional: si dos lo
     * aceptan a la vez, o justo vence o lo cancela el cliente, gana uno solo.
     */
    public function aceptar(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        if (! $negocio->puede($request->user(), 'gestionar_pedidos')) {
            return $this->sinAcceso();
        }

        // En cuántos minutos lo tendrá listo: la app lo pide siempre. Sin él
        // (una versión vieja de la app) se conserva la sugerencia, con el mismo tope.
        $maximo = 60;
        $datos = $request->validate([
            'minutos_preparacion' => ['sometimes', 'required', 'integer', 'min:'.Producto::MINUTOS_MIN, 'max:'.$maximo],
        ], [
            'minutos_preparacion.*' => 'Elige en cuántos minutos lo tendrás listo, entre '.Producto::MINUTOS_MIN.' y '.$maximo.'.',
        ]);

        $minutos = $datos['minutos_preparacion'] ?? DB::raw(
            "CASE WHEN minutos_preparacion > {$maximo} THEN {$maximo} ELSE minutos_preparacion END"
        );
        $afectados = $negocio->pedidos()
            ->where('id', $id)
            ->where('estado', 'pendiente')
            ->update(['estado' => 'aceptado', 'aceptado_at' => now(), 'minutos_preparacion' => $minutos]);

        if (! $afectados) {
            return response()->json(['message' => 'Ese pedido ya no está en espera.'], 409);
        }

        $pedido = $negocio->pedidos()->find($id);

        Push::enviar($negocio->equipoConPermiso('gestionar_pedidos'), new PedidoYaAtendido($pedido));
        if ($pedido->cliente) {
            // Por transferencia aún no se prepara: primero tiene que pagar.
            Push::enviar($pedido->cliente, new EstadoPedidoActualizado($pedido, $pedido->esperaPago() ? [
                'El negocio aceptó tu pedido ✅',
                'Ahora págale $'.number_format((float) $pedido->total, 0, ',', '.').' por transferencia: abre tu pedido para ver sus cuentas.',
            ] : null));
        }

        return response()->json(['message' => $pedido->esperaPago()
            ? 'Pedido aceptado. El cliente ya ve tus cuentas para pagarte.'
            : 'Pedido aceptado. El cliente ya lo sabe.']);
    }

    /**
     * El negocio se pasó (o va a pasarse) del tiempo que dijo: confirma que
     * lo sigue preparando y cuántos minutos más necesita. Se suman al plazo y
     * se le cuenta al cliente.
     */
    public function masTiempo(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        if (! $negocio->puede($request->user(), 'gestionar_pedidos')) {
            return $this->sinAcceso();
        }

        $datos = $request->validate([
            'minutos' => ['required', 'integer', 'min:'.AtrasoPreparacion::MINUTOS_EXTRA_MIN, 'max:'.AtrasoPreparacion::MINUTOS_EXTRA_MAX],
        ], [
            'minutos.*' => 'Elige cuántos minutos más necesitas, entre '.AtrasoPreparacion::MINUTOS_EXTRA_MIN.' y '.AtrasoPreparacion::MINUTOS_EXTRA_MAX.'.',
        ]);

        $pedido = $negocio->pedidos()->whereKey($id)->where('estado', 'aceptado')->first();
        if (! $pedido || ! $pedido->listoPrometidoAt() || ! AtrasoPreparacion::pedirMasTiempo($pedido, $datos['minutos'])) {
            return response()->json(['message' => 'Este pedido ya no se está preparando.'], 409);
        }

        return response()->json(['message' => 'Listo: le contamos al cliente que estará en unos '.$datos['minutos'].' min más.']);
    }

    /** Marcar un pedido aceptado como "listo" (lo verán los domiciliarios). */
    public function marcarListo(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        if (! $negocio->puede($request->user(), 'gestionar_pedidos')) {
            return $this->sinAcceso();
        }

        // Solo pedidos de ESTE negocio y que ya estén aceptados.
        $pedido = $negocio->pedidos()->where('id', $id)->where('estado', 'aceptado')->first();
        if (! $pedido) {
            return response()->json(['message' => 'No se puede marcar listo ese pedido.'], 409);
        }

        // Por transferencia, no se prepara ni se ofrece hasta confirmar el pago:
        // así el domiciliario puede no cobrar nada con seguridad.
        if ($pedido->esperaPago()) {
            return response()->json(['message' => 'Primero confirma que te llegó la transferencia del cliente.'], 409);
        }

        // Para recoger, el cliente recibe aquí el código que dicta en la tienda.
        $listo = fn (array $cambios) => Pedido::whereKey($id)->where('estado', 'aceptado')->whereNull('faltante_motivo')
            ->where(fn ($q) => $q->where('metodo_pago', '!=', 'transferencia')->orWhere('pago_estado', 'confirmado'))
            ->update(['estado' => 'listo', 'listo_at' => now()] + $cambios);
        $afectados = $pedido->paraRecoger()
            ? Pedido::conCodigoDeConfirmacion(fn (string $codigo) => $listo(['codigo_confirmacion' => $codigo]))
            : $listo([]);
        if (! $afectados) {
            return response()->json(['message' => 'El pedido cambió o falta que el cliente resuelva un producto agotado.'], 409);
        }
        $pedido->refresh();
        // Listo = ya se preparó: descuenta los materiales de lo que se descuenta
        // «con cada pedido» (Producción y materiales). Nunca frena el pedido.
        rescue(fn () => Etapas::descontarPedido($pedido));

        // ¿Cumplió el tiempo de preparación que promete? Cuenta desde que lo
        // aceptó (por transferencia, desde que confirmó el pago).
        if ($pedido->minutos_preparacion) {
            $tarde = Reputacion::excedeTiempo($pedido->inicioPreparacion() ?? $pedido->created_at, $pedido->listo_at, $pedido->minutos_preparacion);
            Reputacion::registrar(Reputacion::NEGOCIO, $negocio, $tarde ? 'preparacion_tarde' : 'preparacion_a_tiempo', $pedido);
        }

        // Y avisa al cliente que su pedido ya está listo.
        if ($pedido->cliente) {
            Push::enviar($pedido->cliente, new EstadoPedidoActualizado($pedido));
        }

        if ($pedido->paraRecoger()) {
            return response()->json(['message' => 'Pedido listo. Le avisamos al cliente que puede pasar por él: pídele su código al entregárselo.']);
        }

        // Avisa a los domiciliarios habilitados que hay un pedido para tomar.
        $domiciliarios = OfrecerPedido::aDomiciliarios($pedido);

        return response()->json([
            'message' => match (true) {
                $domiciliarios->isEmpty() => 'Pedido listo, pero ahora no hay domiciliarios en turno. Avisaremos en cuanto haya uno disponible.',
                $pedido->oferta_abierta_at === null => 'Pedido listo. Avisamos a '.$domiciliarios->count().' domiciliario(s) cerca de tu negocio; si en '.OfrecerPedido::minutosSoloCercanos().' minutos no lo toman, les avisamos a los demás.',
                default => 'Pedido listo. Avisamos a '.$domiciliarios->count().' domiciliario(s) en turno.',
            },
            'domiciliarios_en_turno' => $domiciliarios->count(),
        ]);
    }

    /**
     * Nadie tomó el domicilio en los minutos de la oferta: el negocio vuelve a
     * avisarles a los domiciliarios en turno y la oferta corre de nuevo.
     */
    public function volverAOfrecer(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        if (! $negocio->puede($request->user(), 'gestionar_pedidos')) {
            return $this->sinAcceso();
        }
        $pedido = $this->ofertaVencida($negocio, $id);
        if (! $pedido) {
            return response()->json(['message' => 'Este pedido ya no está esperando domiciliario.'], 409);
        }

        $domiciliarios = OfrecerPedido::aDomiciliarios($pedido);

        return response()->json([
            'message' => $domiciliarios->isEmpty()
                ? 'Ahora no hay domiciliarios en turno. Lo verán si entra alguno en los próximos '.OfrecerPedido::minutos().' minutos.'
                : 'Volvimos a avisar a '.$domiciliarios->count().' domiciliario(s) '.($pedido->oferta_abierta_at === null ? 'cerca de tu negocio; luego, a los demás.' : 'en turno.'),
            'domiciliarios_en_turno' => $domiciliarios->count(),
        ]);
    }

    /**
     * Nadie tomó el domicilio: el negocio le cuenta al cliente que no hay
     * domiciliario disponible. El pedido sigue listo: el negocio puede volver a
     * ofrecerlo y el cliente puede cancelarlo.
     */
    public function avisarSinDomiciliario(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        if (! $negocio->puede($request->user(), 'gestionar_pedidos')) {
            return $this->sinAcceso();
        }
        $pedido = $this->ofertaVencida($negocio, $id);
        if (! $pedido) {
            return response()->json(['message' => 'Este pedido ya no está esperando domiciliario.'], 409);
        }

        $pedido->forceFill(['sin_domiciliario_avisado_at' => now()])->save();
        if ($pedido->cliente) {
            Push::enviar($pedido->cliente, new EstadoPedidoActualizado($pedido, [
                'No hay domiciliario disponible',
                $negocio->nombre.' tiene tu pedido listo, pero ningún domiciliario está disponible ahora. Puedes esperar a que lo intente de nuevo o cancelarlo desde la app.',
            ]));
        }

        return response()->json(['message' => 'Le avisamos al cliente que no hay domiciliario disponible.']);
    }

    /** El domicilio listo de este negocio cuya oferta venció sin que nadie lo tomara. */
    private function ofertaVencida(Negocio $negocio, int $id): ?Pedido
    {
        return $negocio->pedidos()->whereKey($id)->where('estado', 'listo')->where('tipo_entrega', 'domicilio')
            ->whereNull('domiciliario_id')->whereNotNull('oferta_vencida_at')->first();
    }

    /**
     * El negocio le entrega el pedido al domiciliario: confirma con el código
     * que él le dicta que es quien debía recogerlo. Desde aquí no hay vuelta atrás.
     */
    public function recogido(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        if (! $negocio->puede($request->user(), 'gestionar_pedidos')) {
            return $this->sinAcceso();
        }

        $datos = $request->validate(
            ['codigo' => ['required', 'digits:4']],
            ['codigo.required' => 'Pídele el código al domiciliario.', 'codigo.digits' => 'El código tiene 4 dígitos.'],
        );

        $pedido = $negocio->pedidos()->with(['domiciliario', 'cliente'])->where('id', $id)->where('estado', 'tomado')->first();
        if (! $pedido) {
            return response()->json(['message' => 'Ese pedido ya no está esperando domiciliario.'], 409);
        }

        if (! hash_equals((string) $pedido->codigo_confirmacion, $datos['codigo'])) {
            throw ValidationException::withMessages(['codigo' => ['Ese no es el código del domiciliario. Pídeselo de nuevo.']]);
        }

        $afectados = Pedido::conCodigoDeConfirmacion(fn (string $codigo) => Pedido::whereKey($id)->where('estado', 'tomado')
            ->where('codigo_confirmacion', $datos['codigo'])->update([
                'estado' => 'recogido',
                'recogido_at' => now(),
                // Nace aquí: el cliente se lo da al domiciliario para confirmar la entrega.
                'codigo_confirmacion' => $codigo,
            ]));
        if (! $afectados) {
            return response()->json(['message' => 'El pedido cambió. Actualiza para continuar.'], 409);
        }
        $pedido->refresh();

        // ¿Recogió en los minutos que prometió al tomarlo? (con margen; si
        // reportó una novedad, la demora queda anotada pero no resta).
        if ($pedido->domiciliario && Reputacion::excedeTiempo($pedido->tomado_at, $pedido->recogido_at, $pedido->minutos_recogida)) {
            Reputacion::registrar(Reputacion::DOMICILIARIO, $pedido->domiciliario, 'recogida_tarde', $pedido);
        }

        if ($pedido->cliente) {
            Push::enviar($pedido->cliente, new EstadoPedidoActualizado($pedido));
        }
        // Y el código de entrega también le llega por WhatsApp.
        EnviarCodigoPedido::programar($pedido);

        return response()->json(['message' => 'Listo: el domiciliario ya lleva el pedido.']);
    }

    /**
     * Pedido para recoger: el cliente pasó por él. El negocio confirma con el
     * código que el cliente le dicta y el pedido queda entregado.
     */
    public function entregarEnTienda(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        if (! $negocio->puede($request->user(), 'gestionar_pedidos')) {
            return $this->sinAcceso();
        }

        $datos = $request->validate(
            ['codigo' => ['required', 'digits:4']],
            ['codigo.required' => 'Pídele el código al cliente.', 'codigo.digits' => 'El código tiene 4 dígitos.'],
        );

        $pedido = $negocio->pedidos()->with('cliente')->where('id', $id)
            ->where('estado', 'listo')->where('tipo_entrega', 'recoger')->first();
        if (! $pedido) {
            return response()->json(['message' => 'Ese pedido ya no está esperando al cliente.'], 409);
        }

        $codigo = $datos['codigo'];
        if (! $pedido->codigo_confirmacion || ! hash_equals((string) $pedido->codigo_confirmacion, $codigo)) {
            throw ValidationException::withMessages(['codigo' => ['Ese no es el código del cliente. Pídeselo de nuevo.']]);
        }

        $afectados = Pedido::whereKey($id)->where('estado', 'listo')->where('codigo_confirmacion', $codigo)
            ->update(['estado' => 'entregado', 'entregado_at' => now()]);
        if (! $afectados) {
            return response()->json(['message' => 'El pedido cambió. Actualiza para continuar.'], 409);
        }
        $pedido->refresh();

        if ($pedido->cliente) {
            Push::enviar($pedido->cliente, new EstadoPedidoActualizado($pedido));
        }

        return response()->json(['message' => 'Pedido entregado al cliente.']);
    }

    /**
     * Pedido en efectivo: el negocio dice si el domiciliario le entregó el
     * dinero. Sube o baja la confiabilidad del domiciliario; no entregarlo
     * es falta grave. Se responde una sola vez.
     */
    public function confirmarDinero(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        if (! $negocio->puede($request->user(), 'gestionar_pedidos')) {
            return $this->sinAcceso();
        }

        $datos = $request->validate([
            'estado' => ['required', Rule::in(Pedido::DINERO_ESTADOS)],
        ]);

        return DB::transaction(function () use ($negocio, $id, $datos) {
            $pedido = $negocio->pedidos()->with('domiciliario')->lockForUpdate()->find($id);
            if (! $pedido || ! $pedido->puedeConfirmarDinero() || ! $pedido->domiciliario) {
                return response()->json(['message' => 'Este pedido no tiene dinero por confirmar.'], 409);
            }

            abort_if($pedido->dinero_estado !== null && $datos['estado'] !== 'recibido', 409, 'Solo puedes confirmar la recepción completa del efectivo pendiente.');

            $pedido->update(['dinero_estado' => $datos['estado'], 'dinero_confirmado_at' => now()]);

            $motivo = match ($datos['estado']) {
                'recibido' => 'dinero_entregado',
                'incompleto' => 'dinero_incompleto',
                'no_recibido' => 'dinero_no_entregado',
            };
            Reputacion::registrar(
                Reputacion::DOMICILIARIO,
                $pedido->domiciliario,
                $motivo,
                $pedido,
                ReputacionEvento::ORIGEN_NEGOCIO,
            );

            return response()->json([
                'message' => $datos['estado'] === 'recibido' ? 'Listo, quedó confirmado.' : 'Gracias, lo tendremos en cuenta.',
            ]);
        });
    }

    /**
     * Transferencia: el negocio revisó su cuenta. `confirmado` si el dinero
     * llegó completo (desde ahí se prepara); `no_llego` si no lo encuentra
     * (el cliente revisa y vuelve a avisar).
     */
    public function pago(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        if (! $negocio->puede($request->user(), 'gestionar_pedidos')) {
            return $this->sinAcceso();
        }

        $datos = $request->validate([
            'estado' => ['required', Rule::in(['confirmado', 'no_llego'])],
        ]);

        $pedido = $negocio->pedidos()->find($id);
        if (! $pedido || $pedido->metodo_pago !== 'transferencia') {
            return response()->json(['message' => 'Este pedido no es por transferencia.'], 409);
        }

        $ok = $datos['estado'] === 'confirmado'
            ? PagoTransferencia::confirmar($pedido, $request->user())
            : PagoTransferencia::noLlego($pedido, $request->user());
        if (! $ok) {
            return response()->json(['message' => 'El pago de este pedido cambió. Actualiza para continuar.'], 409);
        }

        return response()->json([
            'message' => $datos['estado'] === 'confirmado'
                ? 'Pago confirmado. Ya puedes preparar el pedido.'
                : 'Le avisamos al cliente que no te ha llegado.',
        ]);
    }

    /**
     * Devolución de la transferencia de un pedido cancelado: `devuelto` con
     * el monto (y foto del comprobante si quiere), o `rechazado` con motivo
     * si nunca recibió ese pago (solo si no lo había confirmado). Llega como
     * POST multipart por la foto.
     */
    public function reembolso(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        if (! $negocio->puede($request->user(), 'gestionar_pedidos')) {
            return $this->sinAcceso();
        }

        $pedido = $negocio->pedidos()->find($id);
        if (! $pedido) {
            return response()->json(['message' => 'Pedido no encontrado.'], 404);
        }

        $datos = $request->validate([
            'estado' => ['required', Rule::in(['devuelto', 'rechazado'])],
            'monto' => ['required_if:estado,devuelto', 'nullable', 'numeric', 'min:1', 'max:'.(float) $pedido->total],
            'comprobante' => ['nullable', 'image', 'max:8192'],
            'motivo' => ['required_if:estado,rechazado', 'nullable', 'string', 'min:5', 'max:255'],
        ], [
            'monto.required_if' => 'Escribe cuánto le devolviste.',
            'monto.max' => 'No puedes devolver más de lo que pagó el cliente.',
            'motivo.required_if' => 'Explica por qué no le devuelves el dinero.',
            'comprobante.image' => 'El comprobante debe ser una foto.',
        ]);

        $ok = $datos['estado'] === 'devuelto'
            ? Reembolso::devolver($pedido, $request->user(), (float) $datos['monto'], $request->file('comprobante'))
            : Reembolso::rechazar($pedido, $datos['motivo']);
        if (! $ok) {
            return response()->json(['message' => $datos['estado'] === 'rechazado' && $pedido->pago_estado === 'confirmado'
                ? 'Confirmaste que recibiste este pago: debes devolverlo.'
                : 'Esta devolución ya no está pendiente. Actualiza el pedido.'], 409);
        }

        return response()->json(['message' => $datos['estado'] === 'devuelto'
            ? 'Listo. Le pedimos al cliente que confirme que le llegó.'
            : 'Le avisamos al cliente.']);
    }

    private function sinAcceso(): JsonResponse
    {
        return response()->json(['message' => 'No tienes acceso a este negocio.'], 403);
    }
}
