<?php

namespace App\Support;

use App\Models\Conductor;
use App\Models\User;
use App\Models\ViajeOferta;
use App\Notifications\AvisoConductor;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * El administrador revisa a cada conductor de Transporte (su cara, su
 * vehículo y la placa) antes de que pueda llevar pasajeros.
 *
 * pendiente → aprobado (ya puede ponerse en línea) o rechazado (con el motivo;
 * corrige, guarda y vuelve a pendiente). Si un aprobado cambia el vehículo o
 * una foto, vuelve a revisión. A un aprobado también se le puede retirar la
 * aprobación: es rechazarlo. Los avisos en vivo los da EnVivo::acciones().
 */
class AprobacionConductores
{
    public static function avisarAdministradores(Conductor $conductor): void
    {
        $admins = User::role('administrador')->whereNull('suspendido_at')->get();
        Push::enviar($admins, new AvisoConductor(
            'Conductor por aprobar 🛵',
            "{$conductor->user->nombre_completo} espera tu revisión: ".Conductor::NOMBRES[$conductor->vehiculo].' '.$conductor->descripcion().'.',
            'conductor_por_aprobar',
        ));
    }

    public static function aprobar(Conductor $conductor, User $admin): Conductor
    {
        $conductor = DB::transaction(function () use ($conductor, $admin) {
            $conductor = Conductor::lockForUpdate()->findOrFail($conductor->id);
            if ($conductor->aprobado()) {
                throw new HttpException(409, 'Ese conductor ya estaba aprobado.');
            }
            if (! $conductor->tieneFotos()) {
                throw new HttpException(409, 'Le faltan las fotos: no se puede aprobar todavía.');
            }
            $conductor->forceFill([
                'aprobado_at' => now(), 'aprobado_por' => $admin->id, 'rechazado_at' => null, 'rechazo_motivo' => null,
            ])->save();

            return $conductor;
        });
        Push::enviar($conductor->user, new AvisoConductor('¡Ya eres conductor! 🎉', 'Te aprobamos. Conéctate cuando quieras para recibir viajes.'));

        return $conductor;
    }

    public static function rechazar(Conductor $conductor, string $motivo): Conductor
    {
        $conductor = DB::transaction(function () use ($conductor, $motivo) {
            $conductor = Conductor::lockForUpdate()->findOrFail($conductor->id);
            $conductor->forceFill([
                'aprobado_at' => null, 'aprobado_por' => null, 'rechazado_at' => now(), 'rechazo_motivo' => $motivo,
            ])->save();
            self::sacarDeLinea($conductor);

            return $conductor;
        });
        Push::enviar($conductor->user, new AvisoConductor('Revisa tus datos de conductor', "Todavía no puedes llevar pasajeros: {$motivo}"));

        return $conductor;
    }

    /** Deja de recibir solicitudes y retira lo que había ofrecido. El viaje que lleva lo termina. */
    public static function sacarDeLinea(Conductor $conductor): void
    {
        $conductor->update(['en_linea' => false]);
        ViajeOferta::where('conductor_id', $conductor->user_id)->where('estado', 'pendiente')->update(['estado' => 'retirada']);
        $user = $conductor->user()->first();
        if ($user && ! UbicacionDomiciliario::debeCompartir($user)) {
            UbicacionDomiciliario::borrar($user);
        }
    }

    /**
     * Saca de línea a quien se le olvidó desconectarse: lleva rato sin enviar
     * su ubicación (celular apagado, sin GPS o sin datos) y no lleva a nadie.
     */
    public static function desconectarOlvidados(): int
    {
        $limite = now()->subMinutes((int) config('viajes.minutos_sin_senal'));
        $olvidados = Conductor::with('user')->where('en_linea', true)
            // Recién conectado aún puede no haber enviado su primera posición.
            ->where('updated_at', '<=', $limite)
            ->whereHas('user', fn ($q) => $q->where(fn ($u) => $u->whereNull('ubicacion_at')->orWhere('ubicacion_at', '<=', $limite)))
            ->get()
            ->reject(fn (Conductor $c) => Viajes::conduciendo($c->user) !== null);

        foreach ($olvidados as $conductor) {
            self::sacarDeLinea($conductor);
            EnVivo::perfil($conductor->user_id);
            Push::enviar($conductor->user, new AvisoConductor('Te sacamos de línea', 'No nos llegaba tu ubicación. Conéctate otra vez cuando vayas a trabajar.'));
        }

        return $olvidados->count();
    }
}
