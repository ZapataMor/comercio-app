@extends('layouts.documento')

@section('titulo', 'Términos y condiciones')
@section('descripcion', 'Las reglas para usar Vitrina como cliente, negocio, domiciliario, pasajero, conductor o anunciante.')
@section('encabezado', 'Términos y condiciones de uso')
@section('vigencia', 'Vigentes desde el 23 de noviembre de 2026 · Última actualización: 27 de diciembre de 2026 (versión 4).')

@php
    $responsable = config('vitrina.responsable');
    $documento = config('vitrina.documento');
    $correo = config('vitrina.correo_contacto');
    $ciudad = config('vitrina.ciudad');
    $indice = [
        'que-es' => '1. Qué es Vitrina',
        'cuenta' => '2. Tu cuenta',
        'pedidos' => '3. Pedidos y pagos',
        'clientes' => '4. Si eres cliente',
        'consultas' => '5. Consultas a droguerías y listas de mercado',
        'negocios' => '6. Si tienes un negocio',
        'domiciliarios' => '7. Si eres domiciliario',
        'transporte' => '8. Transporte: viajes entre pasajeros y conductores',
        'anuncios' => '9. Empleos, propiedades y actividades',
        'prohibido' => '10. Lo que no está permitido',
        'resenas' => '11. Reseñas y contenido',
        'suspension' => '12. Suspensión de cuentas',
        'responsabilidad' => '13. Responsabilidad',
        'propiedad' => '14. Propiedad intelectual',
        'comunicaciones' => '15. Avisos y comunicaciones',
        'cambios' => '16. Cambios, ley aplicable y reclamos',
        'generales' => '17. Disposiciones generales',
    ];
@endphp

@section('documento')
<p>
    Estos términos regulan el uso de la app y del sitio <strong>Vitrina</strong>, de
    <strong>{{ $responsable }}</strong>@if (filled($documento)) ({{ $documento }})@endif, con domicilio en {{ $ciudad }}.
    Al crear una cuenta o usar Vitrina los aceptas, junto con la
    <a href="{{ route('privacidad') }}">política de privacidad</a> y las reglas de
    <a href="{{ route('cancelaciones') }}">cancelaciones y devoluciones</a>, que forman parte de ellos.
    Si tienes un negocio con plan pago, también aplican las
    <a href="{{ route('membresia') }}">condiciones de la membresía</a>, y si usas Vitrina Gestión, sus
    <a href="{{ route('gestion') }}">condiciones</a>. Léelos antes de aceptar: si no estás de acuerdo, no uses Vitrina.
</p>

<p class="doc-nota">
    En pocas palabras: Vitrina es la vitrina donde los negocios de {{ $ciudad }} muestran lo que venden. Tú le
    compras <strong>directamente al negocio</strong>, le pagas a él en efectivo o por transferencia, y un
    domiciliario independiente te lleva el pedido. En <strong>Transporte</strong>, acuerdas el precio de un viaje
    con un conductor independiente y le pagas a él. En empleos, propiedades y actividades, cada persona publica sus
    propios anuncios. Vitrina no cobra comisión por pedido ni por viaje, no recibe tu dinero, no vende los productos
    y no presta el servicio de transporte.
</p>

<h2 id="que-es">1. Qué es Vitrina</h2>
<p>
    Vitrina es una plataforma tecnológica que pone en contacto a sus usuarios: <strong>clientes</strong>,
    que piden; <strong>negocios</strong>, que publican su catálogo y venden; <strong>domiciliarios</strong>, que
    llevan los pedidos; en Transporte, <strong>pasajeros</strong> que buscan un viaje y <strong>conductores</strong>
    que lo ofrecen; y personas que publican <strong>empleos, propiedades y actividades</strong>.
</p>
<p>
    Vitrina es un <strong>portal de contacto</strong> en los términos del numeral 18 del artículo 5 y del artículo 53 de
    la Ley 1480 de 2011 (Estatuto del Consumidor): la relación de consumo se concreta directamente entre el cliente y
    el negocio. Vitrina no vende los productos, no los fabrica, no los prepara, no los almacena ni los transporta, y
    no fija sus precios: el contrato de compra es entre el cliente y el negocio, y el de transporte, entre el
    domiciliario o el conductor y quien lo contrata. Vitrina no es una empresa de transporte, no tiene vehículos ni
    conductores propios y no tiene habilitación para prestar el servicio público de transporte.
