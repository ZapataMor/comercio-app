<?php

namespace App\Gestion;

use App\Models\ClienteNegocio;
use App\Models\Negocio;
use App\Models\NivelCliente;
use App\Models\Pedido;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Clientes preferenciales (módulo «clientes»): cada negocio crea sus niveles
 * («1A» con 10 % menos en todo, «1B» con 5 %) y le pone uno a sus clientes.
 *
 * - Es de cada negocio: el nivel de un cliente en Grumar no cambia nada en
 *   otra tienda, y un negocio sin el módulo no rebaja a nadie.
 * - Un solo porcentaje para todo el catálogo (no un precio por producto).
 * - El nivel vence si el cliente pasa seis meses sin comprar (desde que se lo
 *   dieron o desde su última compra entregada) y vuelve solo cuando compra
 *   otra vez. Esa compra que lo trae de vuelta va a precio normal.
 * - En el pedido, el descuento va aparte y el subtotal ya viene rebajado.
 */
final class ClientesPreferenciales
{
    public const MODULO = 'clientes';

    public const MESES_VIGENCIA = 6;

    public const MAXIMO_NIVELES = 10;

    public const MAXIMO_DESCUENTO = 50;

    // ------------------------------------------------------------ Descuento

    /**
     * El descuento que tiene hoy este cliente en este negocio, o null.
     *
     * @return array{nivel: string, porcentaje: int, vence: CarbonInterface}|null
     */
    public static function descuentoPara(Negocio $negocio, ?User $cliente, ?CarbonInterface $ahora = null): ?array
    {
        if (! $cliente || ! Gestion::tieneModulo($negocio, self::MODULO)) {
            return null;
        }
        $fila = ClienteNegocio::with('nivel')->where('negocio_id', $negocio->id)->where('user_id', $cliente->id)->first();
        if (! $fila?->nivel || $fila->nivel->descuento <= 0) {
            return null;
        }
        $vence = self::venceEl($fila, self::ultimaCompra($negocio->id, $cliente->id));
        if ($vence->lte($ahora ?? now())) {
            return null;
        }

        return ['nivel' => $fila->nivel->nombre, 'porcentaje' => $fila->nivel->descuento, 'vence' => $vence];
    }

    /** Lo que se rebaja de los productos (en pesos, sin centavos). */
    public static function rebaja(float $productos, ?int $porcentaje): float
    {
        return $porcentaje ? round($productos * $porcentaje / 100) : 0.0;
    }

    /** El descuento para la app: «1A», 10 y hasta cuándo, o null. */
    public static function paraApp(Negocio $negocio, ?User $cliente): ?array
    {
        $d = self::descuentoPara($negocio, $cliente);

        return $d ? [
            'nivel' => $d['nivel'],
            'porcentaje' => $d['porcentaje'],
            'texto' => 'Eres cliente '.$d['nivel'].': '.$d['porcentaje'].' % menos en todo.',
        ] : null;
    }

    private static function venceEl(ClienteNegocio $fila, ?CarbonInterface $ultimaCompra): CarbonInterface
    {
        $desde = $fila->asignado_at ?? $fila->created_at;
        if ($ultimaCompra && $ultimaCompra->gt($desde)) {
            $desde = $ultimaCompra;
        }

        return $desde->copy()->addMonths(self::MESES_VIGENCIA);
    }

    private static function ultimaCompra(int $negocioId, int $userId): ?CarbonInterface
    {
        $p = Pedido::where('negocio_id', $negocioId)->where('user_id', $userId)->where('estado', 'entregado')
            ->latest('id')->first(['id', 'entregado_at', 'updated_at']);

        return $p ? ($p->entregado_at ?? $p->updated_at) : null;
    }

    // --------------------------------------------------------------- Niveles

    public static function guardarNivel(Negocio $negocio, array $datos, ?NivelCliente $nivel = null): NivelCliente
    {
        $nombre = trim(preg_replace('/\s+/', ' ', $datos['nombre']));
        $repetido = $negocio->nivelesCliente()->where('nombre', $nombre)->when($nivel, fn ($q) => $q->whereKeyNot($nivel->id))->exists();
        if ($repetido) {
            throw ValidationException::withMessages(['nombre' => 'Ya tienes un nivel que se llama «'.$nombre.'».']);
        }
        if (! $nivel && $negocio->nivelesCliente()->count() >= self::MAXIMO_NIVELES) {
            throw ValidationException::withMessages(['nombre' => 'Puedes tener hasta '.self::MAXIMO_NIVELES.' niveles.']);
        }
        $nivel ??= new NivelCliente;
        $nivel->negocio()->associate($negocio);
        $nivel->fill(['nombre' => $nombre, 'descuento' => (int) $datos['descuento']])->save();

        return $nivel;
    }

