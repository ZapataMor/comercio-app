@extends('layouts.documento')

@section('titulo', 'Política de privacidad')
@section('descripcion', 'Cómo Vitrina recoge, usa, comparte y protege tus datos personales, según la Ley 1581 de 2012.')
@section('encabezado', 'Política de tratamiento de datos personales')
@section('vigencia', 'Vigente desde el 6 de noviembre de 2026 · Última actualización: 27 de diciembre de 2026 (versión 4).')

@php
    $responsable = config('vitrina.responsable');
    $documento = config('vitrina.documento');
    $correo = config('vitrina.correo_contacto');
    $ciudad = config('vitrina.ciudad');
    $direccion = config('vitrina.direccion');
    $telefono = config('vitrina.telefono');
    $indice = [
        'responsable' => 'Responsable',
        'resumen' => 'En pocas palabras',
        'alcance' => '1. A quién aplica',
        'datos' => '2. Qué datos recogemos',
        'sensibles' => '3. Datos sensibles',
        'menores' => '4. Niños y adolescentes',
        'finalidades' => '5. Para qué los usamos',
        'permisos' => '6. Ubicación y permisos del teléfono',
        'publico' => '7. Lo que otros ven de ti',
        'compartir' => '8. Con quién los compartimos',
        'gestion' => '9. Datos que nos confían los negocios',
        'internacional' => '10. Datos fuera de Colombia',
        'automatizadas' => '11. Decisiones automáticas',
        'comunicaciones' => '12. Mensajes que te enviamos',
        'derechos' => '13. Tus derechos',
        'procedimiento' => '14. Consultas y reclamos',
        'eliminar' => '15. Eliminar tu cuenta',
        'conservacion' => '16. Cuánto tiempo los guardamos',
        'seguridad' => '17. Seguridad e incidentes',
        'terceros' => '18. Servicios de otros',
        'cambios' => '19. Cambios y vigencia',
    ];
@endphp

@section('documento')
<p id="responsable">
    Esta política explica cómo <strong>{{ $responsable }}</strong>, responsable de la app y del sitio
    <strong>Vitrina</strong>, recoge, usa, comparte, guarda y protege los datos personales, de acuerdo con el
    artículo 15 de la Constitución, la Ley 1581 de 2012, el Decreto 1074 de 2015 (que compila el Decreto 1377 de 2013)
    y las instrucciones de la Superintendencia de Industria y Comercio (SIC).
</p>

<ul class="doc-ficha">
    <li><strong>Responsable del tratamiento:</strong> {{ $responsable }}</li>
    @if (filled($documento))
        <li><strong>Identificación:</strong> {{ $documento }}</li>
    @endif
    <li><strong>Domicilio:</strong> {{ $ciudad }}</li>
    @if (filled($direccion))
        <li><strong>Dirección:</strong> {{ $direccion }}</li>
    @endif
    @if (filled($telefono))
        <li><strong>Teléfono:</strong> {{ $telefono }}</li>
    @endif
    <li><strong>Correo para datos personales:</strong> <a href="mailto:{{ $correo }}">{{ $correo }}</a></li>
    <li><strong>Quién atiende tus solicitudes:</strong> el equipo de soporte de Vitrina, encargado de la protección de datos.</li>
</ul>

<div class="doc-nota" id="resumen">
    <p><strong>En pocas palabras:</strong></p>
    <ul>
        <li>Recogemos solo lo que necesita cada función: para pedir, tu nombre, celular y dirección.</li>
        <li>El negocio y el domiciliario de un pedido ven solo lo necesario para atenderlo.</li>
        <li>Lo que cuentas a una droguería y la foto de tu fórmula son <strong>datos de salud</strong>: darlos es voluntario y solo los ven las droguerías que te pueden atender.</li>
        <li>No vendemos ni alquilamos tus datos, no los usamos para publicidad de terceros y no te enviamos publicidad.</li>
        <li>Puedes ver, corregir y borrar tus datos, y eliminar tu cuenta desde la app cuando quieras.</li>
    </ul>
</div>

