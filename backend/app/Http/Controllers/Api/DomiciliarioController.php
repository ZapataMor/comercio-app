<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Jobs\EnviarCodigoPedido;
use App\Models\BloqueoDomiciliario;
use App\Models\Pedido;
use App\Models\PedidoReporte;
use App\Models\User;
use App\Notifications\EstadoPedidoActualizado;
use App\Support\EfectivoDomiciliario;
use App\Support\OfrecerPedido;
use App\Support\Push;
use App\Support\Reputacion;
use App\Support\UbicacionDomiciliario;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * API del DOMICILIARIO: ver pedidos listos, tomarlos y avanzar su estado.
 * Flujo: listo -> tomado -> (el negocio confirma con el código de recogida)
 * -> recogido -> en_camino -> (el cliente da el código de entrega) -> entregado.
 * Antes de recogerlo puede soltarlo; después no hay vuelta atrás.
 *
 * Un domiciliario VETADO por baja confiabilidad no ve ni toma pedidos nuevos,
 * pero sí puede terminar las entregas que ya llevaba.
 */
class DomiciliarioController extends Controller
{
    /**
     * Pedidos listos y sin domiciliario (disponibles para tomar). `en_turno`
     * dice si me llegan los avisos de pedidos nuevos, y `compartir_ubicacion` si
     * la app debe enviar mi posición.
     */
    public function disponibles(Request $request): JsonResponse
    {
        $yo = $request->user();

        if ($yo->domiciliarioVetado()) {
            return response()->json([
                'pedidos' => [],
                'vetado' => true,
                'en_turno' => (bool) $yo->en_turno,
                'compartir_ubicacion' => UbicacionDomiciliario::debeCompartir($yo),
            ]);
        }

        $bloqueado = EfectivoDomiciliario::bloqueado($yo);
        // Solo en turno se ven y se toman pedidos; los primeros minutos de cada
        // oferta, solo los domiciliarios cerca del negocio (ver OfrecerPedido).
        $pedidos = $bloqueado || ! $yo->en_turno ? collect() : OfrecerPedido::ofertasPara($yo);

        return response()->json([
            'pedidos' => $pedidos->map(fn ($p) => $this->map($p)),
            'bloqueado_por_efectivo' => $bloqueado,
            'en_turno' => (bool) $yo->en_turno,
            'compartir_ubicacion' => UbicacionDomiciliario::debeCompartir($yo),
        ]);
    }

    /**
     * Entrar o salir de turno: solo a quien está en turno le llega el push
     * de "pedido listo para recoger".
     */
    public function turno(Request $request): JsonResponse
    {
        $datos = $request->validate(['en_turno' => ['required', 'boolean']]);

        $yo = DB::transaction(function () use ($request, $datos) {
            // Comparte el bloqueo con tomar() para revisar las entregas al cambiar.
            $yo = User::lockForUpdate()->findOrFail($request->user()->id);
            abort_if(! $datos['en_turno'] && Pedido::where('domiciliario_id', $yo->id)
                ->whereIn('estado', Pedido::EN_CURSO)->exists(), 409,
                'No puedes marcarte como inactivo porque tienes domicilios en proceso. Debes finalizarlos o cancelar los que puedas antes de salir de turno. Si aún no has recogido un pedido, puedes soltarlo desde Mis entregas.');
            $yo->forceFill(['en_turno' => $datos['en_turno']])->save();

            return $yo;
        });

        // Le llegan las ofertas vigentes que ya puede ver: no se pierde lo que
        // quedó listo un momento antes de entrar en turno.
        if ($datos['en_turno']) {
            OfrecerPedido::alEntrarEnTurno($yo);
        }

        // Fuera de turno y sin entregas, nadie debe verlo en el mapa.
        if (! UbicacionDomiciliario::debeCompartir($yo)) {
            UbicacionDomiciliario::borrar($yo);
        }

        return response()->json([
            'en_turno' => (bool) $datos['en_turno'],
            'message' => $datos['en_turno']
                ? 'Estás en turno: te avisaremos de los pedidos listos.'
                : 'Saliste de turno: ya no te llegan avisos de pedidos.',
        ]);
    }