</p>
<p>
    Como portal de contacto, Vitrina exige a cada negocio sus datos de identificación (nombre o razón social, cédula
    o NIT, dirección de notificaciones y teléfono), lleva un registro con ellos y te los entrega si los necesitas para
    presentar una queja o reclamo contra el negocio: escríbenos o repórtalo desde el pedido. También los entrega a la
    autoridad que los pida.
</p>
<p>Usar Vitrina como cliente, domiciliario, pasajero, conductor o anunciante es gratis. Los negocios pagan una membresía, según los <a href="{{ route('sitio.planes') }}">planes</a> vigentes.</p>

<h2 id="cuenta">2. Tu cuenta</h2>
<ul>
    <li>Te registras con tu celular, que verificamos con un código por WhatsApp, o con tu cuenta de Google, y eliges una clave de 4 números.</li>
    <li>Tus datos deben ser reales y estar al día. Una cuenta es de una sola persona: no la prestes ni la vendas, y no tengas varias para saltarte una suspensión.</li>
    <li>Cuida tu clave y tu teléfono. Lo que se haga con tu cuenta se entiende hecho por ti, salvo que nos avises que alguien más entró; desde ese aviso, bloqueamos el acceso.</li>
    <li>Debes tener al menos 14 años. Si eres menor de 18, necesitas la autorización de tus padres o representante legal, que responden por tu uso. Para tener un negocio, ser domiciliario, ser conductor o publicar empleos, propiedades o actividades debes ser mayor de edad.</li>
    <li>Puedes eliminar tu cuenta cuando quieras desde la app o en <a href="{{ route('eliminar-cuenta') }}">esta página</a>.</li>
</ul>

<h2 id="pedidos">3. Pedidos y pagos</h2>
<ul>
    <li><strong>Precios:</strong> los fija cada negocio, que responde por ellos. Antes de confirmar ves el resumen del pedido con el total y el valor del domicilio. Si algo se agota o el total cambia, te pedimos que lo confirmes antes de seguir.</li>
    <li><strong>Errores evidentes de precio:</strong> si por una falla técnica un producto aparece con un precio claramente equivocado, el negocio puede cancelar el pedido antes de prepararlo, sin costo para ti y devolviéndote lo que hayas pagado.</li>
    <li><strong>Pago:</strong> en efectivo al domiciliario o por transferencia a las cuentas del negocio que la app te muestra cuando el negocio acepta tu pedido. Vitrina nunca te pedirá que le transfieras a Vitrina ni tus contraseñas bancarias.</li>
    <li><strong>Tiempos:</strong> los tiempos de preparación y entrega que muestra la app son estimados por el negocio y el domiciliario, y pueden cambiar por el tráfico, el clima o la demanda.</li>
    <li><strong>Factura:</strong> si la necesitas, la expide el negocio, que es quien te vende.</li>
    <li><strong>Cancelaciones, devoluciones y ausencias:</strong> se rigen por las reglas de <a href="{{ route('cancelaciones') }}">cancelaciones y devoluciones</a>.</li>
    <li><strong>Garantía y retracto:</strong> la calidad, idoneidad y seguridad de los productos, la garantía legal y el derecho de retracto cuando proceda (artículos 7 y 47 de la Ley 1480 de 2011) corren por cuenta del negocio. Vitrina te ayuda a reclamar: repórtalo desde el pedido y le hacemos llegar tu reclamo al negocio.</li>
</ul>

<h2 id="clientes">4. Si eres cliente</h2>
<ul>
    <li>Revisa tu pedido, tu dirección y tu teléfono antes de confirmar, y está pendiente cuando llegue el domiciliario.</li>
    <li>Paga el total acordado. Si pagas por transferencia, avisa en la app con <em>Ya pagué</em> solo cuando de verdad lo hayas hecho.</li>
    <li>No hagas pedidos que no piensas recibir ni pedidos a nombre de otra persona sin su permiso.</li>
    <li>Al recibir, revisa que el pedido sea lo que pediste. Si hay un problema, repórtalo desde el pedido con fotos reales.</li>
    <li>Lee las indicaciones de uso y conservación de lo que compras, sobre todo de alimentos y medicamentos.</li>
    <li>Trata con respeto al negocio y al domiciliario.</li>
