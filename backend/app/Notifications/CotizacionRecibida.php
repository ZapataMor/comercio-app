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
 * Avisa al cliente que un negocio le mandó una cotización (o cómo va el
 * trabajo que aprobó). Al tocarla, la app abre «Mis cotizaciones» en esa.
 */
class CotizacionRecibida extends Notification implements ShouldQueue
{
    use Queueable, UsaCanalPedidosFcm;

    public function __construct(public Cotizacion $cotizacion, public string $motivo = 'enviada') {}

    public function via(object $notifiable): array
    {
        return [FcmChannel::class];
    }

    public function toFcm(object $notifiable): FcmMessage
    {
        $c = $this->cotizacion;
        $negocio = $c->negocio?->nombre ?? 'Un negocio';
        [$titulo, $cuerpo] = match ($this->motivo) {
            'listo' => ['Tu trabajo está listo · '.$negocio, $c->titulo.'. Ponte de acuerdo con el negocio para la entrega.'],
            'entregado' => ['Trabajo entregado · '.$negocio, $c->titulo.($c->garantia_hasta ? '. Tiene garantía hasta el '.$c->garantia_hasta->format('d/m/Y').'.' : '.')],
            default => ['Te llegó una cotización · '.$negocio, $c->titulo.' por $ '.number_format((int) $c->total, 0, ',', '.').'. Revísala y apruébala desde la app.'],
        };

        return (new FcmMessage(notification: new FcmNotification(title: $titulo, body: $cuerpo)))
            ->android($this->androidAlertaAlta())
            ->data(['tipo' => 'cotizacion_cliente', 'cotizacion_id' => (string) $c->id]);
    }
}
