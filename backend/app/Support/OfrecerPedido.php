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
 *
 * Reparto por cercanía: si hay domiciliarios en turno a
 * `metros_domiciliarios_cercanos` del negocio (con el GPS al día), los primeros
 * `minutos_solo_cercanos` solo ellos lo ven y reciben el aviso; luego se abre a
 * los demás en turno (`abrirAlResto`). Sin nadie cerca, va a todos de una vez.
 * Quien entra en turno recibe las ofertas que ya puede ver (`alEntrarEnTurno`).
 */
class OfrecerPedido
{
    /**
     * Avisa a los que están en turno (y no vetados ni suspendidos), menos al
     * cliente del pedido si también reparte, a los que el cliente bloqueó y a
     * `$excepto` (quien lo soltó). Primero solo a los cercanos, si los hay.
     *
     * @return Collection<int, User> a quiénes se les avisó
     */
    public static function aDomiciliarios(Pedido $pedido, ?int $excepto = null): Collection
    {
        // Los de recoger en la tienda no se reparten.
        if ($pedido->paraRecoger()) {
            return new Collection;
        }

        $candidatos = self::candidatos($pedido, $excepto);
        $cercanos = $candidatos->filter(fn (User $u) => self::estaCerca($u, $pedido))->values();
        $soloCercanos = $cercanos->isNotEmpty() && self::minutosSoloCercanos() > 0;

        // Desde ahora corren los minutos de la oferta (también al volver a ofrecerlo).
        $pedido->forceFill([
            'ofrecido_at' => now(),
            'oferta_vencida_at' => null,
            'oferta_abierta_at' => $soloCercanos ? null : now(),
        ])->save();

        $avisados = $soloCercanos ? $cercanos : $candidatos;
        Push::enviar($avisados, new PedidoDisponibleParaDomiciliario($pedido));

        return $avisados;
    }

    /**
     * Pasaron los minutos de los cercanos sin que lo tomaran: la oferta se abre
     * a los demás domiciliarios en turno, con el tiempo que le queda.
     *
     * @return int cuántas ofertas se abrieron
     */
    public static function abrirAlResto(): int
    {
        $abiertas = 0;
        Pedido::where('estado', 'listo')
            ->where('tipo_entrega', 'domicilio')
            ->whereNull('domiciliario_id')
            ->whereNull('oferta_vencida_at')
            ->whereNotNull('ofrecido_at')
            ->whereNull('oferta_abierta_at')
            ->where('ofrecido_at', '<=', now()->subMinutes(self::minutosSoloCercanos()))
            ->get()
            ->each(function (Pedido $pedido) use (&$abiertas) {
                // Condicional: si justo alguien lo toma, gana él.
                $cambio = Pedido::whereKey($pedido->id)->where('estado', 'listo')->whereNull('domiciliario_id')
                    ->whereNull('oferta_vencida_at')->whereNull('oferta_abierta_at')->update(['oferta_abierta_at' => now()]);
                if (! $cambio) {
                    return;
                }
                $pedido->refresh();
                // A los cercanos ya les llegó: el aviso es para el resto.
                $resto = self::candidatos($pedido)->reject(fn (User $u) => self::estaCerca($u, $pedido))->values();
                Push::enviar($resto, new PedidoDisponibleParaDomiciliario($pedido));
                EnVivo::pedido($pedido);
                $abiertas++;
            });

        return $abiertas;
    }

    /**
     * Acaba de entrar en turno: le llegan las ofertas vigentes que ya puede
     * ver (las abiertas a todos y las de los cercanos si está cerca).
     */
    public static function alEntrarEnTurno(User $domiciliario): void
    {
        if (! self::habilitado($domiciliario)) {
            return;
        }
        // Las que llevan más tiempo esperando primero; pocas, para no llenarle el teléfono.
        foreach (self::ofertasPara($domiciliario)->sortBy('id')->take(5) as $pedido) {
            Push::enviar($domiciliario, new PedidoDisponibleParaDomiciliario($pedido));
        }
    }

    /**
     * Los pedidos que este domiciliario puede ver y tomar ahora (sin mirar si
     * está en turno: eso lo deciden quienes llaman).
     *
     * @return \Illuminate\Database\Eloquent\Collection<int, Pedido>
     */
    public static function ofertasPara(User $domiciliario)
    {
        return Pedido::where('estado', 'listo')
            // Los de recoger en la tienda no se reparten.
            ->where('tipo_entrega', 'domicilio')
            ->whereNull('domiciliario_id')
            // Nadie lo tomó a tiempo: espera a que el negocio vuelva a ofrecerlo.
            ->whereNull('oferta_vencida_at')
            // También es cliente: su propio pedido no lo reparte él.
            ->where('user_id', '!=', $domiciliario->id)
            // Los clientes que me bloquearon no existen para mí.
            ->sinClientesQueBloquean($domiciliario->id)
            ->with(['negocio', 'items'])
            ->latest()
            ->get()
            ->filter(fn (Pedido $p) => self::visiblePara($p, $domiciliario))
            ->values();
    }

    /** ¿Ya lo puede ver? Abierto a todos, o todavía de los cercanos y él lo es. */
    public static function visiblePara(Pedido $pedido, User $domiciliario): bool
    {
        return $pedido->oferta_abierta_at !== null
            || $pedido->ofrecido_at === null
            || self::estaCerca($domiciliario, $pedido);
    }

    /** ¿Está a la distancia de los cercanos del negocio, con el GPS al día? */
    public static function estaCerca(User $domiciliario, Pedido $pedido): bool
    {
        $negocio = $pedido->negocio;
        $donde = UbicacionDomiciliario::de($domiciliario);
        if (! $negocio || $negocio->lat === null || $negocio->lng === null || ! $donde) {
            return false;
        }

        return LugaresCercanos::metros((float) $negocio->lat, (float) $negocio->lng, $donde['lat'], $donde['lng'])
            <= (int) config('reputacion.metros_domiciliarios_cercanos', 300);
    }

    /** Minutos en que la oferta es solo de los cercanos. */
    public static function minutosSoloCercanos(): int
    {
        return (int) config('reputacion.minutos_solo_cercanos', 3);
    }

    /** Domiciliario que puede recibir ofertas (sin contar el turno). */
    private static function habilitado(User $u): bool
    {
        return $u->hasRole('domiciliario') && ! $u->domiciliarioVetado() && ! $u->suspendido_at
            && ! EfectivoDomiciliario::bloqueado($u);
    }

    /**
     * En turno, habilitados, y ni el cliente ni los que él bloqueó ni `$excepto`.
     *
     * @return Collection<int, User>
     */
    private static function candidatos(Pedido $pedido, ?int $excepto = null): Collection
    {
        return User::role('domiciliario')
            ->whereNull('domiciliario_vetado_at')
            ->whereNull('suspendido_at')
            ->where('en_turno', true)
            ->whereKeyNot(array_filter([$pedido->user_id, $excepto]))
            // Los que bloqueó el cliente no se enteran de su pedido.
            ->whereNotIn('id', BloqueoDomiciliario::bloqueadosPor((int) $pedido->user_id))
            ->get()->reject(fn (User $user) => EfectivoDomiciliario::bloqueado($user))
            ->values();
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
                $equipo = $pedido->negocio?->equipoConPermiso('gestionar_pedidos');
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