</ul>

<h2 id="consultas">5. Consultas a droguerías y listas de mercado</h2>
<p>
    En una consulta abierta cuentas qué necesitas y los negocios abiertos cercanos de ese tipo te hacen ofertas, en
    el orden en que llegan. Cuando eliges una, se crea un pedido con ese negocio y aplica todo lo del punto 3.
</p>
<ul>
    <li><strong>Vitrina no es un servicio de salud.</strong> No diagnostica, no receta, no da consejo médico ni farmacéutico y no reemplaza la consulta con un médico. Lo que te ofrezca una droguería es responsabilidad de esa droguería y de su personal.</li>
    <li><strong>Urgencias:</strong> si tienes una emergencia o síntomas graves, llama al <strong>123</strong> o ve a urgencias. La app te muestra ese aviso cuando detecta frases de alarma, pero puede no detectarlas todas: no esperes la respuesta de una droguería.</li>
    <li><strong>Fórmula médica:</strong> la droguería debe validar la fórmula y dispensar los medicamentos que la requieren según las normas sanitarias. Si no puede validarla, no debe venderlos y puede rechazar o cancelar el pedido. Los medicamentos de control especial no se venden por Vitrina.</li>
    <li><strong>Tus datos de salud:</strong> lo que cuentas y tu fórmula los ven las droguerías que pueden atenderte, sin tu nombre ni tu celular hasta que eliges una, como explica la <a href="{{ route('privacidad') }}#sensibles">política de privacidad</a>. Si tu fórmula trae tu nombre o tu documento, puedes taparlos antes de tomar la foto.</li>
    <li><strong>Listas de mercado:</strong> la tienda te dice qué tiene y a qué precio; lo de «otra marca» solo aparece si aceptaste reemplazos. Revisa la oferta antes de elegirla.</li>
    <li><strong>Para los negocios:</strong> oferta solo lo que tienes y al precio real, cumple lo que ofreces si te eligen y usa la consulta solo para responderla.</li>
</ul>

<h2 id="negocios">6. Si tienes un negocio</h2>
<ul>
    <li>Eres el vendedor y el proveedor ante el cliente: respondes por tus productos, precios, información, publicidad, garantía, retracto, facturación y devoluciones, según el Estatuto del Consumidor (Ley 1480 de 2011) y las normas de tu actividad.</li>
    <li>Entrega a Vitrina tus datos de identificación ciertos (nombre o razón social, cédula o NIT, dirección de notificaciones y teléfono) y mantenlos al día: Vitrina los entrega a los clientes que los necesiten para reclamar y a las autoridades.</li>
    <li>Publica información cierta y suficiente: fotos, descripciones, precios finales (con impuestos), horarios y disponibilidad.</li>
    <li>Ten al día los permisos que exige tu actividad (registro mercantil, RUT, sanitarios, de manipulación de alimentos, de droguería y los demás que apliquen).</li>
    <li>Atiende los pedidos que aceptas, avisa a tiempo los faltantes y confirma solo los pagos que de verdad recibiste.</li>
    <li>Las cuentas de transferencia que publicas deben ser tuyas o de tu negocio. Devuelve el dinero en los casos que señalan las reglas de cancelaciones.</li>
    <li>Respondes por las personas de tu equipo a las que das acceso al negocio.</li>
    <li>Usa los datos de los clientes solo para atender sus pedidos y consultas: no los guardes para otros fines ni les envíes publicidad sin su autorización. Si usas Vitrina Gestión, eres el responsable de los datos que registres allí, como dicen sus <a href="{{ route('gestion') }}">condiciones</a>.</li>
    <li>Mantendrás indemne a Vitrina frente a reclamos de clientes o autoridades que nazcan de tus productos, tus precios o tu incumplimiento de la ley.</li>
</ul>

