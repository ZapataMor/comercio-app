<?php

/**
 * Datos de la marca que aparecen en las páginas públicas (política de
 * privacidad, eliminar cuenta) y en los correos. Se llenan en el .env del
 * servidor ANTES de publicar la app.
 */
return [
    // Persona o empresa responsable del tratamiento de datos (Ley 1581 de 2012).
    'responsable' => env('VITRINA_RESPONSABLE', 'Vitrina'),

    // Cédula o NIT del responsable, como aparece en su RUT. La Ley 1480 de
    // 2011 (art. 50) pide identificar a quien vende por internet (aquí, las
    // membresías). Vacío, las páginas no muestran esa línea.
    'documento' => env('VITRINA_DOCUMENTO', ''),

    // Correo donde la gente ejerce sus derechos (consultas, reclamos, borrado).
    'correo_contacto' => env('VITRINA_CORREO_CONTACTO', 'soporte@vitrina.example'),

    'ciudad' => env('VITRINA_CIUDAD', 'Maicao, La Guajira, Colombia'),

    // Dirección y teléfono del responsable. El Decreto 1377 de 2013 (art. 13)
    // exige que la política de privacidad los muestre: llenarlos en producción.
    // Vacíos, la política no muestra esas líneas.
    'direccion' => env('VITRINA_DIRECCION', ''),
    'telefono' => env('VITRINA_TELEFONO', ''),

    // Fotos de referencia (frente y calle a cada lado) al guardar una dirección
    // de entrega. Opcionales mientras se prueba; en producción poner true y
    // cambiar también FOTOS_OBLIGATORIAS en frontend/src/components/FotosDireccion.tsx.
    'fotos_entrega_obligatorias' => (bool) env('FOTOS_ENTREGA_OBLIGATORIAS', false),

    // Soporte por WhatsApp: número con indicativo (573001234567). Vacío, la app
    // no muestra el botón. Horario de oficina: fuera de él la app avisa que la
    // respuesta llega al volver (ver App\Support\Soporte).
    'soporte_whatsapp' => env('VITRINA_SOPORTE_WHATSAPP', ''),
    'soporte_dias' => [1, 2, 3, 4, 5], // ISO: 1 = lunes … 7 = domingo
    'soporte_desde' => '08:00',
    'soporte_hasta' => '18:00',
    'soporte_horario' => 'Lunes a viernes de 8:00 a. m. a 6:00 p. m.',

    // Solicitudes por minuto a la API (throttle:api-ip): sin sesión, desde
    // una misma IP; con sesión, por persona, sin importar la IP. El de IP
    // solo se sube en el entorno de pruebas de carga.
    'limite_api_ip' => (int) env('VITRINA_LIMITE_API_IP', 300),
    'limite_api_usuario' => (int) env('VITRINA_LIMITE_API_USUARIO', 300),

    // Droguerías, medicamentos y la consulta «¿Te sientes mal?». Apagado: Google
    // Play exige cuenta de organización para funciones médicas. Leer
    // App\Support\Droguerias antes de encenderlo.
    'droguerias' => (bool) env('VITRINA_DROGUERIAS', false),

    // Login web (/login: QR, WhatsApp, Google y usuario del administrador).
    // En false, /login muestra «cerrado por ahora» y no deja entrar a nadie
    // nuevo al panel del negocio ni al del administrador; las sesiones ya
    // abiertas siguen. Ver App\Http\Middleware\LoginWebAbierto.
    'login_web' => (bool) env('VITRINA_LOGIN_WEB', true),
    // Con el login cerrado, estos celulares (separados por comas) sí entran,
    // solo por WhatsApp, desde /login?administrador.
    'login_web_permitidos' => env('VITRINA_LOGIN_WEB_PERMITIDOS', ''),
];
