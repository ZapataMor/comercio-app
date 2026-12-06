<?php

namespace App\Notifications;

use App\Models\Viaje;
use App\Notifications\Concerns\UsaCanalPedidosFcm;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\Fcm\FcmChannel;
use NotificationChannels\Fcm\FcmMessage;
use NotificationChannels\Fcm\Resources\Notification as FcmNotification;

/**
 * Avisos de Transporte: al pasajero (llegó una oferta, el conductor va en
 * camino, llegó, terminó) y al conductor (solicitud cerca, lo eligieron, el
 * pasajero canceló). Tocarla abre el viaje, o la lista de solicitudes si
 * todavía no es suyo (`para`: 'viaje' o 'solicitudes').
 */
class AvisoViaje extends Notification implements ShouldQueue
{
    use Queueable;
    use UsaCanalPedidosFcm;

    public function __construct(
        public Viaje $viaje,
        public string $titulo,
        public string $cuerpo,
        public string $para = 'viaje',
    ) {
    }

    public function via(object $notifiable): array
    {
        return [FcmChannel::class];
    }

    public function toFcm(object $notifiable): FcmMessage
    {
        return (new FcmMessage(notification: new FcmNotification(title: $this->titulo, body: $this->cuerpo)))
            ->android($this->androidAlertaAlta())
            ->data([
                'tipo' => $this->para === 'solicitudes' ? 'viaje_solicitud' : 'viaje',
                'viaje_id' => (string) $this->viaje->id,
            ]);
    }
}