<p>
    Al crear tu cuenta marcas la casilla en la que aceptas esta política: así nos das tu autorización previa, expresa e
    informada, y guardamos la fecha en que la diste como prueba. Para los datos sensibles te pedimos además una
    autorización aparte en el momento de darlos (ver el punto 3). Hay una versión corta en el
    <a href="{{ route('aviso-privacidad') }}">aviso de privacidad</a>.
</p>

<h2 id="alcance">1. A quién aplica</h2>
<p>Esta política aplica a todas las personas cuyos datos tratamos por medio de la app, el sitio o el soporte de Vitrina:</p>
<ul>
    <li><strong>Clientes:</strong> quienes piden a los negocios o hacen consultas abiertas (droguerías y listas de mercado).</li>
    <li><strong>Negocios:</strong> sus dueños y las personas de su equipo (trabajadores) con acceso al negocio.</li>
    <li><strong>Domiciliarios</strong> que llevan pedidos.</li>
    <li><strong>Pasajeros y conductores</strong> de Transporte, y las personas para quienes un pasajero pide un viaje.</li>
    <li>Quienes <strong>publican o se postulan a empleos</strong>, y quienes publican <strong>propiedades</strong> o <strong>actividades</strong>.</li>
    <li>Quienes dejan sus datos en el <strong>pre-registro</strong>, en el formulario de contacto o escriben al soporte.</li>
    <li>Quienes visitan el sitio.</li>
</ul>
<p>
    Los datos que un negocio guarda en <strong>Vitrina Gestión</strong> sobre sus propios clientes, trabajadores y
    trabajos tienen reglas distintas: ahí el responsable es el negocio y Vitrina solo los guarda por encargo suyo
    (ver el punto 9).
</p>

<h2 id="datos">2. Qué datos recogemos</h2>
<h3>Los que tú nos das</h3>
<ul>
    <li><strong>Cuenta:</strong> nombre, apellidos, celular, correo electrónico (si lo agregas), direcciones, barrio y las fotos de referencia de tus direcciones si las agregas. Tu clave de 4 números se guarda cifrada: nadie en Vitrina puede leerla.</li>
    <li><strong>Si entras con Google:</strong> Google nos entrega tu nombre, tu correo y un identificador de tu cuenta de Google, solo cuando tú lo eliges. Nunca recibimos tu contraseña de Google.</li>
    <li><strong>Pedidos:</strong> lo que pides, el negocio, la dirección y el teléfono de entrega, las notas, la forma de pago, los estados del pedido, los reportes de problemas y las calificaciones.</li>
    <li><strong>Devoluciones:</strong> la cuenta (Nequi, Daviplata, banco o llave) que escribes para que el negocio te devuelva una transferencia, y el comprobante que adjunte el negocio.</li>
    <li><strong>Consultas abiertas:</strong> en una <em>lista de mercado</em>, los productos que buscas; en una <em>consulta a droguerías</em>, lo que sientes o necesitas y, si quieres, la foto de tu fórmula médica (datos sensibles, ver el punto 3). En ambas, el barrio y el punto de entrega.</li>
    <li><strong>Reseñas</strong> que escribes de tiendas y productos, y los reportes que haces de reseñas de otros.</li>
    <li><strong>Si tienes un negocio:</strong> los datos del negocio (nombre, tipo, dirección, ubicación en el mapa, horarios, fotos, catálogo), las cuentas donde recibe transferencias, quiénes forman su equipo y sus permisos, y los datos de identificación que exige la ley a quien vende por un portal de contacto (nombre o razón social, cédula o NIT, dirección y teléfono). Si pagas una membresía, el plan y cada pago (no los datos de tu tarjeta).</li>
    <li><strong>Si trabajas en un negocio:</strong> tu nombre, celular, rol y las tareas que te asignan; si el negocio usa la marcación de llegada, las horas a las que entras y sales.</li>
    <li><strong>Si pides ser domiciliario:</strong> la placa de tu vehículo y su foto, tres fotos del vehículo, una foto de tu cara y la foto de tu cédula por los dos lados.</li>
    <li><strong>Si eres domiciliario:</strong> las entregas que tomas y sus tiempos, el dinero que cobras por cuenta de cada negocio y lo que le entregas.</li>
    <li><strong>Si eres conductor de Transporte:</strong> tu foto, la foto de tu vehículo, la marca, el color y la placa, las fotos de tu licencia de conducción, del SOAT y de la revisión técnico-mecánica con sus fechas de vencimiento, los viajes que haces y sus calificaciones.</li>
    <li><strong>Si pides un viaje:</strong> de dónde sales, a dónde vas, el precio acordado, lo que escribas para el conductor y las calificaciones. Si lo pides para otra persona, su nombre y su celular. Si tocas «Emergencia», quién la tocó, el viaje y dónde iba.</li>
    <li><strong>Empleos:</strong> si publicas una vacante, sus datos y el nombre y celular de contacto. Si te postulas, el celular al que quieres que te escriban, tu mensaje y, si la adjuntas, tu hoja de vida.</li>
    <li><strong>Propiedades y actividades:</strong> lo que publicas (descripción, precio, dirección o lugar, fotos) y el nombre y celular de contacto.</li>
    <li><strong>Pre-registro y contacto:</strong> lo que escribes en esos formularios, y las fotos de la fachada o de las propiedades si las adjuntas.</li>
