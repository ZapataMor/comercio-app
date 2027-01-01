<?php

namespace App\Support;

use App\Models\Ajuste;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\Solicitud;
use App\Models\SolicitudNegocio;
use App\Models\SolicitudOferta;
use App\Models\User;
use App\Notifications\AvisoSolicitud;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Lo común de las consultas abiertas («¿Qué necesitas?»): a qué negocios les
 * llegan, cómo las ve cada quien, cerrar las vencidas, convertir la oferta
 * elegida en pedido y los avisos.
 *
 * Reglas que no se ven en el código:
 *  - Las ofertas se muestran en el orden en que llegaron, no por precio: la
 *    persona elige la que prefiera.
 *  - Ningún negocio ve las ofertas de los demás, ni el nombre o el celular de
 *    la persona: solo el barrio y a qué distancia está. Al elegirlo, recibe un
 *    pedido normal con los datos de entrega.
 *  - Vitrina no cobra nada: el pedido se paga en efectivo o por transferencia
 *    directa al negocio.
 */
class Solicitudes
{
    public static function config(string $tipo, string $clave): mixed
    {
        return config("solicitudes.tipos.{$tipo}.{$clave}");
    }

    /** «droguería» / «tienda» (o en plural): para los textos de cada tipo. */
    public static function nombre(string $tipo, bool $plural = false): string
    {
        return (string) self::config($tipo, $plural ? 'negocios' : 'negocio');
    }

    public static function esMercado(Solicitud $s): bool
    {
        return $s->tipo === 'mercado';
    }

    /** Si ya pasó su tiempo sin elegir, se cierra y las ofertas quedan «no elegida». */
    public static function vencer(Solicitud $s): Solicitud
    {
        if ($s->vencida()) {
            DB::transaction(function () use ($s) {
                $s->update(['estado' => 'vencida', 'cerrada_at' => now()]);
                $s->ofertas()->where('estado', 'pendiente')->update(['estado' => 'no_elegida']);
            });
            EnVivo::solicitud($s);
        }

        return $s;
    }

    /** Cierra las vencidas de esta persona (al pedir otra o al ver las suyas). */
    public static function vencerDe(User $u): void
    {
        Solicitud::where('user_id', $u->id)->where('estado', 'abierta')->where('expira_at', '<=', now())
            ->get()->each(fn (Solicitud $s) => self::vencer($s));
    }

    /**
     * Negocios abiertos del tipo de la consulta, cerca del punto, que no sean
     * de la persona ni estén en pausa por reportes. Del más cercano al más lejano.
     *
     * @return Collection<int, array{negocio: Negocio, distancia_m: int}>
     */
    public static function negociosCerca(string $tipo, float $lat, float $lng, User $persona): Collection
    {
        $radio = (float) config('solicitudes.radio_km');

        return Negocio::query()->publicos()
            ->where('activo', true)
            ->whereNotNull('lat')->whereNotNull('lng')
            ->whereHas('tiposNegocio', fn ($q) => $q->whereIn('nombre', (array) self::config($tipo, 'tipo_negocio')))
            ->whereDoesntHave('miembros', fn ($q) => $q->where('users.id', $persona->id))
            ->whereNotIn('id', self::negociosEnPausa())
            ->get()
            ->map(fn (Negocio $n) => ['negocio' => $n, 'distancia_m' => (int) round(TiempoEntrega::km($lat, $lng, $n->lat, $n->lng) * 1000)])
            ->filter(fn ($d) => $d['distancia_m'] <= $radio * 1000)
            ->sortBy('distancia_m')
            ->values();
    }

    /**
     * Los que juntaron varios reportes («precio absurdo», «no era lo que
     * pedí») hace poco: dejan de recibir consultas un tiempo.
     *
     * @return list<int>
     */
    public static function negociosEnPausa(): array
    {
        return SolicitudOferta::query()
            ->whereNotNull('reportada_at')
            ->where('reportada_at', '>=', now()->subDays((int) config('solicitudes.dias_reportes')))
            ->groupBy('negocio_id')
            ->havingRaw('count(*) >= ?', [(int) config('solicitudes.reportes_para_pausar')])
            ->pluck('negocio_id')->map(fn ($id) => (int) $id)->all();
    }

