<?php

namespace App\Notifications;

/**
 * La revisión de quien quiere ser domiciliario: al administrador cuando hay
 * uno por revisar ('domiciliario_por_aprobar'; se atiende en la web) y a la
 * persona con la respuesta ('domiciliario_aprobacion': abre su registro).
 */
class AvisoDomiciliario extends AvisoConductor
{
    public function __construct(string $titulo, string $cuerpo, string $tipo = 'domiciliario_aprobacion')
    {
        parent::__construct($titulo, $cuerpo, $tipo);
    }
}