</ul>
<h3>Los que se generan al usar Vitrina</h3>
<ul>
    <li><strong>Ubicación GPS</strong> en los casos del punto 6.</li>
    <li><strong>Identificador de notificaciones</strong> de tu teléfono (Firebase Cloud Messaging) y la lista de teléfonos de confianza desde los que entraste.</li>
    <li><strong>Visitas a tiendas:</strong> cuándo entras a ver un negocio. El negocio solo ve cuántas visitas y cuántas personas distintas tuvo, nunca quién lo visitó.</li>
    <li><strong>Reputación:</strong> los puntos que suben o bajan el nivel de confiabilidad de los negocios y domiciliarios según lo que pasa en sus pedidos (ver el punto 11).</li>
    <li><strong>Informes de fallas:</strong> el modelo del teléfono, la versión de Android y de la app y lo que la app estaba haciendo cuando falló. No incluyen tu nombre, tu correo ni tu teléfono.</li>
    <li><strong>Registros técnicos</strong> del servidor (dirección IP, fecha, página o función pedida), que guardamos por seguridad, y las cookies necesarias del sitio (ver la <a href="{{ route('cookies') }}">política de cookies</a>).</li>
</ul>
<h3>Lo que no recogemos</h3>
<ul>
    <li>Datos de tarjetas ni claves bancarias: los pedidos y los viajes se pagan en efectivo o por transferencia por fuera de la app, y las membresías las cobra una pasarela de pagos bajo su propia política.</li>
    <li>Tus contactos, tus fotos (salvo las que eliges subir), tu micrófono ni tus otras apps.</li>
    <li>Datos biométricos: las fotos de los conductores y domiciliarios las revisa una persona; no usamos reconocimiento facial.</li>
</ul>
<p>Si no nos das un dato que una función necesita (por ejemplo, la dirección para un pedido), no podrás usar esa función, pero sí el resto de la app.</p>

<h2 id="sensibles">3. Datos sensibles</h2>
<p>
    Son datos sensibles los que afectan tu intimidad o cuyo mal uso puede llevar a discriminarte, como los de salud.
    En Vitrina aparecen en estos casos, y en todos <strong>darlos es voluntario: no estás obligado a autorizar su
    tratamiento</strong> y ninguna otra función depende de ellos.
</p>
<ul>
    <li><strong>Consulta a droguerías:</strong> lo que cuentas sobre cómo te sientes y la foto de tu fórmula médica son datos de salud. Antes de publicar la consulta te pedimos que autorices expresamente que la lean las droguerías abiertas cercanas. Ellas ven el texto, la fórmula y tu barrio, <strong>no tu nombre ni tu celular</strong>, hasta que eliges una; esa droguería recibe entonces los datos del pedido. Ojo: si tu fórmula trae tu nombre o tu documento, las droguerías que la vean los conocerán; puedes tapar esos datos antes de tomar la foto. Usamos esta información solo para que te ofrezcan productos y para mostrarte el aviso de urgencias (línea 123) cuando escribes algo que puede ser una emergencia. No la usamos para publicidad ni para crear perfiles de salud.</li>
    <li><strong>Conductores:</strong> la foto de tu cara la ve el pasajero para reconocerte al recogerlo. Tus documentos (licencia, SOAT, revisión) solo los ve el equipo de Vitrina.</li>
    <li><strong>Domiciliarios:</strong> las fotos de tu cara, tu cédula y tu vehículo solo las ve el equipo de Vitrina, para comprobar quién eres antes de dejarte repartir. No se las mostramos a los clientes ni a los negocios.</li>
    <li><strong>Hojas de vida:</strong> no las pedimos con datos sensibles. Te sugerimos no incluir en ella tu estado de salud, tu religión, tu orientación sexual, tu filiación política ni tu origen étnico.</li>
    <li><strong>Lo que escribes libremente</strong> (notas de pedidos, mensajes, reseñas): no pongas allí datos sensibles tuyos ni de otros.</li>