<h2 id="domiciliarios">7. Si eres domiciliario</h2>
<ul>
    <li>Antes de dejarte repartir revisamos la placa y las fotos de tu vehículo, la de tu cara y tu cédula. Deben ser tuyas y recientes: enviar datos falsos o de otra persona lleva a cerrar tu cuenta de domiciliario.</li>
    <li>Eres independiente: decides cuándo activas tu turno y qué entregas tomas. Usar Vitrina no crea una relación laboral con Vitrina ni con los negocios.</li>
    <li>Cumple las normas de tránsito y ten al día tu licencia, el SOAT y la revisión de tu vehículo si los necesitas. Responde por tu seguridad social como independiente.</li>
    <li>Cuida los pedidos y entrégalos completos, cerrados y en buen estado en la dirección indicada.</li>
    <li>No entregues bebidas alcohólicas ni tabaco a menores de edad: pide la cédula si tienes dudas.</li>
    <li>El dinero en efectivo que cobras es del negocio: entrégaselo según lo que muestra la app.</li>
    <li>Mientras estás en turno, llevas una entrega o le debes dinero a un negocio, la app comparte tu ubicación, como explica la <a href="{{ route('privacidad') }}">política de privacidad</a>.</li>
    <li>Tu nivel de confiabilidad sube o baja según lo que pasa en tus entregas; si baja mucho, tu cuenta se pausa. Puedes pedir que una persona revise tu caso.</li>
    <li>Usa los datos del cliente solo para esa entrega.</li>
</ul>

<h2 id="transporte">8. Transporte: viajes entre pasajeros y conductores</h2>
<p>
    En Transporte, el pasajero dice a dónde va y cuánto ofrece; los conductores cercanos aceptan ese precio o
    proponen otro, y el pasajero elige. Vitrina solo muestra las ofertas y conecta a las dos personas: el viaje es un
    acuerdo directo entre el pasajero y el conductor que él eligió.
</p>
<h3>Para todos</h3>
<ul>
    <li><strong>Precio y pago:</strong> la app sugiere un precio según la distancia y la hora, pero el precio lo acuerdan el pasajero y el conductor. Se paga directo al conductor, en efectivo o por transferencia. Vitrina no cobra comisión, no recibe ese dinero y no expide factura por el viaje.</li>
    <li><strong>Calificaciones:</strong> al terminar, cada uno califica al otro de 1 a 5 estrellas. Las calificaciones se muestran en los próximos viajes.</li>
    <li><strong>Ubicación:</strong> mientras dura el viaje, la app comparte la ubicación del conductor con el pasajero, como explica la <a href="{{ route('privacidad') }}">política de privacidad</a>.</li>
    <li><strong>Cancelar:</strong> el pasajero puede cancelar hasta que se sube. Si cancela el conductor, el viaje vuelve a buscar otro. Si cancelas seguido o no llegas, podemos suspender tu cuenta.</li>
</ul>
<h3>Si eres pasajero</h3>
<ul>
    <li>Antes de subir, revisa que la cara del conductor, el vehículo y la placa sean los que muestra la app. Si no coinciden, no te subas y avísanos.</li>
    <li>Usa el cinturón; en moto, el casco. Respeta el vehículo y al conductor.</li>
    <li>Si pides un viaje <strong>para otra persona</strong>, pídele permiso antes de darnos su nombre y su celular. Respondes por ese viaje: si ella no le paga al conductor, le pagas tú.</li>
    <li>Los menores de edad no deben viajar solos en un viaje pedido por la app.</li>
