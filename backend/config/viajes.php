<?php

/*
 * Transporte (viajes estilo «propón tu precio»): el pasajero marca de dónde
 * sale y a dónde va, propone cuánto paga y los conductores cercanos aceptan
 * ese precio o le ofrecen otro. Vitrina no cobra comisión: el pasajero le paga
 * todo al conductor, en efectivo o por transferencia.
 *
 * Las tarifas solo sirven para SUGERIR un precio justo; el que vale es el que
 * acuerdan pasajero y conductor.
 */
return [
    'tarifas' => [
        // Pesos colombianos: arranque + por kilómetro + por minuto; nunca menos que la mínima.
        'moto' => ['base' => 2000, 'km' => 900, 'minuto' => 50, 'minima' => 3000],
        'motocarro' => ['base' => 2500, 'km' => 1100, 'minuto' => 60, 'minima' => 4000],
        'taxi' => ['base' => 4000, 'km' => 1500, 'minuto' => 100, 'minima' => 7000],
        'carro' => ['base' => 4000, 'km' => 1500, 'minuto' => 100, 'minima' => 7000],
        'carga' => ['base' => 20000, 'km' => 3000, 'minuto' => 200, 'minima' => 30000],
    ],

    // La oferta del pasajero no puede bajar de este porcentaje del precio sugerido…
    'oferta_minima_pct' => 60,
    // …ni pasar de tantas veces el sugerido (un error al teclear).
    'oferta_maxima_veces' => 5,

    // Los conductores ven las solicitudes que salen a menos de esto de donde están.
    'radio_km' => 6,

    // Un conductor en línea que lleva tanto sin enviar su ubicación (se le olvidó
    // desconectarse, celular apagado…) sale de línea solo.
    'minutos_sin_senal' => 30,

    // Si nadie la toma en este tiempo, la solicitud se cierra sola (subir la tarifa la renueva).
    'minutos_busqueda' => 10,

    // Lo más lejos que se puede pedir un viaje (Maicao → Riohacha son ~80 km).
    'max_km' => 250,
];
