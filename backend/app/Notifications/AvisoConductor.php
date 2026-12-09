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
 * La revisión de los conductores de Transporte: al administrador cuando hay
 * uno por revisar ('conductor_por_aprobar') y al conductor con la respuesta o
 * si lo sacamos de línea ('conductor_aprobacion': abre su modo conductor).
 */
class AvisoConductor extends Notification implements ShouldQueue
{
    use Queueable;
    use UsaCanalPedidosFcm;

    public function __construct(public string $titulo, public string $cuerpo, public string $tipo = 'conductor_aprobacion')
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
            ->data(['tipo' => $this->tipo]);
    }
}
