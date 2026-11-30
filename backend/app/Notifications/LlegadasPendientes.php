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
 * Le avisa al dueño (y a quien vea las llegadas) que alguien no ha llegado.
 * Los que se cumplen a la misma hora van juntos en un solo aviso, para no
 * llenarle el celular. Al tocarlo, la app abre el Inicio de ese negocio.
 */
class LlegadasPendientes extends Notification implements ShouldQueue
{
    use Queueable, UsaCanalPedidosFcm;

    /** @param  list<array{nombre: string, sede: ?string, entrada: string}>  $faltan */
    public function __construct(public Negocio $negocio, public array $faltan) {}

    public function via(object $notifiable): array
    {
        return [FcmChannel::class];
    }

    /** «Pedro Pérez no ha llegado a la Fábrica (entraba 7:30 a. m.).» o «Pedro, Ana y 2 más no han llegado.» */
    public function texto(): string
    {
        if (count($this->faltan) === 1) {
            $f = $this->faltan[0];

            return $f['nombre'].' no ha llegado'.($f['sede'] ? ' a '.$f['sede'] : '').' (entraba a las '.$f['entrada'].').';
        }
        $nombres = array_map(fn ($f) => explode(' ', $f['nombre'])[0], $this->faltan);
        $quienes = count($nombres) > 3
            ? implode(', ', array_slice($nombres, 0, 2)).' y '.(count($nombres) - 2).' más'
            : implode(', ', array_slice($nombres, 0, -1)).' y '.end($nombres);

        return $quienes.' no han llegado.';
    }

    public function toFcm(object $notifiable): FcmMessage
    {
        $cuantos = count($this->faltan);

        return (new FcmMessage(
            notification: new FcmNotification(
                title: ($cuantos === 1 ? 'Alguien no ha llegado' : "{$cuantos} trabajadores no han llegado").' · '.$this->negocio->nombre,
                body: $this->texto(),
            ),
        ))
            ->android($this->androidAlertaAlta())
            ->data([
                'tipo' => 'llegadas_pendientes',
                'negocio_id' => (string) $this->negocio->id,
            ]);
    }
}