</ul>
<h3>Si eres conductor</h3>
<ul>
    <li>Eres independiente: decides cuándo te pones en línea, qué viajes aceptas y a qué precio. Usar Vitrina no crea una relación laboral ni de vinculación con Vitrina.</li>
    <li>Antes de llevar pasajeros revisamos tu foto, la de tu vehículo, la placa y las fotos de tu licencia, el SOAT y la revisión técnico-mecánica. Esa revisión no es una habilitación ni un permiso de transporte, y no confirma que los documentos sean auténticos.</li>
    <li>Cuando un documento se vence no puedes ponerte en línea hasta que subas el nuevo. Te avisamos antes de que venza. Subir un documento falso o con una fecha que no es la suya lleva a cerrar tu cuenta de conductor.</li>
    <li>Eres el único responsable de cumplir las normas para llevar pasajeros en tu vehículo: tener al día tu licencia de conducción, el SOAT, la revisión técnico-mecánica y los seguros, y contar con las habilitaciones y permisos que exija la autoridad de tránsito y transporte, incluidos los de salir del municipio. Si tu vehículo no los tiene, no aceptes viajes.</li>
    <li>Respondes por las multas, inmovilizaciones y sanciones que te impongan, y por tu seguridad social como independiente.</li>
    <li>Respeta las normas de tránsito, el precio acordado y la ruta, y usa los datos del pasajero solo para ese viaje.</li>
</ul>
<h3>Emergencias</h3>
<ul>
    <li>Vitrina <strong>no atiende emergencias</strong>. Si estás en peligro, llama al <strong>123</strong>. El botón «Emergencia» de la app abre la llamada al 123 y deja un aviso al equipo de Vitrina, que no está disponible a toda hora y no puede enviar ayuda.</li>
    <li>Con ese aviso, Vitrina puede llamarte para saber qué pasó y entregar los datos del viaje a las autoridades que los pidan.</li>
</ul>
<h3>Lo que Vitrina no garantiza</h3>
<ul>
    <li>Que haya un conductor disponible, que llegue en el tiempo que dijo o que el viaje se haga.</li>
    <li>Vitrina no tiene un seguro para los viajes. Los accidentes los cubren el SOAT y los seguros del vehículo, según la ley.</li>
    <li>Vitrina no responde por la forma de conducir, los daños, los accidentes, los objetos olvidados ni los desacuerdos entre pasajero y conductor. Si algo pasa, avísanos: podemos ayudar a contactar a la otra persona, entregar la información del viaje a las autoridades y suspender a quien incumpla.</li>
</ul>

<h2 id="anuncios">9. Empleos, propiedades y actividades</h2>
<p>
    En estas secciones cada persona publica sus propios anuncios, como en un tablero. Vitrina solo los muestra y pone
    en contacto a quien publica con quien está interesado.
</p>
<h3>Para todos</h3>
<ul>
    <li>Quien publica responde por que el anuncio sea cierto, legal y suyo (o que tiene permiso para publicarlo), y por el celular de contacto que pone, que verán todos los usuarios.</li>
    <li>Vitrina no verifica a quienes publican ni lo que ofrecen, no es parte de lo que acuerden y no responde por lo que pase entre ellos. Antes de entregar dinero o documentos, verifica a la otra persona.</li>
    <li>Nunca pagues por adelantado para postularte a un empleo, separar una propiedad que no has visto o unirte a una actividad que no conoces. Si alguien te lo pide, escríbenos.</li>
</ul>
<h3>Empleos</h3>
<ul>
    <li>Vitrina no es una agencia de empleo ni de colocación: no selecciona candidatos, no recomienda a nadie, no cobra a quien busca trabajo ni a quien publica, y no es parte del contrato de trabajo.</li>
    <li>Quien publica una vacante debe ofrecer un trabajo real y legal, con condiciones que cumplan la ley laboral, sin pedir dinero a los candidatos y sin discriminar por sexo, edad, raza, religión, discapacidad, orientación sexual u opinión política.</li>
    <li>Quien recibe una postulación es responsable de usar el celular y la hoja de vida del candidato solo para ese proceso de selección, guardarlos con seguridad y borrarlos cuando ya no los necesite, como manda la Ley 1581 de 2012.</li>
</ul>
<h3>Propiedades</h3>
<ul>
    <li>Vitrina no es una inmobiliaria ni un corredor: no visita, no avalúa, no administra ni garantiza las propiedades, y no interviene en contratos de compraventa o arrendamiento.</li>
    <li>Quien publica declara que es el dueño o que tiene autorización para ofrecerla, y que el precio y las condiciones son reales.</li>
