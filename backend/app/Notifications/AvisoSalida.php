<?php

namespace App\Notifications;

use App\Notifications\Concerns\UsaCanalPedidosFcm;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\Fcm\FcmChannel;
use NotificationChannels\Fcm\FcmMessage;
use NotificationChannels\Fcm\Resources\Notification as FcmNotification;

/**
 * Avisos de los viajes programados: al conductor (apartaron o soltaron cupos)
 * y a quienes apartaron (recordatorio, ya salió, se canceló). Abre la salida.
 */
class AvisoSalida extends Notification implements ShouldQueue
{
    use Queueable;
    use UsaCanalPedidosFcm;

    public function __construct(public int $salidaId, public string $titulo, public string $cuerpo)
    {
    }

    public function via(object $notifiable): array
    {
        return [FcmChannel::class];
    }

    public function toFcm(object $notifiable): FcmMessage
    {
        return (new FcmMessage(notification: new FcmNotification(title: $this->titulo, body: $this->cuerpo)))
            ->android($this->androidAlertaAlta())
            ->data(['tipo' => 'salida', 'salida_id' => (string) $this->salidaId]);
    }
}