    /**
     * Mis entregas activas (tomadas por mí y aún no entregadas). La última
     * que tomé va primero.
     */
    public function entregas(Request $request): JsonResponse
    {
        // Quien me bloqueó: el pedido que llevo ahora sigue igual; de los ya
        // entregados (que siguen por el dinero con el negocio) no veo quién es.
        $this->bloqueadores = BloqueoDomiciliario::clientesQueBloquean($request->user()->id)->pluck('user_id')->all();
        $pedidos = Pedido::where('domiciliario_id', $request->user()->id)
            ->where(fn ($q) => $q->whereIn('estado', Pedido::EN_RUTA)->orWhere(fn ($q) => $q->efectivoPendiente())
                // Sigue a la vista mientras el negocio le deba el domicilio.
                ->orWhere(fn ($q) => $q->where('domicilio_recibido', false)->where('estado', '!=', 'cancelado')))
            ->with(['negocio', 'cliente', 'items'])
            ->latest('tomado_at')
            ->latest('id')
            ->get();

        return response()->json(['pedidos' => $pedidos->map(fn ($p) => $this->map($p))]);
    }

    /**
     * Mis entregas completadas, la más reciente primero (20 por página,
     * `?page=`). `total` = cuántas he entregado en total.
     */
    public function historial(Request $request): JsonResponse
    {
        $pagina = Pedido::where('domiciliario_id', $request->user()->id)
            ->where('estado', 'entregado')
            // Lo que le llevé a quien me bloqueó deja de aparecer.
            ->sinClientesQueBloquean($request->user()->id)
            ->with(['negocio', 'cliente', 'items'])
            ->latest('entregado_at')
            ->latest('id')
            ->paginate(20);

        return response()->json([
            'pedidos' => $pagina->getCollection()->map(fn ($p) => $this->map($p))->values(),
            'pagina' => $pagina->currentPage(),
            'ultima_pagina' => $pagina->lastPage(),
            'total' => $pagina->total(),
        ]);
    }

    /**
     * Mi posición actual (GPS del celular), cada pocos segundos. Solo se
     * guarda en turno o con una entrega en curso; `compartir: false` le dice
     * a la app que deje de enviarla.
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

    /** Mi nivel de confiabilidad, por qué (últimos eventos) y mis caritas promedio. */
    public function reputacion(Request $request): JsonResponse
    {
        $yo = $request->user();

        return response()->json([
            'reputacion' => Reputacion::resumen(Reputacion::DOMICILIARIO, $yo),
            'eventos' => Reputacion::historial(Reputacion::DOMICILIARIO, $yo),
            'caritas' => Reputacion::caritasPromedio($yo),
        ]);
    }

    /** Tomar un pedido disponible (indicando en cuántos minutos, 1 a 20, lo recojo). */
    public function tomar(Request $request, int $id): JsonResponse
    {
        if ($request->user()->domiciliarioVetado()) {
            return response()->json([
                'message' => 'Tu cuenta de domiciliario está suspendida por baja confiabilidad.',
            ], 403);
        }

        $datos = $request->validate([
            'minutos_recogida' => ['required', 'integer', 'min:1', 'max:15'],
        ]);

        // Update condicional: evita choques si dos lo toman a la vez.
        $afectados = DB::transaction(function () use ($request, $id, $datos) {
            $yo = User::lockForUpdate()->findOrFail($request->user()->id);
            abort_unless($yo->hasRole('domiciliario') && ! $yo->suspendido_at && ! $yo->domiciliarioVetado(), 403, 'Tu cuenta no está habilitada para tomar pedidos.');

            abort_if(EfectivoDomiciliario::bloqueado($yo), 409, 'Tu confiabilidad es menor de 70 puntos. Entrega el efectivo pendiente y espera la confirmación del negocio antes de tomar otro domicilio.');
            abort_unless($yo->en_turno, 409, 'Entra en turno con la moto de arriba para tomar pedidos.');
            // Los primeros minutos el pedido es de los domiciliarios cerca del negocio.
            $pedido = Pedido::with('negocio')->find($id);
            abort_if($pedido && ! OfrecerPedido::visiblePara($pedido, $yo), 409,
                'Este pedido es por ahora para los domiciliarios más cerca del negocio. Si nadie lo toma, te llegará en unos minutos.');

            return Pedido::conCodigoDeConfirmacion(fn (string $codigo) => Pedido::where('id', $id)
                ->where('estado', 'listo')
                ->where('tipo_entrega', 'domicilio')
                ->whereNull('domiciliario_id')
                ->whereNull('oferta_vencida_at')
                ->where('user_id', '!=', $request->user()->id)
                ->sinClientesQueBloquean($request->user()->id)
                ->update([
                    'estado' => 'tomado',
                    'domiciliario_id' => $request->user()->id,
                    'minutos_recogida' => $datos['minutos_recogida'],
                    'tomado_at' => now(),
                    // Se lo dicta al negocio para que le entregue el pedido.
                    'codigo_confirmacion' => $codigo,
                ]));
        });

        if (! $afectados) {
            return response()->json(['message' => 'Ese pedido ya no está disponible (lo tomó otro domiciliario o se canceló).'], 409);
        }

        // Avisa al cliente que ya tiene domiciliario asignado.
        $pedido = Pedido::find($id);
        if ($pedido?->cliente) {
            Push::enviar($pedido->cliente, new EstadoPedidoActualizado($pedido));
        }

        // El código de recogida también le llega a él por WhatsApp.
        if ($pedido) {
            EnviarCodigoPedido::programar($pedido);
        }

        // A los demás se les quita la oferta: ya no pueden tomarlo.
        if ($pedido) {
            OfrecerPedido::retirar($pedido, excepto: $request->user()->id);
        }

        return response()->json(['message' => 'Pedido tomado. Pasa a recogerlo.']);
    }