    /** ¿Este negocio recibe consultas de algún tipo? (Para mostrarle la bandeja.) */
    public static function tiposDe(Negocio $negocio): array
    {
        $nombres = $negocio->tiposNegocio->pluck('nombre')->all();

        return collect(config('solicitudes.tipos'))
            ->when(! Droguerias::activas(), fn ($t) => $t->except('drogueria'))
            ->filter(fn ($t) => array_intersect((array) $t['tipo_negocio'], $nombres) !== [])
            ->keys()->values()->all();
    }

    /**
     * «Tu lista se cierra en 5 minutos»: a quien tiene ofertas y no ha elegido,
     * una sola vez. Sin ofertas no se avisa: no habría nada que hacer.
     */
    public static function avisarCierre(): int
    {
        $avisadas = 0;
        Solicitud::where('tipo', 'mercado')->where('estado', 'abierta')
            ->where('expira_at', '>', now())
            ->where('expira_at', '<=', now()->addMinutes((int) config('solicitudes.minutos_aviso_cierre')))
            ->whereHas('ofertas', fn ($q) => $q->where('estado', 'pendiente'))
            ->with('user')->get()
            ->each(function (Solicitud $s) use (&$avisadas) {
                if (! $s->user || ! Cache::add("solicitud-cierre:{$s->id}", true, 3600)) {
                    return;
                }
                $minutos = max(1, (int) ceil(now()->diffInSeconds($s->expira_at) / 60));
                $ofertas = $s->ofertas()->where('estado', 'pendiente')->count();
                self::avisar($s->user, $s,
                    'Tu lista se cierra en '.$minutos.' minuto'.($minutos === 1 ? '' : 's').' '.self::config($s->tipo, 'emoji'),
                    $ofertas === 1 ? 'Tienes 1 oferta esperando. Mírala y decide.' : 'Tienes '.$ofertas.' ofertas esperando. Compáralas y elige.',
                    'solicitud_cliente');
                $avisadas++;
            });

        return $avisadas;
    }

    /** Ofertas que cuentan para el máximo: las que siguen en pie. */
    public static function ofertasVigentes(Solicitud $s): int
    {
        return $s->ofertas()->whereIn('estado', ['pendiente', 'elegida'])->count();
    }

    /** Minutos aproximados hasta la puerta: lo que tarda en prepararlo y el camino en moto. */
    public static function minutosEntrega(Negocio $n, Solicitud $s): int
    {
        return (int) $n->tiempo_preparacion
            + (int) TiempoEntrega::minutos(['lat' => $n->lat, 'lng' => $n->lng], ['lat' => $s->lat, 'lng' => $s->lng]);
    }

    /**
     * Las respuestas a las preguntas rápidas, con su texto (droguería), o la
     * lista con la nota y si acepta otra marca (mercado).
     */
    public static function datos(Solicitud $s): array
    {
        $d = $s->datos ?? [];

        return [
            'para' => $d['para'] ?? null,
            'para_texto' => isset($d['para']) ? (Solicitud::PARA[$d['para']] ?? null) : null,
            'alergias' => $d['alergias'] ?? null,
            'desde' => $d['desde'] ?? null,
            'desde_texto' => isset($d['desde']) ? (Solicitud::DESDE[$d['desde']] ?? null) : null,
            'lista' => $d['lista'] ?? null,
            'nota' => $d['nota'] ?? null,
            'acepta_reemplazos' => (bool) ($d['acepta_reemplazos'] ?? false),
        ];
    }