</ul>
<h3>Actividades</h3>
<ul>
    <li>Quien organiza una actividad responde por ella: el lugar, los permisos, la seguridad y lo que cobre. Vitrina no la organiza ni la supervisa.</li>
    <li>Quien se une participa por su cuenta y bajo su responsabilidad: revisa que la actividad sea apropiada para tu salud y tu condición física.</li>
</ul>

<h2 id="prohibido">10. Lo que no está permitido</h2>
<ul>
    <li>Vender productos ilegales, de contrabando, falsificados, robados o sin los registros que exige la ley; armas, municiones, explosivos o sustancias prohibidas; medicamentos de control especial, o medicamentos de venta con fórmula médica sin validar la fórmula; animales silvestres.</li>
    <li>Vender bebidas alcohólicas, cigarrillos o productos de tabaco y vapeo a menores de 18 años (Ley 124 de 1994 y Ley 1335 de 2009). El domiciliario puede pedir la cédula y no entregar si la persona es menor.</li>
    <li>Suplantar a otra persona o negocio, crear cuentas falsas o usar datos de terceros sin permiso.</li>
    <li>Hacer pedidos, consultas, viajes o anuncios falsos, marcar pagos que no hiciste o confirmar pagos que no recibiste.</li>
    <li>Publicar empleos falsos, cobrar por postularse o usar las postulaciones para otra cosa.</li>
    <li>Llevar en un viaje armas, sustancias prohibidas o mercancía de contrabando, o pedirle al conductor que viole las normas de tránsito.</li>
    <li>Usar el botón «Emergencia» como broma o para molestar.</li>
    <li>Acosar, amenazar, discriminar o enviar contenido sexual a otras personas.</li>
    <li>Usar los datos de otros usuarios para algo distinto del pedido, la consulta, el viaje o el anuncio que los originó.</li>
    <li>Intentar entrar a cuentas ajenas, a los sistemas de Vitrina o a datos que no te corresponden; copiar el catálogo o los datos de la app de forma automatizada; o alterar, descompilar o sobrecargar la app.</li>
    <li>Usar Vitrina para cualquier actividad contraria a la ley.</li>
</ul>

<h2 id="resenas">11. Reseñas y contenido</h2>
<ul>
    <li>Las reseñas deben contar tu experiencia real con un pedido. No publiques insultos, amenazas, datos personales de otros, publicidad ni contenido sexual o violento.</li>
    <li>Puedes reportar una reseña desde la app, y un anuncio escribiéndonos. El equipo de Vitrina revisa los reportes y puede ocultar lo que incumpla estas reglas.</li>
    <li>Quien sube fotos, logos o textos (negocios y anunciantes) conserva sus derechos y autoriza a Vitrina a mostrarlos gratis en la app y en el sitio mientras estén publicados. Declara que tiene permiso para usar lo que sube y responde si no es así.</li>
    <li>Las opiniones de los usuarios son suyas, no de Vitrina.</li>
</ul>

<h2 id="suspension">12. Suspensión de cuentas</h2>
<p>
    Si incumples estos términos, Vitrina puede advertirte, ocultar tu contenido, pausar tu negocio o suspender tu
    cuenta, según la gravedad. Te diremos el motivo y podrás explicarnos tu caso escribiendo a
    <a href="mailto:{{ $correo }}">{{ $correo }}</a>. Cuando haya riesgo para otras personas (por ejemplo, un
    conductor con documentos vencidos o un posible fraude), podemos suspender primero y escucharte después. Si hay
    indicios de un delito, podemos informarlo a las autoridades.
</p>

