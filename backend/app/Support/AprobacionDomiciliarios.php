<?php

namespace App\Support;

use App\Models\RegistroDomiciliario;
use App\Models\User;
use App\Notifications\AvisoDomiciliario;
use Illuminate\Support\Facades\DB;

/**
 * El administrador revisa a mano a cada persona que quiere ser domiciliaria.
 *
 * pendiente → aprobado (recibe el rol y ya puede entrar en turno) o rechazado
 * (con el motivo; corrige, envía y vuelve a pendiente). A un aprobado se le
 * puede quitar el permiso: es rechazarlo, y pierde el rol.
 */
class AprobacionDomiciliarios
{
    public static function avisarAdministradores(RegistroDomiciliario $registro): void
    {
        Push::enviar(User::role('administrador')->whereNull('suspendido_at')->get(), new AvisoDomiciliario(
            'Domiciliario por aprobar 🛵',
            "{$registro->user->nombre_completo} quiere ser domiciliario (placa {$registro->placa}). Revísalo en la web.",
            'domiciliario_por_aprobar',
        ));
    }

    public static function aprobar(int $id, User $admin): RegistroDomiciliario
    {
        $registro = DB::transaction(function () use ($id, $admin) {
            [$registro, $user] = self::bloquear($id);
            abort_if($registro->aprobado_at !== null, 409, 'Esa persona ya estaba aprobada.');
            // Le pidieron corregir y aún no lo ha hecho: lo que hay es lo mismo que se rechazó.
            abort_if($registro->rechazado_at !== null, 409, 'Todavía no ha corregido lo que se le pidió.');
            abort_if($user->eliminado_at !== null, 409, 'Esa cuenta se eliminó.');
            abort_unless($user->hasRole('usuario'), 409, 'Solo una cuenta de cliente puede hacerse domiciliaria.');
            self::marcarAprobado($registro, $admin);
            $user->assignRole('domiciliario');

            return $registro;
        });
        Push::enviar($registro->user, new AvisoDomiciliario('¡Ya eres domiciliario! 🎉', 'Te aprobamos. Entra en turno cuando quieras para recibir pedidos.'));

        return $registro;
    }

    public static function rechazar(int $id, string $motivo): RegistroDomiciliario
    {
        $registro = DB::transaction(function () use ($id, $motivo) {
            [$registro, $user] = self::bloquear($id);
            abort_if($registro->rechazado_at !== null, 409, 'Ya le habían pedido corregir sus datos.');
            abort_if(UbicacionDomiciliario::tieneEntregaEnCurso($user), 409, 'Tiene una recogida, entrega o devolución en curso. Debe terminarla antes de quitarle el permiso.');
            self::marcarRechazado($registro, $motivo);
            self::quitarRol($user);

            return $registro;
        });
        Push::enviar($registro->user, new AvisoDomiciliario('Revisa tus datos de domiciliario', "Todavía no puedes repartir: {$motivo}"));

        return $registro;
    }

    /**
     * El administrador le cambió el tipo de cuenta desde Usuarios: su registro
     * (si tiene) queda diciendo lo mismo que su rol.
     */
    public static function alCambiarTipo(User $user, bool $esDomiciliario, User $admin): void
    {
        $registro = $user->registroDomiciliario()->lockForUpdate()->first();
        if ($registro && $esDomiciliario && $registro->aprobado_at === null) {
            self::marcarAprobado($registro, $admin);
        } elseif ($registro && ! $esDomiciliario && $registro->aprobado_at !== null) {
            self::marcarRechazado($registro, 'Te quitamos el permiso de domiciliario. Si crees que es un error, escríbenos a soporte.');
        }
    }

    /** Vuelve a ser solo cliente: sin turno y sin su ubicación. */
    public static function quitarRol(User $user): void
    {
        if (! $user->hasRole('domiciliario')) {
            return;
        }
        $user->removeRole('domiciliario');
        $user->forceFill(['en_turno' => false])->save();
        UbicacionDomiciliario::borrar($user);
    }

    /**
     * Primero la persona y luego su registro, como en el resto de la app.
     *
     * @return array{RegistroDomiciliario, User}
     */
    private static function bloquear(int $id): array
    {
        $user = User::lockForUpdate()->findOrFail(RegistroDomiciliario::findOrFail($id)->user_id);

        return [RegistroDomiciliario::lockForUpdate()->findOrFail($id)->setRelation('user', $user), $user];
    }

    private static function marcarAprobado(RegistroDomiciliario $registro, User $admin): void
    {
        $registro->forceFill(['aprobado_at' => now(), 'aprobado_por' => $admin->id, 'rechazado_at' => null, 'rechazo_motivo' => null])->save();
    }

    private static function marcarRechazado(RegistroDomiciliario $registro, string $motivo): void
    {
        $registro->forceFill(['aprobado_at' => null, 'aprobado_por' => null, 'rechazado_at' => now(), 'rechazo_motivo' => $motivo])->save();
    }
}
