<?php

/*
 * Consultas abiertas («¿Qué necesitas?»): la persona cuenta lo que necesita y
 * los negocios cercanos le ofrecen sus productos. Ver la migración
 * create_solicitudes_tables y App\Support\Solicitudes.
 */
return [
    'tipos' => [
        'drogueria' => [
            // Tipo de negocio (tipos_negocio.nombre) que recibe estas consultas.
            'tipo_negocio' => 'Droguería',
            // Cuánto tiempo recibe ofertas.
            'minutos' => (int) env('SOLICITUDES_DROGUERIA_MINUTOS', 20),
        ],
    ],

    // A los negocios abiertos a menos de esto de la dirección de la persona.
    'radio_km' => (float) env('SOLICITUDES_RADIO_KM', 3),

    // Ofertas que recibe como máximo: después ya no se aceptan más.
    'max_ofertas' => 8,

    // Consultas abiertas a la vez por persona (contra el abuso).
    'max_activas' => 2,

    // Un negocio con tantos reportes en esos días deja de recibir consultas.
    'reportes_para_pausar' => 3,
    'dias_reportes' => 30,

    // Productos por oferta.
    'max_lineas' => 10,
];
