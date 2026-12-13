<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Ajuste;
use App\Models\Negocio;
use App\Models\Solicitud;
use App\Models\SolicitudNegocio;
use App\Models\SolicitudOferta;
use App\Support\Busqueda;
use App\Support\ConsultaDrogueria;
use App\Support\ConsultaMercado;
use App\Support\Solicitudes;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Consultas abiertas, lado del NEGOCIO: la bandeja de lo que piden cerca, y
 * ofrecer productos con un toque (sugeridos de su propio catálogo). Las
 * tiendas cotizan listas de mercado producto por producto. Ve el
 * barrio y la distancia, nunca el nombre ni el celular de la persona, ni lo
 * que ofrecen los demás.
 */
class SolicitudNegocioController extends Controller
{
    /** De todos mis negocios que reciben consultas: cuántas esperan respuesta (para el Inicio). */
    public function mios(Request $request): JsonResponse
    {
        $yo = $request->user();
        $negocios = $yo->negociosActivos()->with('tiposNegocio')->get()
            ->filter(fn (Negocio $n) => $n->puede($yo, 'gestionar_pedidos') && Solicitudes::tiposDe($n) !== []);

        return response()->json(['negocios' => $negocios->map(fn (Negocio $n) => [
            'negocio_id' => $n->id,
            'nombre' => $n->nombre,
            'abierto' => (bool) $n->activo,
            // drogueria, mercado: para el ícono y el texto del Inicio.
            'tipos' => Solicitudes::tiposDe($n),
            'por_responder' => $this->porResponder($n)->count(),
        ])->values()]);
    }

    /** La bandeja: las abiertas sin responder, y lo que ya respondí hoy. */
    public function index(Request $request, Negocio $negocio): JsonResponse
    {
        $this->autorizar($request, $negocio);

        $porResponder = $this->porResponder($negocio)->with('solicitud')->get();
        $respondidas = SolicitudOferta::where('negocio_id', $negocio->id)
            ->where('created_at', '>=', now()->subDay())
            ->with('solicitud')->latest('id')->limit(30)->get();
        $destinos = SolicitudNegocio::where('negocio_id', $negocio->id)
            ->whereIn('solicitud_id', $respondidas->pluck('solicitud_id'))->get()->keyBy('solicitud_id');
        $respondidas->pluck('solicitud')->each(fn (Solicitud $s) => Solicitudes::vencer($s));

        return response()->json([
            'recibe' => Solicitudes::tiposDe($negocio) !== [],
            'abierto' => (bool) $negocio->activo,
            'por_responder' => $porResponder->map(fn (SolicitudNegocio $d) => Solicitudes::paraNegocio($d->solicitud, $d, null))->values(),
            'respondidas' => $respondidas->filter(fn ($o) => $destinos->has($o->solicitud_id))
                ->map(fn (SolicitudOferta $o) => Solicitudes::paraNegocio($o->solicitud, $destinos[$o->solicitud_id], $o))->values(),
        ]);
    }

    /**
     * Una consulta, con los productos de mi catálogo que le sirven. Con
     * ?buscar= trae además los de mi catálogo que se llaman así (quien solo
     * atiende pedidos no ve la lista de productos).
     */
    public function show(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        $this->autorizar($request, $negocio);
        [$s, $destino] = $this->consulta($negocio, $id);
        $mia = $s->ofertas()->where('negocio_id', $negocio->id)->first();
        $buscar = trim((string) ($request->validate(['buscar' => ['nullable', 'string', 'max:80']])['buscar'] ?? ''));

        if ($buscar !== '') {
            $q = $negocio->productos()->where('disponible', true)->where('precio', '>', 0);
            Busqueda::contieneTodos($q, 'productos.busqueda', Busqueda::terminos($buscar));

            return response()->json(['encontrados' => $q->orderBy('nombre')->limit(15)->get()
                ->map(fn ($p) => ConsultaDrogueria::producto($p))->values()]);
        }

        return response()->json([
            'solicitud' => Solicitudes::paraNegocio(Solicitudes::vencer($s), $destino, $mia, true),
            'costo_domicilio' => $negocio->hace_domicilios ? Ajuste::tarifaDomicilio() : null,
            'minutos' => Solicitudes::minutosEntrega($negocio, $s),
        ]);
    }