    /** Una oferta como la ve la persona que consultó. */
    public static function ofertaParaCliente(SolicitudOferta $o, int $orden, Solicitud $s): array
    {
        $n = $o->negocio;

        return [
            'id' => $o->id,
            // 1 = la primera que llegó.
            'orden' => $orden,
            'estado' => $o->estado,
            'negocio' => [
                'id' => $n->id,
                'nombre' => $n->nombre,
                'imagen' => $n->imagen ? '/storage/'.$n->imagen : null,
                'barrio' => $n->barrio,
                'resenas' => Resenas::resumen($n),
                'abierto' => (bool) $n->activo,
                'hace_domicilios' => $o->costo_domicilio !== null,
                'acepta_transferencia' => $n->aceptaTransferencia(),
            ],
            'lineas' => $o->lineas,
            // Lista de mercado: cuántos tiene, qué le falta y cuántos cambió de marca.
            'cobertura' => self::esMercado($s) ? ConsultaMercado::cobertura($s, $o->lineas) : null,
            'subtotal' => $o->subtotal,
            'costo_domicilio' => $o->costo_domicilio,
            'total' => $o->subtotal + (int) $o->costo_domicilio,
            'minutos' => $o->minutos,
            // Quien vende desde su casa: de a 500 m, para que no se saque dónde vive
            // preguntando desde varias direcciones.
            'distancia_m' => $n->desde_casa ? (int) max(500, ceil($o->distancia_m / 500) * 500) : $o->distancia_m,
            'mensaje' => $o->mensaje,
            'reportada' => $o->reportada_at !== null,
            'creada_at' => $o->created_at?->toIso8601String(),
        ];
    }

    /**
     * La consulta como la ve quien la hizo. Las ofertas, en el orden en que
     * llegaron. Las retiradas y las que reportó no se ven.
     */
    public static function paraCliente(Solicitud $s): array
    {
        $ofertas = $s->ofertas()->whereIn('estado', ['pendiente', 'elegida', 'no_elegida'])
            ->with('negocio')->orderBy('created_at')->orderBy('id')->get();

        return [
            'id' => $s->id,
            'tipo' => $s->tipo,
            'estado' => $s->estado,
            'texto' => $s->texto,
            'datos' => self::datos($s),
            'tiene_formula' => $s->formula_foto !== null,
            'barrio' => $s->barrio,
            'negocios_avisados' => $s->destinos()->count(),
            // Las que dijeron «No lo tengo».
            'negocios_sin' => $s->destinos()->whereNotNull('descartada_at')->count(),
            'max_ofertas' => (int) config('solicitudes.max_ofertas'),
            'ofertas' => $ofertas->values()->map(fn (SolicitudOferta $o, int $i) => self::ofertaParaCliente($o, $i + 1, $s))->all(),
            'oferta_id' => $s->oferta_id,
            'pedido_id' => $s->pedido_id,
            'expira_at' => $s->expira_at->toIso8601String(),
            'creada_at' => $s->created_at?->toIso8601String(),
        ];
    }

    /**
     * La consulta como la ve un negocio al que le llegó: sin el nombre ni el
     * celular de la persona, y sin las ofertas de los demás (solo cuántas van).
     */
    public static function paraNegocio(Solicitud $s, SolicitudNegocio $destino, ?SolicitudOferta $mia, bool $conSugeridos = false): array
    {
        $vigentes = self::ofertasVigentes($s);
        $estado = match (true) {
            $s->abierta() && ! $s->vencida() => 'abierta',
            $s->estado === 'elegida' && $mia && $s->oferta_id === $mia->id => 'te_eligieron',
            $s->estado === 'elegida' => 'eligio_otra',
            default => 'cerrada',
        };

        return [
            'id' => $s->id,
            'tipo' => $s->tipo,
            'estado' => $estado,
            'texto' => $s->texto,
            'datos' => self::datos($s),
            'tiene_formula' => $s->formula_foto !== null,
            'barrio' => $s->barrio,
            'distancia_m' => $destino->distancia_m,
            'descartada' => $destino->descartada_at !== null,
            'ofertas' => $vigentes,
            // Ya no caben más (salvo cambiar la propia).
            'llena' => $vigentes >= (int) config('solicitudes.max_ofertas') && $mia?->estado !== 'pendiente',
            'mi_oferta' => $mia && in_array($mia->estado, ['pendiente', 'elegida', 'no_elegida', 'reportada'], true) ? [
                'id' => $mia->id,
                'estado' => $mia->estado,
                'lineas' => $mia->lineas,
                'cobertura' => self::esMercado($s) ? ConsultaMercado::cobertura($s, $mia->lineas) : null,
                'subtotal' => $mia->subtotal,
                'costo_domicilio' => $mia->costo_domicilio,
                'minutos' => $mia->minutos,
                'mensaje' => $mia->mensaje,
            ] : null,
            // El pedido que salió de mi oferta.
            'pedido_id' => $estado === 'te_eligieron' ? $s->pedido_id : null,
            'sugeridos' => $conSugeridos && ! self::esMercado($s) ? ConsultaDrogueria::sugeridos($destino->negocio, $s)->all() : null,
            // Mercado: cada producto de la lista con los de mi catálogo que se le parecen.
            'sugeridos_lista' => $conSugeridos && self::esMercado($s) ? ConsultaMercado::sugeridos($destino->negocio, $s) : null,
            'expira_at' => $s->expira_at->toIso8601String(),
            'creada_at' => $s->created_at?->toIso8601String(),
        ];
    }