    /**
     * Devolver un pedido tomado antes de recogerlo: vuelve a estar disponible
     * para los demás. Una vez recogido no hay vuelta atrás.
     */
    public function soltar(Request $request, int $id): JsonResponse
    {
        $yo = $request->user();

        // Update condicional: si el negocio confirma la recogida a la vez, gana uno.
        $afectados = Pedido::where('id', $id)
            ->where('domiciliario_id', $yo->id)
            ->where('estado', 'tomado')
            ->update([
                'estado' => 'listo',
                'domiciliario_id' => null,
                'minutos_recogida' => null,
                'tomado_at' => null,
                'codigo_confirmacion' => null,
            ]);

        if (! $afectados) {
            return response()->json(['message' => 'Ya no puedes soltar este pedido: solo se puede antes de recogerlo.'], 409);
        }

        $pedido = Pedido::find($id);
        OfrecerPedido::aDomiciliarios($pedido, excepto: $yo->id);

        if ($pedido->cliente) {
            Push::enviar($pedido->cliente, new EstadoPedidoActualizado($pedido, [
                'Cambio de domiciliario 🛵',
                'Estamos buscando otro domiciliario para tu pedido.',
            ]));
        }

        if (! UbicacionDomiciliario::debeCompartir($yo)) {
            UbicacionDomiciliario::borrar($yo);
        }

        return response()->json(['message' => 'Soltaste el pedido. Ya está disponible para otros domiciliarios.']);
    }

    /**
     * Sale con el pedido. Si el cliente pagó por transferencia, antes dice si
     * el negocio le dio el domicilio; si no, sale igual y queda anotado que
     * el negocio se lo debe (con aviso al negocio y reporte para el admin).
     */
    public function enCamino(Request $request, int $id): JsonResponse
    {
        $pedido = $this->pedidoMio($request, $id, 'recogido');
        if (! $pedido?->pideConfirmarDomicilio()) {
            return $this->avanzar($pedido, 'en_camino', 'Pedido en camino.');
        }

        $recibido = $request->validate(
            ['domicilio_recibido' => ['required', 'boolean']],
            ['domicilio_recibido.required' => 'Antes de salir, dinos si el negocio te dio el domicilio.'],
        )['domicilio_recibido'];
        $recibido = filter_var($recibido, FILTER_VALIDATE_BOOLEAN);
        $respuesta = $this->avanzar($pedido, 'en_camino', $recibido ? 'Pedido en camino.' : 'Pedido en camino. Anotamos que el negocio te debe el domicilio y le avisamos.', [
            'domicilio_recibido' => $recibido,
            'domicilio_respondido_at' => now(),
        ]);

        if (! $recibido && $respuesta->getStatusCode() === 200) {
            $pedido->refresh();
            $monto = '$'.number_format((float) $pedido->costo_domicilio, 0, ',', '.');
            PedidoReporte::registrar($pedido, 'negocio', 'domicilio_no_entregado', "El domiciliario salió con el pedido y dice que el negocio no le dio el domicilio ({$monto}).", $request->user()->id);
            Push::enviar($pedido->negocio->equipoConPermiso('gestionar_pedidos'), new EstadoPedidoActualizado($pedido, [
                'Domicilio sin entregar',
                "El domiciliario dice que no le diste los {$monto} del domicilio del pedido {$pedido->codigo}. Págaselo: el cliente ya te lo pagó por transferencia.",
            ]));
        }

        return $respuesta;
    }

