<?php

namespace App\Notifications;

use App\Models\Pedido;
use App\Notifications\Concerns\UsaCanalPedidosFcm;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\Fcm\FcmChannel;
use NotificationChannels\Fcm\FcmMessage;
use NotificationChannels\Fcm\Resources\Notification as FcmNotification;

/**
 * Avisa al EQUIPO del negocio que un pedido pasó el tiempo que prometieron
 * para tenerlo listo: al tocarla se abre el pedido y pide confirmar que lo
 * siguen preparando y cuántos minutos más necesitan (se le cuenta al cliente).
 */
class PreparacionAtrasada extends Notification implements ShouldQueue
{
    use Queueable, UsaCanalPedidosFcm;

    public function __construct(public Pedido $pedido) {}

    public function via(object $notifiable): array
    {
        return [FcmChannel::class];
    }

    public function toFcm(object $notifiable): FcmMessage
    {
        $minutos = (int) $this->pedido->minutos_preparacion + (int) $this->pedido->minutos_extra;

        return (new FcmMessage(
            notification: new FcmNotification(
                title: '¿Sigues con el pedido #'.$this->pedido->codigo.'? ⏰',
                body: "Pasaron los {$minutos} min que dijiste para tenerlo listo. Confirma que lo estás preparando y cuánto más tardarás: se lo contamos al cliente.",
            ),
        ))
            ->android($this->androidAlertaAlta())
            ->data([
                'tipo' => 'preparacion_atrasada',
                'pedido_id' => (string) $this->pedido->id,
                'negocio_id' => (string) $this->pedido->negocio_id,
            ]);
    }
}
