<?php

namespace App\Notifications;

use App\Models\Cotizacion;
use App\Notifications\Concerns\UsaCanalPedidosFcm;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\Fcm\FcmChannel;
use NotificationChannels\Fcm\FcmMessage;
use NotificationChannels\Fcm\Resources\Notification as FcmNotification;

/**
 * Avisa al equipo que cotiza que el cliente aprobó o rechazó la cotización
 * desde la app. El detalle se ve en el panel web (Pedidos a la medida).
 */
class CotizacionRespondida extends Notification implements ShouldQueue
{
    use Queueable, UsaCanalPedidosFcm;

    public function __construct(public Cotizacion $cotizacion) {}

    public function via(object $notifiable): array
    {
        return [FcmChannel::class];
    }

    public function toFcm(object $notifiable): FcmMessage
    {
        $c = $this->cotizacion;
        $aprobada = $c->estado === 'aprobada';

        return (new FcmMessage(notification: new FcmNotification(
            title: ($aprobada ? '✅ Cotización aprobada' : 'Cotización rechazada').' · '.$c->codigo(),
            body: $c->cliente_nombre.($aprobada
                ? ' aprobó «'.$c->titulo.'» desde la app. Ya está en Trabajos en curso.'
                : ' no aceptó «'.$c->titulo.'»: '.$c->motivo_rechazo),
        )))->android($this->androidAlertaAlta())->data([
            'tipo' => 'cotizacion_negocio',
            'cotizacion_id' => (string) $c->id,
            'negocio_id' => (string) $c->negocio_id,
        ]);
    }
}
