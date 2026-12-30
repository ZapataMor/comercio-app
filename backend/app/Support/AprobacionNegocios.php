<?php

namespace App\Support;

use App\Models\Negocio;
use App\Models\User;
use App\Notifications\NegocioAprobado;
use App\Notifications\NegocioPorAprobar;
use App\Notifications\NegocioRechazado;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * El administrador revisa cada negocio nuevo antes de que salga al público.
 *
 * pendiente → aprobado (se publica) o rechazado (con el motivo). El dueño
 * corrige y pide otra revisión: vuelve a pendiente. Mientras no esté aprobado
 * el dueño arma su catálogo, pero nadie más lo ve ni puede pedirle.
 * Rechazarlo del todo lo manda a «Tiendas eliminadas» (EliminarNegocio).
 * Los avisos en vivo los da EnVivo::acciones() según la ruta.
 */
class AprobacionNegocios
{
    /** Avisa a los administradores que hay un negocio por revisar. */
    public static function avisarAdministradores(Negocio $negocio): void
    {
        $admins = User::role('administrador')->whereNull('suspendido_at')->get();
        Push::enviar($admins, new NegocioPorAprobar($negocio));
    }

    public static function aprobar(Negocio $negocio, User $admin): Negocio
    {
        $negocio = DB::transaction(function () use ($negocio, $admin) {
            $negocio = Negocio::lockForUpdate()->findOrFail($negocio->id);
            if ($negocio->aprobado_at !== null) {
                throw new HttpException(409, 'Ese negocio ya estaba aprobado.');
            }
            self::exigirSinEliminar($negocio);
            $negocio->forceFill([
                'aprobado_at' => now(),
                'aprobado_por' => $admin->id,
                'rechazado_at' => null,
                'rechazo_motivo' => null,
            ])->save();

            return $negocio;
        });

        Push::enviar(self::propietarios($negocio), new NegocioAprobado($negocio));

        return $negocio;
    }

    public static function rechazar(Negocio $negocio, string $motivo): Negocio
    {
        $negocio = DB::transaction(function () use ($negocio, $motivo) {
            $negocio = Negocio::lockForUpdate()->findOrFail($negocio->id);
            if ($negocio->aprobado_at !== null) {
                throw new HttpException(409, 'Ese negocio ya está publicado. Para retirarlo usa el veto o la suspensión.');
            }
            self::exigirSinEliminar($negocio);
            $negocio->forceFill(['rechazado_at' => now(), 'rechazo_motivo' => $motivo])->save();

            return $negocio;
        });

        Push::enviar(self::propietarios($negocio), new NegocioRechazado($negocio));

        return $negocio;
    }

    /** No se publicará: el dueño recibe el motivo y ya no puede pedir otra revisión. */
    public static function rechazarDelTodo(Negocio $negocio, User $admin, string $motivo): Negocio
    {
        // Antes de retirarlo: después ya nadie tiene permisos en él.
        $duenos = self::propietarios($negocio);
        $negocio = EliminarNegocio::retirar($negocio, $admin, $motivo, rechazo: true);
        Push::enviar($duenos, new NegocioRechazado($negocio, $motivo));

        return $negocio;
    }

    private static function exigirSinEliminar(Negocio $negocio): void
    {
        abort_if($negocio->eliminado_at !== null, 409, 'Esa tienda está en «Tiendas eliminadas». Restáurala primero.');
    }

    /** El dueño corrigió lo que se le pidió: vuelve a la lista del administrador. */
    public static function pedirRevision(Negocio $negocio): Negocio
    {
        $negocio = DB::transaction(function () use ($negocio) {
            $negocio = Negocio::lockForUpdate()->findOrFail($negocio->id);
            if ($negocio->aprobado_at !== null) {
                throw new HttpException(409, 'Tu negocio ya está publicado.');
            }
            if ($negocio->rechazado_at === null) {
                throw new HttpException(409, 'Tu negocio ya está en revisión.');
            }
            $negocio->forceFill(['rechazado_at' => null])->save();

            return $negocio;
        });

        self::avisarAdministradores($negocio);

        return $negocio;
    }

    /** Lo que ve el dueño en la app sobre la revisión. */
    public static function paraDueno(Negocio $negocio): array
    {
        return [
            'estado' => $negocio->estadoAprobacion(),
            'motivo' => $negocio->aprobado_at === null ? $negocio->rechazo_motivo : null,
        ];
    }

    private static function propietarios(Negocio $negocio)
    {
        return $negocio->miembrosActivos()->get()->filter(fn (User $m) => $negocio->puede($m, 'administrador'));
    }
}
