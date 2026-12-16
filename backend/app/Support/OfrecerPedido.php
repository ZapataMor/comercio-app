<?php

namespace App\Support;

use App\Models\BloqueoDomiciliario;
use App\Models\Pedido;
use App\Models\User;
use App\Notifications\EstadoPedidoActualizado;
use App\Notifications\PedidoDisponibleParaDomiciliario;
use App\Notifications\PedidoYaNoDisponible;
use Illuminate\Support\Collection;

/**
 * Ofrece un pedido listo a los domiciliarios: cuando el negocio lo marca
 * listo y cuando un domiciliario lo suelta. Y retira la oferta cuando ya no se
 * puede tomar. La oferta dura `reputacion.minutos_oferta_domiciliarios`: si
 * nadie lo toma, se retira y el negocio decide qué hacer.
 */
class OfrecerPedido
{
    /**
     * Avisa a los que están en turno (y no vetados ni suspendidos), menos al
     * cliente del pedido si también reparte, a los que el cliente bloqueó y a
     * `$excepto` (quien lo soltó).
     *
     * @return Collection<int, User> a quiénes se les avisó
     */
    public static function aDomiciliarios(Pedido $pedido, ?int $excepto = null): Collection
    {
        // Los de recoger en la tienda no se reparten.
        if ($pedido->paraRecoger()) {
            return new Collection;
        }

        // Desde ahora corren los minutos de la oferta (también al volver a ofrecerlo).
        $pedido->forceFill(['ofrecido_at' => now(), 'oferta_vencida_at' => null])->save();

        $domiciliarios = User::role('domiciliario')
            ->whereNull('domiciliario_vetado_at')
            ->whereNull('suspendido_at')
            ->where('en_turno', true)
            ->whereKeyNot(array_filter([$pedido->user_id, $excepto]))
            // Los que bloqueó el cliente no se enteran de su pedido.
            ->whereNotIn('id', BloqueoDomiciliario::bloqueadosPor((int) $pedido->user_id))
            ->get()->reject(fn (User $user) => EfectivoDomiciliario::bloqueado($user));

        Push::enviar($domiciliarios, new PedidoDisponibleParaDomiciliario($pedido));

        return $domiciliarios;
    }

    /** Minutos que dura la oferta. */
    public static function minutos(): int
    {
        return (int) config('reputacion.minutos_oferta_domiciliarios', 10);
    }

    /** Segundos que le quedan a la oferta (null si no está ofrecido ahora). */
    public static function segundosRestantes(Pedido $pedido): ?int
    {
        if ($pedido->estado !== 'listo' || $pedido->paraRecoger() || $pedido->domiciliario_id || ! $pedido->ofrecido_at || $pedido->oferta_vencida_at) {
            return null;
        }

        return max(0, (int) now()->diffInSeconds($pedido->ofrecido_at->copy()->addMinutes(self::minutos()), false));
    }

    /**
     * Retira las ofertas que pasaron sus minutos sin que nadie las tomara y le
     * avisa al equipo del negocio para que decida: volver a avisar a los
     * domiciliarios o decirle al cliente que no hay domiciliario.
     *
     * @return int cuántas vencieron
     */
    public static function vencer(): int
    {
        $vencidas = 0;
        Pedido::where('estado', 'listo')
            ->where('tipo_entrega', 'domicilio')
            ->whereNull('domiciliario_id')
            ->whereNull('oferta_vencida_at')
            ->where('ofrecido_at', '<=', now()->subMinutes(self::minutos()))
            ->get()
            ->each(function (Pedido $pedido) use (&$vencidas) {
                // Condicional: si justo alguien lo toma, gana él.
                $cambio = Pedido::whereKey($pedido->id)->where('estado', 'listo')->whereNull('domiciliario_id')
                    ->whereNull('oferta_vencida_at')->update(['oferta_vencida_at' => now()]);
                if (! $cambio) {
                    return;
                }
                $pedido->refresh();
                self::retirar($pedido);
                EnVivo::pedido($pedido);
                $equipo = $pedido->negocio?->miembrosActivos()->get()
                    ->filter(fn (User $m) => $pedido->negocio->puede($m, 'gestionar_pedidos'));
                if ($equipo && $equipo->isNotEmpty()) {
                    Push::enviar($equipo, new EstadoPedidoActualizado($pedido, [
                        'Nadie tomó el pedido #'.$pedido->codigo,
                        'Ningún domiciliario lo tomó en '.self::minutos().' minutos. Ábrelo para volver a avisarles o para decirle al cliente que no hay domiciliario.',
                    ]));
                }
                $vencidas++;
            });

        return $vencidas;
    }

    /**
     * Quita la oferta de los teléfonos de los domiciliarios. Va a todos, no solo
     * a los que están en turno: quien salió de turno aún puede tener la
     * notificación a la vista.
     */
    public static function retirar(Pedido $pedido, ?int $excepto = null): void
    {
        $domiciliarios = User::role('domiciliario')
            ->whereKeyNot(array_filter([$excepto]))
            ->get();

        Push::enviar($domiciliarios, new PedidoYaNoDisponible($pedido));
    }
}
