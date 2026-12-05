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
 * Al dueño: su negocio ya salió al público.
 */
class NegocioAprobado extends Notification implements ShouldQueue
{
    use Queueable, UsaCanalPedidosFcm;

    public function __construct(public Negocio $negocio)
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
                title: '¡Tu negocio ya está publicado! 🎉',
                body: "«{$nombre}» ya aparece en Vitrina y puede recibir pedidos.",
            ),
        ))
            ->android($this->androidAlertaAlta())
            ->data([
                'tipo' => 'negocio_aprobacion',
                'negocio_id' => (string) $this->negocio->id,
            ]);
    }
}