</ul>
<p>Los datos sensibles se guardan en un almacenamiento privado, sin direcciones públicas, y solo los ven las personas que se indican arriba.</p>

<h2 id="menores">4. Niños y adolescentes</h2>
<p>
    Vitrina no está dirigida a menores de 14 años y no recogemos a sabiendas sus datos. Entre 14 y 17 años solo se
    puede usar la app como cliente o pasajero, con la autorización de los padres o del representante legal, que
    responden por ese uso. Para tener un negocio, ser domiciliario, ser conductor o publicar empleos, propiedades o
    actividades hay que ser mayor de edad. Si sabemos que tenemos datos de un menor sin esa autorización, los
    borramos. Si eres padre, madre o representante y crees que tu hijo nos dio sus datos, escríbenos.
</p>

<h2 id="finalidades">5. Para qué los usamos</h2>
<ul>
    <li>Crear tu cuenta, verificar tu celular con un código por WhatsApp, recordar tus teléfonos de confianza y proteger tu cuenta de accesos ajenos.</li>
    <li>Llevar tus pedidos: que el negocio los prepare, que un domiciliario los entregue y que ambos puedan contactarte.</li>
    <li>Hacer llegar tus consultas abiertas a los negocios cercanos de su tipo y mostrarte sus ofertas.</li>
    <li>Llevar los viajes de Transporte, revisar a los conductores y a los domiciliarios antes de que trabajen y atender los avisos de emergencia.</li>
    <li>Publicar las vacantes, propiedades y actividades, y hacer llegar las postulaciones a quien publicó la vacante.</li>
    <li>Avisarte del estado de tus pedidos, consultas, viajes, postulaciones, invitaciones y novedades de tu negocio.</li>
    <li>Recomendarte en cada tienda los platos que ya pediste varias veces con los mismos ajustes.</li>
    <li>Publicar tus reseñas con tu nombre y la inicial de tu apellido, y revisar las que otros reportan.</li>
    <li>Llevar la reputación de negocios y domiciliarios, medir la calidad del servicio y prevenir fraudes, abusos y suplantaciones.</li>
    <li>Llevar el registro de identificación de los negocios que exige el artículo 53 de la Ley 1480 de 2011, y entregarlo al cliente que lo pida para reclamar y a las autoridades.</li>
    <li>Darles a los negocios con Vitrina Gestión las herramientas para manejar su operación (punto 9).</li>
    <li>Cobrar las membresías de los negocios y emitir sus comprobantes y facturas.</li>
    <li>Encontrar y corregir fallas de la app y del sitio, y sacar estadísticas de uso sin identificar a nadie.</li>
    <li>Atender tus peticiones, quejas y reclamos, y defendernos o defender a otros usuarios ante una reclamación.</li>
    <li>Cumplir obligaciones legales, contables y tributarias, y responder a las autoridades que lo pidan con base en la ley.</li>
</ul>
<p>
    No usamos tus datos para publicidad de terceros, no los vendemos ni creamos perfiles para venderlos. Si algún
    día queremos usarlos para algo distinto, te pediremos una nueva autorización.
</p>