    /**
     * La oferta elegida se vuelve un pedido ya aceptado: el negocio se
     * comprometió al ofrecerlo. Va dentro de una transacción con la consulta
     * y la oferta bloqueadas.
     *
     * @param  array{metodo_pago: string, tipo_entrega: string, telefono_contacto: string, paga_con: float|null}  $datos
     */
    public static function crearPedido(Solicitud $s, SolicitudOferta $o, Negocio $negocio, User $cliente, array $datos, $direccion): Pedido
    {
        $aDomicilio = $datos['tipo_entrega'] === 'domicilio';
        $domicilio = $aDomicilio ? (int) $o->costo_domicilio : 0;
        $subtotal = (int) $o->subtotal;
        $transferencia = $datos['metodo_pago'] === 'transferencia';

        $pedido = Pedido::create([
            'negocio_id' => $negocio->id,
            'user_id' => $cliente->id,
            'estado' => 'aceptado',
            'aceptado_at' => now(),
            'metodo_pago' => $datos['metodo_pago'],
            'tipo_entrega' => $datos['tipo_entrega'],
            'pago_estado' => $transferencia ? 'por_pagar' : null,
            'paga_con' => $datos['paga_con'],
            'subtotal' => $subtotal,
            'descuento' => 0,
            'costo_domicilio' => $domicilio,
            'total' => $subtotal + $domicilio,
            'direccion_entrega' => $direccion ? $direccion->direccion.' - Barrio '.$direccion->barrio : Pedido::textoRecoger($negocio),
            'entrega_indicaciones' => $direccion?->indicaciones,
            'entrega_fotos' => $direccion?->fotos,
            'entrega_lat' => $direccion?->lat,
            'entrega_lng' => $direccion?->lng,
            'telefono_contacto' => $datos['telefono_contacto'],
            'minutos_preparacion' => $negocio->tiempo_preparacion,
        ]);

        foreach ($o->lineas as $l) {
            $pedido->items()->create([
                'producto_id' => $l['producto_id'] ?? null,
                'nombre' => $l['nombre'],
                'precio' => $l['precio'],
                'cantidad' => $l['cantidad'],
                'unidad_medida' => $l['unidad_medida'] ?? 'unidad',
                'opciones' => null,
            ]);
        }

        $o->update(['estado' => 'elegida']);
        $s->ofertas()->whereKeyNot($o->id)->where('estado', 'pendiente')->update(['estado' => 'no_elegida']);
        $s->update(['estado' => 'elegida', 'oferta_id' => $o->id, 'pedido_id' => $pedido->id, 'elegida_at' => now(), 'cerrada_at' => now()]);

        return $pedido;
    }

    /** Quienes del equipo atienden pedidos: a ellos les llegan las consultas. */
    public static function equipo(Negocio $n): Collection
    {
        return $n->miembrosActivos()->get()->filter(fn (User $m) => $n->puede($m, 'gestionar_pedidos'))->values();
    }

    /** Push sin romper nada si falla. */
    public static function avisar(mixed $destinatarios, Solicitud $s, string $titulo, string $cuerpo, string $tipo, ?int $negocioId = null, ?int $pedidoId = null): void
    {
        Push::enviar($destinatarios, new AvisoSolicitud($s, $titulo, $cuerpo, $tipo, $negocioId, $pedidoId));
    }

    public static function pesos(int $n): string
    {
        return '$'.number_format($n, 0, ',', '.');
    }
}
