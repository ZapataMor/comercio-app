@extends('layouts.documento')

@section('titulo', 'Condiciones de Vitrina Gestión')
@section('descripcion', 'Reglas del panel de gestión para negocios y cómo trata Vitrina los datos de sus clientes y trabajadores.')
@section('etiqueta', 'Para negocios')
@section('encabezado', 'Condiciones de Vitrina Gestión')
@section('vigencia', 'Vigentes desde el 16 de diciembre de 2026.')

@php
    $responsable = config('vitrina.responsable');
    $documento = config('vitrina.documento');
    $correo = config('vitrina.correo_contacto');
    $indice = [
        'que-es' => '1. Qué es Vitrina Gestión',
        'roles' => '2. Quién responde por los datos',
        'negocio' => '3. Lo que debe hacer el negocio',
        'vitrina' => '4. Lo que hace Vitrina como encargado',
        'trabajadores' => '5. Trabajadores y marcación de llegada',
        'subencargados' => '6. Proveedores de Vitrina',
        'solicitudes' => '7. Solicitudes de los titulares',
        'incidentes' => '8. Incidentes de seguridad',
        'fin' => '9. Cuando termina el servicio',
        'responsabilidad' => '10. Responsabilidad',
        'cambios' => '11. Cambios',
    ];
@endphp

@section('documento')
<p>
    Estas condiciones aplican a los negocios que usan <strong>Vitrina Gestión</strong>, el panel web y las funciones
    de la app para manejar su operación, de <strong>{{ $responsable }}</strong>@if (filled($documento)) ({{ $documento }})@endif.
    Completan los <a href="{{ route('terminos') }}">términos y condiciones</a> y, si el negocio paga un plan, las
    <a href="{{ route('membresia') }}">condiciones de la membresía</a>. Al activar Gestión, el dueño del negocio las
    acepta en nombre de su negocio.
</p>

<p class="doc-nota">
    En pocas palabras: los datos de tus clientes y de tus trabajadores son <strong>de tu negocio</strong>. Tú decides
    qué guardas y para qué, y respondes por tener su autorización. Vitrina los guarda y los procesa solo para
    prestarte el servicio, nunca para otra cosa.
</p>

<h2 id="que-es">1. Qué es Vitrina Gestión</h2>
<p>
    Son herramientas para manejar el negocio: sedes, equipo y permisos, tareas, horarios y llegadas, novedades de
    personal, cotizaciones, visitas para medir, trabajos a la medida y sus etapas, garantías, inventario, herramientas,
    producción y clientes preferenciales, según los módulos activos de cada negocio. Todo el negocio se maneja en la
    web y la app hace lo del día a día.
</p>

<h2 id="roles">2. Quién responde por los datos</h2>
<ul>
    <li><strong>El negocio es el responsable del tratamiento</strong> de los datos personales que registra en Gestión sobre sus clientes, trabajadores, proveedores y demás personas (nombres, teléfonos, direcciones, trabajos, horarios, llegadas, novedades, descuentos, notas).</li>
    <li><strong>Vitrina es el encargado del tratamiento</strong>: trata esos datos por cuenta del negocio y solo según sus instrucciones, que son las que da al usar el panel.</li>
    <li>Estas condiciones son el <strong>contrato de transmisión de datos</strong> que exige el artículo 25 del Decreto 1377 de 2013 (artículo 2.2.2.25.5.2 del Decreto 1074 de 2015).</li>
    <li>Los datos de las cuentas de Vitrina (las de los clientes que piden por la app y la del propio dueño) siguen siendo responsabilidad de Vitrina, según su <a href="{{ route('privacidad') }}">política de privacidad</a>.</li>
</ul>

<h2 id="negocio">3. Lo que debe hacer el negocio</h2>
<ul>
    <li>Tener una política de tratamiento de datos propia y la autorización previa, expresa e informada de las personas cuyos datos registra, y conservar la prueba de esa autorización. Para sus trabajadores, informarles qué registra (por ejemplo, las horas de llegada y salida) y para qué.</li>
    <li>Registrar solo los datos que necesita, ciertos y al día. No registrar datos sensibles (salud, incapacidades con diagnóstico, religión, afiliación sindical, datos biométricos) salvo que la ley se lo permita y tenga la autorización explícita que exige; en las novedades de personal basta con el tipo y las fechas.</li>
    <li>Dar acceso al panel solo a las personas de su equipo que lo necesitan, con el permiso justo, y quitarlo cuando dejan el negocio. El negocio responde por lo que hagan esas personas.</li>
    <li>Cuidar los códigos de acceso y las pantallas de marcación de la sede, y avisarnos de inmediato si cree que alguien entró sin permiso.</li>
    <li>Atender las solicitudes de sus clientes y trabajadores sobre sus datos (punto 7).</li>
    <li>Cumplir las demás normas que le aplican: laborales, contables, tributarias y de protección al consumidor.</li>
