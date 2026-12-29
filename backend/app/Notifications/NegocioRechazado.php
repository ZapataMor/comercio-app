<?php

namespace App\Notifications;

use App\Models\Negocio;
use App\Notifications\Concerns\UsaCanalPedidosFcm;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\Fcm\FcmChannel;
use NotificationChannels\Fcm\FcmMessage;
use NotificationChannels\Fcm\Resources\Notification as FcmNotification;

/**
 * Al dueño: el administrador pidió corregir algo antes de publicar el negocio,
 * o lo rechazó del todo (con `$rechazo`, el motivo).
 */
class NegocioRechazado extends Notification implements ShouldQueue
{
    use Queueable, UsaCanalPedidosFcm;

    public function __construct(public Negocio $negocio, public ?string $rechazo = null)
    {
    }

    public function via(object $notifiable): array
    {
        return [FcmChannel::class];
    }

    public function toFcm(object $notifiable): FcmMessage
    {
        $nombre = $this->negocio->nombre;

        return (new FcmMessage(
            notification: new FcmNotification(
                title: $this->rechazo === null ? 'Revisa tu negocio' : 'Tu negocio no fue aprobado',
                body: $this->rechazo === null
                    ? "«{$nombre}» aún no se publica: {$this->negocio->rechazo_motivo}"
                    : "«{$nombre}» no se publicará en Vitrina: {$this->rechazo}",
            ),
        ))
            ->android($this->androidAlertaAlta())
            ->data([
                'tipo' => 'negocio_aprobacion',
                'negocio_id' => (string) $this->negocio->id,
            ]);
    }
}