    /** El negocio ya le pagó el domicilio que le debía (lo confirma el domiciliario). */
    public function domicilioRecibido(Request $request, int $id): JsonResponse
    {
        $pedido = Pedido::whereKey($id)->where('domiciliario_id', $request->user()->id)->first();
        abort_unless($pedido?->negocioDebeDomicilio(), 409, 'Ese pedido no tiene un domicilio pendiente por recibir.');

        $pedido->update(['domicilio_recibido' => true, 'domicilio_respondido_at' => now()]);
        PedidoReporte::where('pedido_id', $pedido->id)->where('tipo', 'domicilio_no_entregado')->whereNull('resuelto_at')
            ->update(['resuelto_at' => now(), 'resuelto_por' => $request->user()->id, 'resolucion' => 'El domiciliario confirmó que el negocio ya le pagó el domicilio.']);

        return response()->json(['message' => 'Listo, quedó anotado que ya te pagaron el domicilio.']);
    }

    public function llegada(Request $request, int $id): JsonResponse
    {
        $pedido = $this->pedidoMio($request, $id, 'en_camino');
        abort_unless($pedido, 409, 'Solo puedes registrar la llegada de una entrega tuya en camino.');
        $marcada = Pedido::whereKey($id)->where('estado', 'en_camino')->whereNull('llegada_at')->update(['llegada_at' => now()]);

        // La primera vez, el cliente se entera aunque no tenga la app abierta.
        if ($marcada && $pedido->cliente) {
            Push::enviar($pedido->cliente, new EstadoPedidoActualizado($pedido->refresh(), ['Tu pedido ya llegó 🛵', 'El domiciliario está en tu puerta. Sal a recibirlo.']));
        }

        return response()->json(['message' => 'Llegada registrada. Contacta al cliente y espera 5 minutos antes de reportarlo como no encontrado.']);
    }

    public function clienteNoEncontrado(Request $request, int $id): JsonResponse
    {
        $pedido = DB::transaction(function () use ($request, $id) {
            $pedido = Pedido::whereKey($id)->where('domiciliario_id', $request->user()->id)->lockForUpdate()->first();
            abort_unless($pedido && $pedido->estado === 'en_camino' && $pedido->llegada_at?->lte(now()->subMinutes(5)), 409, 'Debes registrar tu llegada y esperar 5 minutos para marcar Cliente no encontrado.');
            $pedido->update(['estado' => 'devolviendo', 'cliente_no_encontrado_at' => now(), 'codigo_confirmacion' => null]);
            PedidoReporte::registrar($pedido, 'cliente', 'cliente_no_encontrado', 'El domiciliario esperó al menos 5 minutos desde su llegada y no encontró al cliente.', $request->user()->id);

            return $pedido;
        });
        $aviso = new EstadoPedidoActualizado($pedido, ['Cliente no encontrado', 'El pedido regresa al comercio. El comerciante debe confirmar que lo recibió.']);
        if ($pedido->cliente) {
            Push::enviar($pedido->cliente, $aviso);
        }
        Push::enviar($pedido->negocio->equipoConPermiso('gestionar_pedidos'), $aviso);

        return response()->json(['message' => 'Avisamos al cliente y al comercio. Devuelve el pedido al comercio para que confirme la devolución.']);
    }

    /** Confirma la entrega con el código que le da el cliente (queda la hora exacta). */
    public function entregado(Request $request, int $id): JsonResponse
    {
        $datos = $request->validate(
            ['codigo' => ['required', 'digits:4']],
            ['codigo.required' => 'Pídele el código al cliente.', 'codigo.digits' => 'El código tiene 4 dígitos.'],
        );

        $pedido = $this->pedidoMio($request, $id, 'en_camino');

        if ($pedido && ! hash_equals((string) $pedido->codigo_confirmacion, $datos['codigo'])) {
            throw ValidationException::withMessages(['codigo' => ['Ese no es el código del cliente. Pídeselo de nuevo.']]);
        }

        // Ya se usó: queda libre para otro pedido.
        return $this->avanzar($pedido, 'entregado', '¡Entrega completada!', ['codigo_confirmacion' => null]);
    }