</ul>

<h2 id="vitrina">4. Lo que hace Vitrina como encargado</h2>
<ul>
    <li>Tratar los datos solo para prestar el servicio de Gestión al negocio. No los usa para fines propios, no los vende, no los cruza con otros negocios ni los usa para publicidad.</li>
    <li>Protegerlos con medidas de seguridad técnicas, humanas y administrativas, y exigir confidencialidad a las personas de su equipo que los puedan ver, que lo hacen solo para soporte o para resolver una falla.</li>
    <li>No entregarlos a terceros, salvo a los proveedores del punto 6 o cuando lo ordene una autoridad con base en la ley; en ese caso avisará al negocio si la ley lo permite.</li>
    <li>Ayudar al negocio a responder las solicitudes de los titulares y los requerimientos de la Superintendencia de Industria y Comercio.</li>
    <li>Guardar los datos en Colombia o en los países donde están sus proveedores, con las garantías que exige la ley.</li>
</ul>

<h2 id="trabajadores">5. Trabajadores y marcación de llegada</h2>
<ul>
    <li>La marcación de llegada registra la hora en que el trabajador marca su entrada y su salida con el código QR de la pantalla de la sede. No usa la ubicación GPS del trabajador ni datos biométricos.</li>
    <li>Gestión es una herramienta de registro: no reemplaza las obligaciones laborales del negocio (contratos, nómina, seguridad social, control de jornada). Las decisiones sobre sus trabajadores las toma el negocio, no Vitrina.</li>
    <li>Usar Gestión no crea una relación laboral entre Vitrina y los trabajadores del negocio.</li>
</ul>

<h2 id="subencargados">6. Proveedores de Vitrina</h2>
<p>
    El negocio autoriza a Vitrina a apoyarse en los proveedores técnicos que nombra su
    <a href="{{ route('privacidad') }}#compartir">política de privacidad</a> (servidor, notificaciones, correo, reporte de
    fallas), algunos fuera de Colombia, que tratan los datos solo para prestar su servicio y con obligaciones de
    seguridad y confidencialidad. Si Vitrina cambia de proveedor de servidor, lo informará en la política.
</p>

<h2 id="solicitudes">7. Solicitudes de los titulares</h2>
<p>
    Si un cliente o un trabajador del negocio pide conocer, corregir o borrar sus datos, el negocio debe responderle
    en los plazos de la ley (10 días hábiles para consultas y 15 para reclamos). El panel le permite editarlos y
    borrarlos. Si la persona le escribe a Vitrina, Vitrina le pasará la solicitud al negocio en máximo 5 días hábiles
    y le avisará a la persona que debe responderla el negocio.
</p>

<h2 id="incidentes">8. Incidentes de seguridad</h2>
<p>
    Si Vitrina detecta un incidente que afecte los datos de Gestión de un negocio, se lo avisará sin demora, con lo que
    sepa de lo ocurrido y lo que está haciendo, para que el negocio, como responsable, pueda informarlo a la SIC y a
    las personas afectadas. Vitrina también lo informará a la SIC en lo que le corresponde como encargado.
</p>

<h2 id="fin">9. Cuando termina el servicio</h2>
<ul>
    <li>Si el negocio desactiva Gestión, cancela su plan o cierra su cuenta, puede pedir antes una copia de sus datos escribiendo a <a href="mailto:{{ $correo }}">{{ $correo }}</a>.</li>
    <li>Vitrina conserva los datos 90 días más por si el negocio vuelve, y después los borra o los deja sin datos que identifiquen a las personas, salvo lo que la ley obligue a conservar.</li>
    <li>Las copias de respaldo se borran solas al cumplir su ciclo.</li>
</ul>

<h2 id="responsabilidad">10. Responsabilidad</h2>
<ul>
    <li>El negocio responde por la legalidad de los datos que registra, por tener las autorizaciones y por el uso que su equipo haga del panel, y mantendrá indemne a Vitrina frente a reclamos que nazcan de su incumplimiento.</li>
    <li>Vitrina responde por tratar los datos según estas condiciones y por la seguridad del servicio.</li>
    <li>Gestión ayuda a llevar el negocio, pero las cotizaciones, precios, garantías, inventarios y cálculos los revisa y aprueba el negocio: es él quien responde ante sus clientes por lo que les ofrece.</li>
</ul>

<h2 id="cambios">11. Cambios</h2>
<p>
    Si cambiamos estas condiciones avisaremos al negocio en el panel y por correo con al menos 15 días de
    anticipación. Si no está de acuerdo, puede desactivar Gestión y pedir sus datos antes de que rijan.
</p>
@endsection
