<?php

/*
 * Consultas abiertas («¿Qué necesitas?»): la persona cuenta lo que necesita y
 * los negocios cercanos le ofrecen sus productos. Ver la migración
 * create_solicitudes_tables y App\Support\Solicitudes.
 */
return [
    'tipos' => [
        // «Tengo cólicos»: las droguerías ofrecen qué tomar.
        'drogueria' => [
            // Tipos de negocio (tipos_negocio.nombre) que reciben estas consultas.
            'tipo_negocio' => ['Droguería'],
            // Cuánto tiempo recibe ofertas.
            'minutos' => (int) env('SOLICITUDES_DROGUERIA_MINUTOS', 20),
            // Productos por oferta.
            'max_lineas' => 10,
            // Para los textos: «Le avisamos a 3 droguerías», «Esa droguería cerró».
            'negocio' => 'droguería',
            'negocios' => 'droguerías',
            'emoji' => '💊',
        ],
        // Lista de mercado: las tiendas cotizan el total con lo que tienen y
        // dicen qué les falta.
        'mercado' => [
            'tipo_negocio' => ['Minimercado', 'Supermercado'],
            'minutos' => (int) env('SOLICITUDES_MERCADO_MINUTOS', 30),
            // Productos de la lista (y por tanto de la oferta: uno por cada uno).
            'max_lineas' => 30,
            'negocio' => 'tienda',
            'negocios' => 'tiendas',
            'emoji' => '🛒',
        ],
    ],

    // A los negocios abiertos a menos de esto de la dirección de la persona.
    'radio_km' => (float) env('SOLICITUDES_RADIO_KM', 3),

    // Ofertas que recibe como máximo: después ya no se aceptan más.
    'max_ofertas' => 8,

    // Con ofertas y sin elegir: se le avisa a la persona faltando estos minutos.
    'minutos_aviso_cierre' => 5,

    // Consultas abiertas a la vez por persona (contra el abuso).
    'max_activas' => 2,

    // Un negocio con tantos reportes en esos días deja de recibir consultas.
    'reportes_para_pausar' => 3,
    'dias_reportes' => 30,

];