<h2 id="permisos">6. Ubicación y permisos del teléfono</h2>
<table class="doc-tabla">
    <thead>
        <tr><th>Permiso</th><th>Para qué</th><th>Cuándo</th></tr>
    </thead>
    <tbody>
        <tr><td>Ubicación (clientes)</td><td>Mostrarte dónde estás en el mapa y ayudarte a marcar tu dirección.</td><td>Solo cuando tocas el botón de tu ubicación. No se guarda en tu cuenta.</td></tr>
        <tr><td>Ubicación (domiciliarios)</td><td>Que el cliente y el negocio sepan por dónde va el pedido.</td><td>Mientras estás en turno, llevas una entrega o le debes dinero a un negocio, incluso con la pantalla apagada. La app muestra una notificación fija mientras la comparte.</td></tr>
        <tr><td>Ubicación (conductores)</td><td>Mostrarte viajes cercanos y que el pasajero vea por dónde vas.</td><td>Mientras estás en línea o llevas a un pasajero, incluso con la pantalla apagada, con notificación fija.</td></tr>
        <tr><td>Cámara y fotos</td><td>Subir las fotos que tú eliges: de tu dirección, tu negocio, tus productos, tu fórmula, tus documentos o tu hoja de vida.</td><td>Solo cuando eliges subir una.</td></tr>
        <tr><td>Notificaciones</td><td>Avisos de pedidos, consultas y viajes; en los negocios, la alarma de pedidos nuevos.</td><td>Mientras las tengas activadas.</td></tr>
        <tr><td>Teléfono</td><td>Abrir la llamada al negocio, al domiciliario, al cliente o al 123.</td><td>Solo cuando tocas el botón de llamar.</td></tr>
    </tbody>
</table>
<p>Puedes negar o quitar cualquier permiso desde los ajustes de tu teléfono. Sin el de ubicación, un domiciliario o un conductor no puede trabajar con la app.</p>

<h2 id="publico">7. Lo que otros ven de ti</h2>
<ul>
    <li><strong>Reseñas:</strong> las ve cualquier usuario, con tu nombre y la inicial de tu apellido.</li>
    <li><strong>Vacantes, propiedades y actividades:</strong> lo que publicas, incluido el nombre y el celular de contacto, lo ve cualquier usuario de la app. Publica solo un celular que quieras compartir.</li>
    <li><strong>Postulaciones:</strong> tu celular, tu mensaje y tu hoja de vida solo los ve quien publicó la vacante. Desde que te escoge o te escribe, quien publicó decide qué hace con ellos y responde por ese uso.</li>
    <li><strong>Negocios:</strong> su nombre, dirección, ubicación, horarios, catálogo, reseñas y los datos de identificación que exige la ley son públicos dentro de Vitrina.</li>
    <li><strong>Conductores:</strong> el pasajero ve tu nombre, tu foto, tu vehículo, la placa y tus calificaciones.</li>
</ul>

<h2 id="compartir">8. Con quién los compartimos</h2>
<ul>
    <li><strong>El negocio</strong> al que le pides y <strong>el domiciliario</strong> que toma tu pedido ven tu nombre, la dirección de entrega, el teléfono y las notas, solo para atender ese pedido. Cuando el negocio te devuelve una transferencia, ve la cuenta que escribiste para eso.</li>
    <li><strong>La ubicación del domiciliario</strong> la ve el cliente mientras le lleva su pedido, y el negocio mientras lo lleva o mientras le deba dinero de ese pedido.</li>
    <li><strong>En una consulta abierta,</strong> los negocios cercanos de su tipo ven lo que pediste y tu barrio; el que eliges recibe los datos del pedido.</li>
    <li><strong>En un viaje de Transporte,</strong> los conductores cercanos ven el nombre del pasajero, de dónde sale y a dónde va; el elegido, también sus apellidos y su teléfono, y los de la persona que viaja si lo pidió para ella. El pasajero ve de los conductores lo que dice el punto 7; del que elige, también su teléfono y su ubicación mientras dura el viaje.</li>
    <li><strong>Quien tenga el enlace de seguimiento</strong> que compartas de un viaje ve el nombre, la foto, el vehículo y la placa del conductor, por dónde va, de dónde salió y a dónde se dirige, sin teléfonos ni el nombre del pasajero. El enlace deja de funcionar una hora después de que el viaje termina.</li>
    <li><strong>El equipo de Vitrina</strong>, solo el personal autorizado y en lo que necesita para su trabajo (soporte, revisión de conductores y domiciliarios, reportes, moderación). El panel de administración deja registro de lo que hace cada persona.</li>
    <li><strong>Proveedores que tratan datos por encargo nuestro</strong> y solo para prestarnos su servicio: el servidor donde funciona Vitrina; Google Firebase (notificaciones); Meta (códigos por WhatsApp); Google (acceso con tu cuenta de Google); OpenFreeMap con datos de OpenStreetMap (mapas: al ver el mapa, tu teléfono les pide las imágenes de la zona y ellos ven tu dirección IP); la pasarela de pagos (membresías); Sentry (reporte de fallas) y el proveedor de correo electrónico. Les exigimos tratar los datos con seguridad y confidencialidad.</li>
    <li><strong>Autoridades</strong>, cuando la ley lo exija o lo ordene un juez o una autoridad administrativa en ejercicio de sus funciones, y la SIC cuando pida el registro de identificación de un negocio.</li>
    <li><strong>Un comprador o sucesor</strong> si Vitrina se vende, se fusiona o pasa a otra empresa. El nuevo responsable deberá respetar esta política y te avisaremos antes.</li>