    /**
     * Reportar una novedad (lluvia, tráfico, se varó la moto...) de una
     * entrega en curso. Justifica una demora: no resta confiabilidad, y el
     * cliente y el negocio la ven.
     */
    public function novedad(Request $request, int $id): JsonResponse
    {
        $datos = $request->validate([
            'novedad' => ['required', 'string', 'max:255'],
        ]);

        $pedido = Pedido::where('id', $id)
            ->where('domiciliario_id', $request->user()->id)
            ->whereIn('estado', Pedido::EN_RUTA)
            ->first();

        if (! $pedido) {
            return response()->json(['message' => 'Solo puedes reportar novedades de tus entregas en curso.'], 409);
        }

        $pedido->update(['novedad' => trim($datos['novedad']), 'novedad_at' => now()]);

        return response()->json(['message' => 'Novedad reportada. El cliente ya la puede ver.']);
    }

    public function ocupado(Request $request, int $id): JsonResponse
    {
        $pedido = DB::transaction(function () use ($request, $id) {
            $yo = User::lockForUpdate()->findOrFail($request->user()->id);
            abort_if(($yo->reputacion_domiciliario ?? config('reputacion.inicial')) < 70, 403, 'Necesitas al menos 70 puntos de confiabilidad para enviar este aviso.');
            $pedido = Pedido::whereKey($id)->where('domiciliario_id', $yo->id)->lockForUpdate()->firstOrFail();
            abort_unless($pedido->efectivoPendienteAlNegocio(), 409, 'Este pedido no tiene efectivo pendiente.');
            abort_if($pedido->efectivo_ocupado_at !== null, 409, 'Ya avisaste al negocio.');
            $pedido->update(['efectivo_ocupado_at' => now()]);

            return $pedido;
        });
        Push::enviar($pedido->negocio->equipoConPermiso('gestionar_pedidos'), new EstadoPedidoActualizado($pedido, [
            'Domiciliario ocupado',
            "El domiciliario del pedido #{$pedido->codigo} está un poco ocupado y pronto irá al negocio a entregar el efectivo.",
        ]));

        return response()->json(['message' => 'Aviso enviado al negocio.']);
    }

    /** Un pedido MÍO que esté en el estado $desde (o null). */
    private function pedidoMio(Request $request, int $id, string $desde): ?Pedido
    {
        return Pedido::where('id', $id)
            ->where('domiciliario_id', $request->user()->id)
            ->where('estado', $desde)
            ->first();
    }

    /** Avanza el pedido al estado siguiente y guarda cuándo pasó. */
    private function avanzar(?Pedido $pedido, string $hacia, string $msg, array $ademas = []): JsonResponse
    {
        if (! $pedido) {
            return response()->json(['message' => 'No se puede actualizar ese pedido.'], 409);
        }

        // Marca de tiempo del estado (en_camino_at, entregado_at).
        $afectados = Pedido::whereKey($pedido->id)->where('estado', $pedido->estado)
            ->where('domiciliario_id', $pedido->domiciliario_id)
            ->update(['estado' => $hacia, "{$hacia}_at" => now(), ...$ademas]);
        if (! $afectados) {
            return response()->json(['message' => 'El pedido cambió. Actualiza tus entregas.'], 409);
        }
        $pedido->refresh();

        // Avisa al cliente del nuevo estado (en camino / entregado).
        if ($pedido->cliente) {
            Push::enviar($pedido->cliente, new EstadoPedidoActualizado($pedido));
        }

        return response()->json(['message' => $msg]);
    }

    /** Forma JSON de un pedido para la app. */
    /** @var int[] clientes que bloquearon al domiciliario (ver entregas()). */
    private array $bloqueadores = [];

