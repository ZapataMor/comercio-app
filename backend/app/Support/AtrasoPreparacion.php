<?php

namespace App\Support;

use App\Models\Pedido;
use App\Notifications\EstadoPedidoActualizado;
use App\Notifications\PreparacionAtrasada;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Tiempo de preparación que promete el comerciante. Al aceptar dice en
 * cuántos minutos lo tendrá listo; si se pasa sin marcarlo listo, el equipo
 * recibe un aviso para confirmar que lo sigue preparando y decir cuántos
 * minutos más necesita, que se le cuentan al cliente.
 */
class AtrasoPreparacion
{
    /** Minutos que puede pedir de más cada vez (coincide con la app). */
    public const MINUTOS_EXTRA_MIN = 1;

    public const MINUTOS_EXTRA_MAX = 60;

    /**
     * Avisa al equipo de cada pedido que pasó el tiempo prometido. Una vez por
     * plazo: al pedir más minutos el aviso vuelve a quedar pendiente.
     *
     * @return int a cuántos pedidos se avisó
     */
    public static function avisar(): int
    {
        $avisados = 0;
        Pedido::where('estado', 'aceptado')
            ->whereNotNull('minutos_preparacion')
            ->whereNull('atraso_avisado_at')
            ->whereNotNull('negocio_id')
            ->with('negocio')
            ->get()
            ->filter(fn (Pedido $p) => $p->preparacionAtrasada())
            ->each(function (Pedido $pedido) use (&$avisados) {
                // Condicional: si justo lo marcan listo o lo avisa otro proceso, no se repite.
                $cambio = Pedido::whereKey($pedido->id)->where('estado', 'aceptado')->whereNull('atraso_avisado_at')
                    ->update(['atraso_avisado_at' => now()]);
                if (! $cambio) {
                    return;
                }
                $pedido->refresh();
                EnVivo::pedido($pedido);
                $equipo = self::equipo($pedido);
                if ($equipo->isNotEmpty()) {
                    Push::enviar($equipo, new PreparacionAtrasada($pedido));
                }
                $avisados++;
            });

        return $avisados;
    }

    /**
     * El comerciante confirma que lo sigue preparando y cuántos minutos más
     * necesita: se suman al plazo y se le cuenta al cliente.
     */
    public static function pedirMasTiempo(Pedido $pedido, int $minutos): bool
    {
        // Los minutos cuentan desde ahora: si confirma 20 min tarde y pide 10
        // más, queda para dentro de 10 min y no para hace 10. Por eso el plazo
        // también se corre lo que ya iba de atraso.
        $limite = $pedido->listoPrometidoAt();
        $atraso = $limite && now()->gt($limite) ? (int) ceil($limite->diffInSeconds(now(), true) / 60) : 0;

        $cambio = Pedido::whereKey($pedido->id)->where('estado', 'aceptado')->update([
            'minutos_extra' => DB::raw('minutos_extra + '.((int) $minutos + $atraso)),
            'prorrogas' => DB::raw('prorrogas + 1'),
            'atraso_avisado_at' => null,
        ]);
        if (! $cambio) {
            return false;
        }

        $pedido->refresh();
        EnVivo::pedido($pedido);
        if ($pedido->cliente) {
            $nombre = $pedido->nombreNegocio() ?? 'La tienda';
            Push::enviar($pedido->cliente, new EstadoPedidoActualizado($pedido, [
                'Tu pedido sigue en preparación ⏳',
                "{$nombre} confirmó que lo está preparando: necesita unos {$minutos} min más. Te avisamos cuando esté listo.",
            ]));
        }

        return true;
    }

    /** Los del equipo que atienden pedidos. */
    private static function equipo(Pedido $pedido): Collection
    {
        return $pedido->negocio->equipoConPermiso('gestionar_pedidos');
    }
}