</ul>
<p><strong>No vendemos, alquilamos ni cedemos tus datos</strong> para que otros te hagan publicidad.</p>

<h2 id="gestion">9. Datos que nos confían los negocios (Vitrina Gestión)</h2>
<p>
    Los negocios que usan Vitrina Gestión guardan en ella datos de sus propios clientes y trabajadores: cotizaciones,
    visitas para medir, garantías, niveles y descuentos de clientes, tareas, horarios, llegadas, novedades de personal
    y pantallas para marcar la llegada con código QR. Sobre esos datos, <strong>el negocio es el responsable del
    tratamiento</strong>: él decide qué guarda y para qué, y debe tener la autorización de sus clientes y trabajadores
    y su propia política de datos. <strong>Vitrina es el encargado</strong>: los guarda y procesa solo para prestarle el
    servicio al negocio, según sus instrucciones y las <a href="{{ route('gestion') }}">condiciones de Vitrina Gestión</a>,
    que hacen de contrato de transmisión de datos (artículo 25 del Decreto 1377 de 2013).
</p>
<p>
    Si eres cliente o trabajador de uno de esos negocios y quieres conocer, corregir o borrar tus datos, pídeselo al
    negocio. Si nos escribes a nosotros, le pasamos tu solicitud y lo ayudamos a responderte.
</p>

<h2 id="internacional">10. Datos fuera de Colombia</h2>
<p>
    Algunos proveedores del punto 8 (Google, Meta, Sentry y, según dónde estén sus servidores, el de correo) guardan o
    procesan datos fuera de Colombia, sobre todo en Estados Unidos y en la Unión Europea, que la SIC reconoce con
    niveles adecuados de protección, o bajo contratos que exigen protegerlos como lo pide la ley colombiana. Es una
    transmisión: ellos tratan los datos por cuenta nuestra y para nuestras finalidades. Al aceptar esta política
    autorizas esa transmisión, como permiten los artículos 26 de la Ley 1581 de 2012 y 25 del Decreto 1377 de 2013.
</p>

<h2 id="automatizadas">11. Decisiones automáticas</h2>
<ul>
    <li><strong>Reputación:</strong> el nivel de confiabilidad de negocios y domiciliarios se calcula solo, con los puntos de lo que pasa en sus pedidos (entregas a tiempo, pedidos que nunca llegaron, calificaciones). Si baja de un límite o hay dos faltas graves seguidas, la cuenta queda pausada. Siempre puedes pedir que una persona del equipo revise tu caso: si un evento fue injusto, se anula y el nivel se recalcula.</li>
    <li><strong>Orden de las consultas abiertas:</strong> las ofertas se muestran en el orden en que llegan, no por un perfil tuyo.</li>
    <li><strong>Aviso de urgencias:</strong> si lo que escribes a una droguería contiene frases de alarma, la app te muestra el aviso de llamar al 123 antes de publicarla. No decide por ti: puedes publicarla igual.</li>
    <li><strong>Recomendaciones:</strong> se basan solo en lo que ya pediste en esa misma tienda.</li>
