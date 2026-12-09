<?php

namespace App\Notifications;

use App\Models\Empleo;
use App\Notifications\Concerns\UsaCanalPedidosFcm;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\Fcm\FcmChannel;
use NotificationChannels\Fcm\FcmMessage;
use NotificationChannels\Fcm\Resources\Notification as FcmNotification;

/**
 * A quien publicó una vacante: alguien se postuló. Tocarla abre la vacante,
 * donde ve a los postulados con su WhatsApp.
 */
class AvisoEmpleo extends Notification implements ShouldQueue
{
    use Queueable;
    use UsaCanalPedidosFcm;

    /** Si borran la vacante antes de que la cola envíe el aviso, se descarta (no queda como fallido). */
    public bool $deleteWhenMissingModels = true;

    public function __construct(public Empleo $empleo, public string $nombre)
    {
    }

    public function via(object $notifiable): array
    {
        return [FcmChannel::class];
    }

    public function toFcm(object $notifiable): FcmMessage
    {
        return (new FcmMessage(notification: new FcmNotification(
            title: 'Alguien se postuló 💼',
            body: "{$this->nombre} quiere el empleo «{$this->empleo->titulo}». Ábrelo para escribirle.",
        )))
            ->android($this->androidAlertaAlta())
            ->data([
                'tipo' => 'empleo',
                'empleo_id' => (string) $this->empleo->id,
            ]);
    }
}
