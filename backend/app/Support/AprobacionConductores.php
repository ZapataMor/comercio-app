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
                throw new HttpException(409, 'Le faltan fotos o documentos: no se puede aprobar todavía.');
            }
            if ($pendiente = $conductor->documentoPendiente()) {
                throw new HttpException(409, "Su {$pendiente['nombre']} está vencido: pídele que suba el vigente.");
            }
            $conductor->forceFill([
                'aprobado_at' => now(), 'aprobado_por' => $admin->id, 'rechazado_at' => null, 'rechazo_motivo' => null, 'documentos_revisar_at' => null,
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
                'aprobado_at' => null, 'aprobado_por' => null, 'rechazado_at' => now(), 'rechazo_motivo' => $motivo, 'documentos_revisar_at' => null,
            ])->save();
            self::sacarDeLinea($conductor);

            return $conductor;
        });
        Salidas::cancelarDeConductor($conductor->user_id, 'El conductor no está disponible.');
        Push::enviar($conductor->user, new AvisoConductor('Revisa tus datos de conductor', "Todavía no puedes llevar pasajeros: {$motivo}"));

        return $conductor;
    }

    /** El administrador miró los documentos que renovó un conductor aprobado y están bien. */
    public static function documentosRevisados(Conductor $conductor): void
    {
        abort_unless($conductor->documentos_revisar_at !== null, 409, 'Esos documentos ya estaban revisados.');
        $conductor->forceFill(['documentos_revisar_at' => null])->save();
    }

    /** Un aprobado renovó un documento: sigue trabajando, pero el administrador debe mirarlo. */
    public static function avisarDocumentosRenovados(Conductor $conductor, array $nombres): void
    {
        Push::enviar(User::role('administrador')->whereNull('suspendido_at')->get(), new AvisoConductor(
            'Documentos renovados 📄',
            "{$conductor->user->nombre_completo} subió: ".implode(', ', $nombres).'. Revisa que la foto y la fecha coincidan.',
            'conductor_por_aprobar',
        ));
    }

    /**
     * Cada mañana: a quien se le vence un documento se le avisa 15, 7 y 1 días
     * antes, y el día que ya no vale. Con uno vencido sale de línea (el viaje
     * que lleva lo termina).
     *
     * @return array{avisos: int, fuera: int}
     */
    public static function revisarDocumentos(): array
    {
        $avisos = 0;
        $fuera = 0;
        $conductores = Conductor::with('user')->whereNotNull('aprobado_at')->whereHas('user', fn ($q) => $q->whereNull('eliminado_at'))->get();
        foreach ($conductores as $conductor) {
            foreach ($conductor->documentos() as $doc) {
                $aviso = match (true) {
                    $doc['dias'] === -1 => ["Tu {$doc['nombre']} venció", 'Ya no puedes llevar pasajeros. Sube el nuevo en Transporte → Editar para seguir trabajando.'],
                    in_array($doc['dias'], [Conductor::DIAS_AVISO, 7, 1], true) => [
                        "Tu {$doc['nombre']} vence ".($doc['dias'] === 1 ? 'mañana' : "en {$doc['dias']} días"),
                        'Renuévalo y sube la foto nueva en Transporte → Editar, para no quedarte sin trabajar.',
                    ],
                    default => null,
                };
                if ($aviso) {
                    Push::enviar($conductor->user, new AvisoConductor($aviso[0].' 📄', $aviso[1], 'conductor_aprobacion'));
                    $avisos++;
                }
            }
            if ($conductor->en_linea && $conductor->documentoPendiente() && Viajes::conduciendo($conductor->user) === null) {
                self::sacarDeLinea($conductor);
                EnVivo::perfil($conductor->user_id);
                $fuera++;
            }
        }

        return ['avisos' => $avisos, 'fuera' => $fuera];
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