</ul>

<h2 id="comunicaciones">12. Mensajes que te enviamos</h2>
<p>
    Te enviamos notificaciones, mensajes por WhatsApp o correos <strong>solo sobre tu cuenta y lo que estás
    haciendo</strong>: códigos de verificación, estados de pedidos, consultas y viajes, avisos de seguridad,
    recordatorios de la membresía y cambios de estas políticas. Hoy no enviamos publicidad. Si algún día lo hacemos,
    será solo con tu autorización previa, en los días y horarios que permite la Ley 2300 de 2023, y podrás dejar de
    recibirla cuando quieras. Las notificaciones las controlas desde los ajustes de tu teléfono.
</p>

<h2 id="derechos">13. Tus derechos</h2>
<p>Como titular puedes, en cualquier momento y sin costo:</p>
<ul>
    <li><strong>Conocer</strong> los datos que tenemos de ti, al menos una vez al mes y cada vez que cambie esta política.</li>
    <li><strong>Actualizar y rectificar</strong> tus datos, desde <em>Mi perfil</em> en la app o escribiéndonos.</li>
    <li><strong>Pedir prueba</strong> de la autorización que nos diste.</li>
    <li><strong>Saber qué uso</strong> le hemos dado a tus datos.</li>
    <li><strong>Revocar</strong> la autorización, del todo o para una finalidad, y <strong>pedir que borremos</strong> tus datos, salvo cuando la ley o un contrato vigente nos obliguen a conservarlos.</li>
    <li><strong>No responder</strong> preguntas sobre datos sensibles o de menores de edad.</li>
    <li><strong>Presentar quejas ante la SIC</strong> por infracciones a la ley, después de haber hecho tu consulta o reclamo ante nosotros.</li>
</ul>

<h2 id="procedimiento">14. Consultas y reclamos</h2>
<p>
    Escríbenos a <a href="mailto:{{ $correo }}">{{ $correo }}</a>@if (filled($telefono)) o llámanos al {{ $telefono }}@endif.
    También puedes usar la página de <a href="{{ route('sitio.contacto') }}">contacto y PQR</a>. Para atenderte necesitamos tu nombre,
    el celular o correo de tu cuenta, qué pides y, si es un reclamo, los hechos y los documentos que quieras aportar.
    Si escribes desde un correo o un celular distinto al de tu cuenta, podemos pedirte que confirmes tu identidad
    antes de entregarte datos.
</p>
<ul>
    <li><strong>Consultas</strong> (qué datos tenemos y cómo los usamos): respondemos en máximo 10 días hábiles desde el día siguiente a recibirlas. Si no alcanzamos, te avisamos el motivo y respondemos en máximo 5 días hábiles más.</li>
    <li><strong>Reclamos</strong> (corregir, actualizar, borrar, revocar o un incumplimiento): respondemos en máximo 15 días hábiles. Si no alcanzamos, te avisamos el motivo y respondemos en máximo 8 días hábiles más. Si falta información, te la pedimos en los 5 días siguientes; si no la envías en 2 meses, entendemos que desististe. Mientras lo resolvemos, marcamos el dato como «reclamo en trámite».</li>
</ul>
<p>
    Pueden hacerlo el titular, sus causahabientes (con prueba de esa calidad), su representante o apoderado (con el
    poder), y quien estipule a favor de otro. Los derechos de los menores los ejercen sus representantes legales.
</p>

<h2 id="eliminar">15. Eliminar tu cuenta</h2>
<p>
    Puedes eliminarla desde la app (<em>Mi perfil → Eliminar mi cuenta</em>) o en
    <a href="{{ route('eliminar-cuenta') }}">esta página</a>, aunque ya no tengas la app.
    Al hacerlo borramos tu nombre, correo, teléfono, direcciones, el texto de tus reseñas, las fotos de tus fórmulas,
    las que enviaste para ser domiciliario o conductor,
    tus postulaciones y hojas de vida, las vacantes, propiedades y actividades que publicaste, tus sesiones y tus
    teléfonos de confianza. Conservamos, sin tus datos de contacto, el registro de los pedidos y viajes ya hechos,
    porque forma parte de la contabilidad de los negocios y sirve para atender reclamos. Si eres el único dueño de un
    negocio, el negocio se cierra y deja de aparecer en la app.