    /**
     * Ofrecer (o cambiar mi oferta mientras no haya elegido). En una lista de
     * mercado, cada línea dice a qué producto de la lista responde (`item`) y
     * si es otra marca (`reemplazo`); lo que no cotice queda como «me falta».
     */
    public function ofertar(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        $this->autorizar($request, $negocio);
        [$consulta] = $this->consulta($negocio, $id);
        $mercado = Solicitudes::esMercado($consulta);
        $lista = $consulta->datos['lista'] ?? [];
        $maxLineas = $mercado ? count($lista) : (int) Solicitudes::config($consulta->tipo, 'max_lineas');
        if (is_string($request->input('mensaje'))) {
            $request->merge(['mensaje' => trim(preg_replace('/\s+/', ' ', $request->input('mensaje'))) ?: null]);
        }
        $reglasLista = $mercado ? [
            'lineas.*.item' => ['required', 'integer', 'min:0', 'max:'.max(0, count($lista) - 1), 'distinct'],
            'lineas.*.reemplazo' => ['sometimes', 'boolean'],
        ] : [];
        $datos = $request->validate([
            'lineas' => ['required', 'array', 'min:1', 'max:'.$maxLineas],
            'lineas.*.producto_id' => ['nullable', 'integer'],
            'lineas.*.nombre' => ['required_without:lineas.*.producto_id', 'nullable', 'string', 'min:2', 'max:120'],
            'lineas.*.precio' => ['required', 'integer', 'min:100', 'max:5000000'],
            'lineas.*.cantidad' => ['required', 'integer', 'min:1', 'max:'.($mercado ? 99 : 20)],
            'mensaje' => ['nullable', 'string', 'max:300'],
        ] + $reglasLista, [
            'lineas.required' => $mercado ? 'Cotiza al menos un producto de la lista.' : 'Agrega al menos un producto.',
            'lineas.min' => $mercado ? 'Cotiza al menos un producto de la lista.' : 'Agrega al menos un producto.',
            'lineas.max' => 'Ofrece máximo '.$maxLineas.' productos.',
            'lineas.*.nombre.required_without' => 'Escribe el nombre del producto.',
            'lineas.*.precio.required' => 'Escribe el precio de cada producto.',
            'lineas.*.precio.min' => 'Revisa el precio: es muy bajo.',
            'lineas.*.precio.max' => 'Revisa el precio: es muy alto.',
            'lineas.*.item.required' => 'Cada precio debe ser de un producto de la lista.',
            'lineas.*.item.distinct' => 'Cotiza cada producto de la lista una sola vez.',
        ]);
        abort_unless($negocio->activo, 409, 'Abre tu negocio para responder consultas.');
        if ($mercado && empty($consulta->datos['acepta_reemplazos'])
            && collect($datos['lineas'])->contains(fn ($l) => ! empty($l['reemplazo']))) {
            throw ValidationException::withMessages(['lineas' => 'Esta persona no acepta otras marcas: si no tienes la que pidió, déjala como «no la tengo».']);
        }

        // Los del catálogo se copian con su nombre y su unidad; los demás, como los escribió.
        $ids = collect($datos['lineas'])->pluck('producto_id')->filter()->unique();
        $productos = $negocio->productos()->whereIn('id', $ids)->get()->keyBy('id');
        $lineas = collect($datos['lineas'])->map(function (array $l, int $i) use ($productos, $mercado) {
            $p = isset($l['producto_id']) ? $productos->get($l['producto_id']) : null;
            if (isset($l['producto_id']) && ! $p) {
                throw ValidationException::withMessages(["lineas.{$i}.producto_id" => 'Ese producto ya no está en tu catálogo.']);
            }

            return [
                'producto_id' => $p?->id,
                'nombre' => $p ? $p->nombre : Str::limit(trim($l['nombre']), 120, ''),
                'precio' => (int) $l['precio'],
                'cantidad' => (int) $l['cantidad'],
                'unidad_medida' => $p?->unidad_medida ?? 'unidad',
            ] + ($mercado ? ['item' => (int) $l['item'], 'reemplazo' => (bool) ($l['reemplazo'] ?? false)] : []);
        })
            // En el orden de la lista de la persona.
            ->sortBy(fn ($l) => $l['item'] ?? 0)->values()->all();
        $subtotal = collect($lineas)->sum(fn ($l) => $l['precio'] * $l['cantidad']);

        [$s, $oferta, $nueva] = DB::transaction(function () use ($request, $negocio, $id, $lineas, $subtotal, $datos) {
            $s = Solicitud::lockForUpdate()->findOrFail($id);
            $destino = SolicitudNegocio::where('solicitud_id', $s->id)->where('negocio_id', $negocio->id)->first();
            abort_unless($destino, 404);
            abort_unless($s->abierta() && ! $s->vencida(), 409, 'Esta consulta ya se cerró.');
            $mia = $s->ofertas()->where('negocio_id', $negocio->id)->lockForUpdate()->first();
            abort_if($mia && $mia->estado === 'reportada', 409, 'La persona reportó tu oferta: ya no puedes cambiarla.');
            if (! $mia || $mia->estado !== 'pendiente') {
                abort_if(Solicitudes::ofertasVigentes($s) >= (int) config('solicitudes.max_ofertas'), 409,
                    'Esta persona ya recibió todas las ofertas que caben. ¡Responde más rápido la próxima!');
            }
            $valores = [
                'user_id' => $request->user()->id,
                'estado' => 'pendiente',
                'lineas' => $lineas,
                'subtotal' => $subtotal,
                'costo_domicilio' => $negocio->hace_domicilios ? Ajuste::tarifaDomicilio() : null,
                'minutos' => Solicitudes::minutosEntrega($negocio, $s),
                'distancia_m' => $destino->distancia_m,
                'mensaje' => $datos['mensaje'] ?? null,
            ];
            $nueva = ! $mia || $mia->estado !== 'pendiente';
            if ($mia) {
                $mia->update($valores);
                // Si la había retirado, vuelve a la fila por el final.
                if ($nueva) {
                    $mia->forceFill(['created_at' => now()])->save();
                }
            } else {
                $mia = $s->ofertas()->create($valores + ['negocio_id' => $negocio->id]);
            }
            $destino->update(['descartada_at' => null]);

            return [$s, $mia, $nueva];
        });

        if ($nueva) {
            $total = $oferta->subtotal + (int) $oferta->costo_domicilio;
            $vigentes = Solicitudes::ofertasVigentes($s);
            $emoji = Solicitudes::config($s->tipo, 'emoji');
            if ($vigentes === 1) {
                $que = $mercado
                    ? $negocio->nombre.' tiene '.count($oferta->lineas).' de '.count($lista).' productos de tu lista por '.Solicitudes::pesos($total).'.'
                    : $negocio->nombre.' te ofrece '.$oferta->lineas[0]['nombre'].(count($oferta->lineas) > 1 ? ' y más' : '').' por '.Solicitudes::pesos($total).'.';
                Solicitudes::avisar($s->user, $s, 'Llegó la primera oferta '.$emoji, $que, 'solicitud_cliente');
            } elseif (Cache::add("solicitud-ofertas:{$s->id}", true, 60)) {
                // Un aviso por minuto: con varias ofertas seguidas no suena cada vez.
                Solicitudes::avisar($s->user, $s, 'Tienes '.$vigentes.' ofertas '.$emoji, 'Compáralas y elige la que prefieras.', 'solicitud_cliente');
            }
        }
        $destino = SolicitudNegocio::where('solicitud_id', $s->id)->where('negocio_id', $negocio->id)->first();

        return response()->json([
            'solicitud' => Solicitudes::paraNegocio($s->fresh(), $destino, $oferta->fresh()),
            'message' => $nueva ? '¡Oferta enviada! Te avisamos si te eligen.' : 'Cambiamos tu oferta.',
        ]);
    }