    // -------------------------------------------------------------- Clientes

    /**
     * Le pone (o le quita, con null) el nivel a un cliente. Ponérselo de nuevo
     * vuelve a contar los seis meses.
     */
    public static function asignar(Negocio $negocio, User $cliente, ?NivelCliente $nivel, User $quien): ?ClienteNegocio
    {
        abort_if($nivel && $nivel->negocio_id !== $negocio->id, 404);
        if (! $nivel) {
            ClienteNegocio::where('negocio_id', $negocio->id)->where('user_id', $cliente->id)->delete();

            return null;
        }

        return DB::transaction(function () use ($negocio, $cliente, $nivel, $quien) {
            $fila = ClienteNegocio::firstOrNew(['negocio_id' => $negocio->id, 'user_id' => $cliente->id]);
            $fila->fill(['nivel_cliente_id' => $nivel->id, 'asignado_por' => $quien->id, 'asignado_at' => now()])->save();

            return $fila;
        });
    }

    /**
     * Los clientes del negocio: quienes le han hecho pedidos y quienes ya
     * tienen nivel, con lo que han comprado. Primero los que tienen nivel.
     *
     * @return Collection<int, array<string, mixed>>
     */
    public static function clientes(Negocio $negocio, ?string $buscar = null, int $limite = 60): Collection
    {
        $compras = Pedido::where('negocio_id', $negocio->id)->whereNotNull('user_id')
            ->selectRaw("user_id, sum(case when estado = 'entregado' then 1 else 0 end) as compras, sum(case when estado = 'entregado' then total else 0 end) as comprado, max(case when estado = 'entregado' then coalesce(entregado_at, updated_at) end) as ultima")
            ->groupBy('user_id')->get()->keyBy('user_id');
        $filas = ClienteNegocio::with('nivel')->where('negocio_id', $negocio->id)->get()->keyBy('user_id');
        $ids = $compras->keys()->merge($filas->keys())->unique();

        $buscar = trim((string) $buscar);
        $usuarios = User::whereIn('id', $ids)
            ->when($buscar !== '', function ($q) use ($buscar) {
                $digitos = preg_replace('/\D+/', '', $buscar);
                $q->where(fn ($w) => $w->where('name', 'like', '%'.$buscar.'%')
                    ->when(strlen($digitos) >= 4, fn ($w) => $w->orWhere('telefono', 'like', '%'.$digitos.'%')));
            })
            ->get(['id', 'name', 'telefono', 'email']);

        $ahora = now();

        return $usuarios->map(function (User $u) use ($compras, $filas, $ahora) {
            $c = $compras->get($u->id);
            $fila = $filas->get($u->id);
            $ultima = $c?->ultima ? \Illuminate\Support\Carbon::parse($c->ultima) : null;
            $vence = $fila?->nivel ? self::venceEl($fila, $ultima) : null;

            return [
                'id' => $u->id,
                'nombre' => $u->name,
                'telefono' => $u->telefono,
                'compras' => (int) ($c->compras ?? 0),
                'comprado' => (float) ($c->comprado ?? 0),
                'ultima' => $ultima,
                'nivel' => $fila?->nivel,
                'vence' => $vence,
                'vencido' => $vence ? $vence->lte($ahora) : false,
            ];
        })
            ->sortBy([
                fn ($a, $b) => ($b['nivel'] ? 1 : 0) <=> ($a['nivel'] ? 1 : 0),
                fn ($a, $b) => $b['comprado'] <=> $a['comprado'],
                fn ($a, $b) => strcasecmp($a['nombre'], $b['nombre']),
            ])
            ->take($limite)->values();
    }

    /**
     * El cliente al que se le puede poner nivel: alguien que le ha comprado o
     * ya tiene nivel, o una cuenta de Vitrina con ese celular verificado.
     */
    public static function clienteParaNivel(Negocio $negocio, int $userId): ?User
    {
        $conocido = Pedido::where('negocio_id', $negocio->id)->where('user_id', $userId)->exists()
            || ClienteNegocio::where('negocio_id', $negocio->id)->where('user_id', $userId)->exists();

        return $conocido ? User::whereNull('eliminado_at')->find($userId) : null;
    }
}