</p>

<h2 id="conservacion">16. Cuánto tiempo los guardamos</h2>
<table class="doc-tabla">
    <thead>
        <tr><th>Datos</th><th>Cuánto tiempo</th></tr>
    </thead>
    <tbody>
        <tr><td>Cuenta, direcciones, reseñas, hojas de vida y fórmulas</td><td>Mientras tengas la cuenta, o hasta que los borres o pidas borrarlos.</td></tr>
        <tr><td>Fotos y placa de quien pide ser domiciliario</td><td>Mientras se revisan y mientras seas domiciliario. Se borran cuando retiras la solicitud, dejas de serlo o eliminas tu cuenta.</td></tr>
        <tr><td>Pedidos, viajes y pagos de membresías (sin tus datos de contacto si eliminaste la cuenta)</td><td>Hasta 10 años, por las normas contables y comerciales (artículo 28 de la Ley 962 de 2005) y para atender reclamos.</td></tr>
        <tr><td>Registro de identificación de los negocios</td><td>Mientras el negocio esté en Vitrina y hasta 10 años después, para atender reclamos y requerimientos de autoridades.</td></tr>
        <tr><td>Ubicación GPS de domiciliarios y conductores</td><td>La de un pedido o viaje, junto con él; la de los turnos, solo el tiempo necesario para operar.</td></tr>
        <tr><td>Avisos de emergencia</td><td>El tiempo necesario para atenderlos y para entregarlos a las autoridades que los pidan.</td></tr>
        <tr><td>Pre-registros</td><td>Hasta crear tu cuenta o, si no se crea, hasta que lo pidas o se publique la app.</td></tr>
        <tr><td>Informes de fallas y registros del servidor</td><td>Se borran periódicamente.</td></tr>
        <tr><td>Datos de Vitrina Gestión</td><td>Lo que diga el negocio responsable; al terminar el servicio se le devuelven o se borran, según las condiciones de Gestión.</td></tr>
    </tbody>
</table>

<h2 id="seguridad">17. Seguridad e incidentes</h2>
<p>
    Protegemos los datos con medidas técnicas, humanas y administrativas: tu clave se guarda cifrada, la app y el
    sitio se comunican con el servidor por conexión segura (HTTPS), los teléfonos nuevos se verifican con un código,
    los intentos fallidos bloquean la cuenta, las fotos privadas (fórmulas, documentos, hojas de vida) no tienen
    direcciones públicas, hacemos copias de respaldo y solo el personal autorizado entra al panel de administración,
    que deja registro de lo que hace. Quienes tratan datos en Vitrina tienen deber de confidencialidad, incluso cuando
    terminan su relación con nosotros.
</p>
<p>
    Ningún sistema es infalible. Si detectamos un incidente que afecte tus datos, lo informaremos a la SIC en los
    plazos que ella fija, te avisaremos sin demora si te afecta y te diremos qué hacer para protegerte.
</p>

<h2 id="terceros">18. Servicios de otros</h2>
<p>
    Cuando entras con Google, pagas una membresía en la pasarela, abres WhatsApp para hablar con un negocio o haces
    una transferencia por Nequi, Daviplata o tu banco, esos servicios tratan tus datos bajo sus propias políticas,
    que te recomendamos leer. Lo mismo pasa con los negocios, domiciliarios, conductores y personas que publican en
    Vitrina: cuando reciben tus datos para atenderte, deben usarlos solo para eso, como les exigen nuestros
    <a href="{{ route('terminos') }}">términos</a>. Si alguno los usa mal, avísanos: podemos suspender su cuenta y
    ayudarte a reclamar.
</p>

<h2 id="cambios">19. Cambios y vigencia</h2>
<p>
    Si cambiamos esta política te avisaremos en la app y en este sitio antes de que empiece a regir. Si el cambio es
    sobre las finalidades o sobre quién es el responsable, te pediremos una nueva autorización. Esta versión rige desde
    la fecha de su última actualización, y las bases de datos estarán vigentes mientras Vitrina preste sus servicios y
    se necesiten para las finalidades de esta política.
</p>
@endsection