    /** Retirar mi oferta (se me acabó, me equivoqué). */
    public function retirar(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        $this->autorizar($request, $negocio);
        [$s, $destino] = $this->consulta($negocio, $id);
        $mia = $s->ofertas()->where('negocio_id', $negocio->id)->where('estado', 'pendiente')->first();
        abort_unless($mia, 409, 'No tienes una oferta en espera en esta consulta.');
        $mia->update(['estado' => 'retirada']);

        return response()->json(['solicitud' => Solicitudes::paraNegocio($s, $destino, $mia)]);
    }

    /** «No lo tengo»: sale de mi bandeja. */
    public function descartar(Request $request, Negocio $negocio, int $id): JsonResponse
    {
        $this->autorizar($request, $negocio);
        [$s, $destino] = $this->consulta($negocio, $id);
        $destino->update(['descartada_at' => now()]);

        return response()->json(['solicitud' => Solicitudes::paraNegocio($s, $destino, null)]);
    }

    /** Consultas abiertas que me llegaron y no he descartado ni respondido. */
    private function porResponder(Negocio $negocio)
    {
        return SolicitudNegocio::where('negocio_id', $negocio->id)->whereNull('descartada_at')
            ->whereHas('solicitud', fn ($q) => $q->where('estado', 'abierta')->where('expira_at', '>', now()))
            ->whereNotExists(fn ($q) => $q->selectRaw('1')->from('solicitud_ofertas as o')
                ->whereColumn('o.solicitud_id', 'solicitud_negocios.solicitud_id')->where('o.negocio_id', $negocio->id)
                ->whereIn('o.estado', ['pendiente', 'reportada']))
            ->orderByDesc('id');
    }

    /** @return array{0: Solicitud, 1: SolicitudNegocio} */
    private function consulta(Negocio $negocio, int $id): array
    {
        $destino = SolicitudNegocio::where('negocio_id', $negocio->id)->where('solicitud_id', $id)->with(['solicitud', 'negocio'])->first();
        abort_unless($destino, 404);

        return [$destino->solicitud, $destino];
    }

    private function autorizar(Request $request, Negocio $negocio): void
    {
        abort_unless($negocio->puede($request->user(), 'gestionar_pedidos'), 403, 'No tienes permiso para atender los pedidos de este negocio.');
    }
}