<h2 id="responsabilidad">13. Responsabilidad</h2>
<ul>
    <li><strong>Lo que responde Vitrina:</strong> por el funcionamiento de la plataforma, por dar información cierta sobre cómo funciona, por el registro de identificación de los negocios y por el tratamiento de tus datos personales.</li>
    <li><strong>Lo que responde cada usuario:</strong> como Vitrina no es parte de la compraventa, del transporte ni de lo que se acuerde por un anuncio, el negocio responde por los productos, el domiciliario por la entrega, el conductor por el viaje y quien publica por su anuncio, cada uno en lo suyo y según la ley.</li>
    <li><strong>Disponibilidad:</strong> trabajamos para que Vitrina funcione siempre, pero puede haber interrupciones por mantenimiento, fallas de internet, del teléfono, de proveedores o por fuerza mayor. Cuando podamos, avisaremos de los mantenimientos. Vitrina no responde por daños causados por esas interrupciones cuando no se deban a su culpa.</li>
    <li><strong>Contenido de otros:</strong> los precios, fotos, descripciones, ofertas y anuncios los ponen los negocios y los usuarios. Vitrina no los revisa antes de publicarlos, pero los retira cuando sabe que incumplen la ley o estos términos.</li>
    <li><strong>Tu cuenta:</strong> Vitrina no responde por lo que haga otra persona con tu cuenta si tú le diste tu clave o tu teléfono, o no nos avisaste a tiempo que alguien entró.</li>
    <li><strong>Indemnidad:</strong> si incumples estos términos o la ley y eso genera un reclamo contra Vitrina, deberás responder por los daños que tu conducta le cause, incluidos los gastos razonables de defensa.</li>
    <li><strong>Tus derechos como consumidor:</strong> nada en estos términos limita los derechos que te da la ley como consumidor ni la responsabilidad que la ley no permite excluir. Si alguna parte de estos términos fuera contraria a la ley, esa parte no se aplica y el resto sigue vigente.</li>
</ul>

<h2 id="propiedad">14. Propiedad intelectual</h2>
<p>
    El nombre y el logo de Vitrina, el diseño de la app y del sitio, sus textos, ilustraciones y código son de
    {{ $responsable }} y están protegidos por las normas de derechos de autor y de propiedad industrial. Te damos
    permiso gratuito, personal y revocable para usar la app en tu teléfono para lo que fue hecha; no la copies,
    modifiques, revendas ni distribuyas sin autorización, ni uses la marca Vitrina para otros fines.
</p>

<h2 id="comunicaciones">15. Avisos y comunicaciones</h2>
<ul>
    <li>Te avisamos por notificaciones de la app, por WhatsApp, por correo o en este sitio. Los avisos sobre tu cuenta, tus pedidos y estos términos se entienden recibidos cuando llegan a la app o al medio de contacto que registraste.</li>
    <li>No te enviamos publicidad. Si algún día lo hacemos, será solo con tu autorización, en los horarios de la Ley 2300 de 2023, y podrás dejar de recibirla.</li>
    <li>Para escribirnos usa <a href="mailto:{{ $correo }}">{{ $correo }}</a> o la página de <a href="{{ route('sitio.contacto') }}">contacto y PQR</a>; te respondemos por el mismo medio.</li>
</ul>

<h2 id="cambios">16. Cambios, ley aplicable y reclamos</h2>
<p>
    Si cambiamos estos términos te avisaremos en la app y en este sitio antes de que empiecen a regir, y te pediremos
    que los aceptes de nuevo si el cambio es importante. Los pedidos y viajes ya hechos siguen con los términos de
    cuando se hicieron. Si no estás de acuerdo, puedes dejar de usar Vitrina y eliminar tu cuenta.
</p>
<p>
    Estos términos se rigen por las leyes de Colombia. Si tienes una diferencia con nosotros, escríbenos primero a
    <a href="mailto:{{ $correo }}">{{ $correo }}</a> para buscar un arreglo directo; si no lo logramos, puedes acudir
    a la <a href="https://www.sic.gov.co" target="_blank" rel="noopener">Superintendencia de Industria y Comercio</a>
    o a los jueces competentes.
</p>

<h2 id="generales">17. Disposiciones generales</h2>
<ul>
    <li>Estos términos, junto con los documentos que nombran, son el acuerdo completo entre tú y Vitrina sobre el uso de la plataforma.</li>
    <li>Si no exigimos alguna regla en un momento, no renunciamos a exigirla después.</li>
    <li>Vitrina puede ceder estos términos a otra persona o empresa que continúe el servicio, por ejemplo si se constituye una sociedad para operarlo; te avisaremos y conservarás tus derechos.</li>
    <li>Guardamos constancia electrónica de la fecha en que aceptaste estos términos, y con ella de la versión que estaba vigente. Puedes pedirnos una copia.</li>
</ul>
@endsection