    private function map(Pedido $p): array
    {
        $veNegocio = $p->domiciliarioVeDondeRecoger(request()->user());

        return [
            'id' => $p->id,
            'codigo' => $p->codigo,
            'estado' => $p->estado,
            'estado_label' => $p->estadoLabel(),
            'subtotal' => (float) $p->subtotal,
            'costo_domicilio' => (float) $p->costo_domicilio,
            'total' => (float) $p->total,
            'metodo_pago' => $p->metodo_pago,
            // Lo que el domiciliario le cobra al cliente al entregar.
            'efectivo_pendiente' => $p->efectivoPendienteAlNegocio(),
            'efectivo_ocupado_at' => $p->efectivo_ocupado_at?->toIso8601String(),
            'puede_avisar_ocupado' => $p->efectivoPendienteAlNegocio() && ! $p->efectivo_ocupado_at && (request()->user()->reputacion_domiciliario ?? config('reputacion.inicial')) >= 70,
            // Por transferencia, 0: solo llega a los domiciliarios con el pago ya confirmado.
            'cobrar' => $p->aCobrar(),
            // Con qué billete paga el cliente (null = el valor exacto): el cambio que lleva.
            'paga_con' => $p->metodo_pago === 'efectivo' && $p->paga_con !== null ? (float) $p->paga_con : null,
            // Por transferencia, el negocio le entrega el domicilio al recoger.
            'domicilio_lo_entrega_negocio' => $p->domicilioLoEntregaNegocio(),
            // Antes de salir dice si se lo dieron; si no, el negocio se lo debe.
            'pide_confirmar_domicilio' => $p->pideConfirmarDomicilio(),
            'domicilio_recibido' => $p->domicilio_recibido,
            'negocio_debe_domicilio' => $p->negocioDebeDomicilio(),
            'minutos_recogida' => $p->minutos_recogida,
            // Se lo dicta al negocio al llegar por el pedido.
            'codigo_recogida' => $p->estado === 'tomado' ? $p->codigo_confirmacion : null,
            'fecha_entrega' => $p->entregado_at?->format('d/m/Y H:i'),
            'direccion_entrega' => $p->domiciliario_id === request()->user()->id && in_array($p->estado, ['tomado', 'recogido', 'en_camino'], true) ? $p->direccion_entrega : '',
            // Antes de tomarlo solo ve el barrio: sabe hacia dónde va sin la dirección exacta.
            'barrio_entrega' => $p->barrioEntrega(),
            // Cómo llegar, en palabras del cliente: solo para quien lleva el pedido.
            'entrega_indicaciones' => $p->domiciliario_id === request()->user()->id && in_array($p->estado, ['tomado', 'recogido', 'en_camino'], true) ? $p->entrega_indicaciones : null,
            // Punto exacto de la entrega, solo para quien lleva el pedido.
            'entrega_ubicacion' => $p->domiciliario_id === request()->user()->id && in_array($p->estado, ['tomado', 'recogido', 'en_camino'], true) ? $p->puntoEntrega() : null,
            'entrega_fotos' => $p->domiciliario_id === request()->user()->id && in_array($p->estado, ['tomado', 'recogido', 'en_camino'], true)
                ? collect($p->entrega_fotos ?? [])->mapWithKeys(fn ($path, $tipo) => [$tipo => '/api/pedidos/'.$p->id.'/fotos-entrega/'.$tipo])->all() : null,
            // El teléfono del cliente solo lo ve quien lleva el pedido.
            'telefono_contacto' => in_array($p->estado, Pedido::EN_RUTA, true) ? $p->telefono_contacto : null,
            'novedad' => $p->novedad,
            'llegada_at' => $p->llegada_at?->toIso8601String(),
            'segundos_para_reportar_ausencia' => $p->segundosParaReportarAusencia(),
            'negocio' => $p->negocio ? [
                'nombre' => $p->negocio->nombre,
                // El vendedor trabaja desde su casa: antes de tomarlo (y al terminar) solo el barrio.
                'direccion' => $veNegocio ? $p->negocio->direccion
                    : implode(' · ', array_filter([
                        $p->negocio->barrio ? 'Barrio '.$p->negocio->barrio : 'Casa del vendedor',
                        $p->domiciliario_id === null ? 'ves la dirección al tomarlo' : null,
                    ])),
                'desde_casa' => (bool) $p->negocio->desde_casa,
                'telefono' => $p->negocio->telefono,
                // Su foto, para el pin del mapa de la entrega.
                'imagen' => $p->negocio->imagen ? '/storage/'.$p->negocio->imagen : null,
                // Para abrir "Cómo llegar" en Google Maps.
                'lat' => $veNegocio ? $p->negocio->lat : null,
                'lng' => $veNegocio ? $p->negocio->lng : null,
            ] : ($p->negocio_nombre ? [
                // El negocio fue eliminado: del historial solo queda su nombre.
                'nombre' => $p->negocio_nombre, 'direccion' => null, 'telefono' => null, 'lat' => null, 'lng' => null,
            ] : null),
            'cliente' => $p->relationLoaded('cliente') && $p->cliente
                && (in_array($p->estado, Pedido::EN_RUTA, true) || ! in_array($p->user_id, $this->bloqueadores, true))
                ? ['name' => $p->cliente->nombre_completo] : null,
            'items' => $p->items->map(fn ($i) => ['nombre' => $i->nombre, 'unidad_medida' => $i->unidad_medida, 'cantidad' => $i->cantidad]),
        ];
    }
}
