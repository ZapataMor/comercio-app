<?php

namespace App\Notifications;

use App\Models\Solicitud;
use App\Notifications\Concerns\UsaCanalPedidosFcm;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\Fcm\FcmChannel;
use NotificationChannels\Fcm\FcmMessage;
use NotificationChannels\Fcm\Resources\Notification as FcmNotification;

/**
 * Avisos de las consultas abiertas. `tipo`:
 *  - solicitud_cliente: a quien consultó (llegaron ofertas, se va a cerrar). Abre su consulta.
 *  - solicitud_negocio: al equipo del negocio (consulta nueva cerca, eligieron otra). Abre la consulta.
 *  - solicitud_elegida: al equipo del negocio elegido. Abre el pedido que salió.
 */
class AvisoSolicitud extends Notification implements ShouldQueue
{
    use Queueable;
    use UsaCanalPedidosFcm;

    public function __construct(
        public Solicitud $solicitud,
        public string $titulo,
        public string $cuerpo,
        public string $tipo,
        public ?int $negocioId = null,
        public ?int $pedidoId = null,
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
            ->data(array_filter([
                'tipo' => $this->tipo,
                'solicitud_id' => (string) $this->solicitud->id,
                'negocio_id' => $this->negocioId ? (string) $this->negocioId : null,
                'pedido_id' => $this->pedidoId ? (string) $this->pedidoId : null,
            ]));
    }
}
