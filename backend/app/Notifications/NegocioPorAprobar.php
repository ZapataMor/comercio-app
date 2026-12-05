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
 * A los administradores: un negocio nuevo (o corregido) espera su revisión.
 */
class NegocioPorAprobar extends Notification implements ShouldQueue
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
                title: 'Negocio por aprobar 🏪',
                body: "«{$nombre}» espera tu revisión para salir al público.",
            ),
        ))
            ->android($this->androidAlertaAlta())
            ->data([
                'tipo' => 'negocio_por_aprobar',
                'negocio_id' => (string) $this->negocio->id,
            ]);
    }
}
