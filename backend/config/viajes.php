<?php

/*
 * Transporte (viajes estilo «propón tu precio»): el pasajero marca de dónde
 * sale y a dónde va, propone cuánto paga y los conductores cercanos aceptan
 * ese precio o le ofrecen otro. Vitrina no cobra comisión: el pasajero le paga
 * todo al conductor, en efectivo o por transferencia.
 *
 * Las tarifas, el recargo nocturno y los lugares de aquí son los de partida: el
 * administrador los cambia en el panel (Tarifas de transporte) y desde entonces
 * valen los suyos (App\Support\AjustesTransporte).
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

    // Recargo nocturno: se suma al precio sugerido entre esas horas.
    'noche' => ['activo' => false, 'pct' => 20, 'desde' => '21:00', 'hasta' => '05:00'],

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

    // Segundo número del botón «Emergencia», después del 123: la estación de
    // policía del municipio (directorio de policia.gov.co). Vacío: no se muestra.
    'policia' => [
        'nombre' => env('VIAJES_POLICIA_NOMBRE', 'Policía de Maicao'),
        'telefono' => env('VIAJES_POLICIA_TELEFONO', '3203039689'),
    ],

    // Más lejos que esto (en línea recta) es un viaje a otro municipio: no se
    // ofrece moto ni motocarro, y el administrador puede apagarlos en el panel.
    'ciudad_km' => 25,
    'solo_ciudad' => ['moto', 'motocarro'],

    // Pueblos y corregimientos que se eligen por su nombre (OpenStreetMap).
    'municipios' => [
        ['nombre' => 'Riohacha', 'lat' => 11.544938, 'lng' => -72.915052],
        ['nombre' => 'Uribia', 'lat' => 11.714860, 'lng' => -72.265783],
        ['nombre' => 'Manaure', 'lat' => 11.777112, 'lng' => -72.446936],
        ['nombre' => 'Albania', 'lat' => 11.157771, 'lng' => -72.599238],
        ['nombre' => 'Hatonuevo', 'lat' => 11.067557, 'lng' => -72.760080],
        ['nombre' => 'Barrancas', 'lat' => 10.954168, 'lng' => -72.788863],
        ['nombre' => 'Fonseca', 'lat' => 10.886180, 'lng' => -72.838006],
        ['nombre' => 'San Juan del Cesar', 'lat' => 10.773531, 'lng' => -73.001916],
        ['nombre' => 'Paraguachón', 'lat' => 11.362350, 'lng' => -72.137455],
        ['nombre' => 'Carraipía', 'lat' => 11.254954, 'lng' => -72.370608],
    ],

    // Lo que se espera en una parada en el camino: suma al tiempo y al precio.
    'parada_minutos' => 3,

    // Pedir un viaje para más tarde (App\Support\ViajesAgendados).
    'agendados' => [
        'minutos_antes' => 60,
        'dias_adelante' => 7,
        // Los que una persona puede tener pendientes a la vez.
        'maximos' => 3,
        'minutos_recordatorio' => 60,
        // Si el conductor no ha salido tantos minutos antes, se busca otro.
        'minutos_confirmar' => 20,
    ],

    // Viajes programados con cupos (App\Support\Salidas): los publica el conductor.
    'salidas' => [
        // Se sale de aquí o se llega aquí; los demás son los `municipios` de arriba.
        'base' => 'Maicao',
        'base_punto' => ['lat' => 11.37730, 'lng' => -72.23876],
        // En el camión son espacios de carga, no personas.
        'cupos_maximos' => ['taxi' => 4, 'carro' => 7, 'carga' => 10],
        'dias_adelante' => 60,
        // De los que se repiten cada semana se publican los de los próximos días.
        'dias_repetidos' => 14,
        'minutos_antes' => 30,
        'horas_recordatorio' => 2,
        // Tantas horas después de la hora de salida se cierra sola, si se le olvidó al conductor.
        'horas_cierre' => 18,
        // Lo más que se comparte por dónde va: si el conductor olvida terminarlo, no se le sigue todo el día.
        'horas_en_vivo' => 6,
    ],

    // Lo más lejos que se puede pedir un viaje (Maicao → Riohacha son ~80 km).
    'max_km' => 250,

    // Sitios conocidos que se piden con un toque (puntos de OpenStreetMap).
    // `icono` es uno de AjustesTransporte::ICONOS.
    'lugares' => [
        ['nombre' => 'Hospital', 'detalle' => 'Hospital San José', 'icono' => 'hospital', 'lat' => 11.38151, 'lng' => -72.26625],
        ['nombre' => 'Terminal', 'detalle' => 'Terminal de transportes', 'icono' => 'bus', 'lat' => 11.38187, 'lng' => -72.22974],
        ['nombre' => 'Centro', 'detalle' => 'Parque San José', 'icono' => 'tienda', 'lat' => 11.37730, 'lng' => -72.23876],
        ['nombre' => 'Mercado', 'detalle' => 'Mercado Público', 'icono' => 'carrito', 'lat' => 11.37589, 'lng' => -72.24282],
        ['nombre' => 'Clínica Maicao', 'detalle' => null, 'icono' => 'hospital', 'lat' => 11.38140, 'lng' => -72.23451],
    ],
];
