---
title: Publicar en Play Store
tags: [estrategia, publicacion, play-store]
estado: pendiente
actualizado: 2026-12-06
---

# 📲 Publicar en Play Store

> Lo que **no depende de mí** para que Vitrina salga en Play Store: los pasos que revisa Google,
> cuánto tardan y dónde se pierde el tiempo. La lista técnica (código, ficha, términos) está en
> `PENDIENTES-PUBLICACION.md` del repo.

## ⏱️ ¿Cuánto tarda?
- Si todo sale bien, **unas 5 a 6 semanas** desde que creo la cuenta hasta que la app es pública.
- Lo de "un año" (lo que le pasó a un compañero) **no es lo normal**: casi siempre es un rechazo que
  obliga a repetir un paso, o una cuenta suspendida.

| Semana | Paso |
|---|---|
| 1 | Crear la cuenta, pagar y verificar identidad y dispositivo |
| 1 | Subir la prueba cerrada (revisión corta: horas a un par de días) |
| 2–3 | Prueba cerrada: 12 personas o más, 14 días seguidos |
| 4 | Solicitar el acceso a producción (Google dice que hasta 7 días) |
| 5–6 | Revisión de la app y de las declaraciones |

## 🧾 Lo que revisa Google, en orden
Mi cuenta es **personal** (persona natural con RUT), así que no necesito D-U-N-S, pero sí la
prueba cerrada.

1. **Pago de 25 USD (una sola vez).** Necesito una tarjeta que Google acepte. Meta me rechazó
   tarjetas: revisar antes que esté habilitada para compras internacionales.
2. **Verificación de identidad.** Cédula y a veces comprobante de dirección. El nombre del perfil de
   pagos tiene que ser **idéntico** al de la cédula (el rechazo más común). De 1 a 3 días, a veces
   una o dos semanas.
3. **Celular Android real.** Instalar la app *Play Console* en un teléfono físico (el emulador no
   sirve). También verifican teléfono y correo de contacto.
4. **Prueba cerrada: 12 personas durante 14 días seguidos.** Si un día bajan de 12, el conteo vuelve
   a cero. Google ve en las estadísticas si la usan de verdad. → Ver
   [[#🧪 Cómo se hace la prueba cerrada]].
5. **Solicitud de acceso a producción.** No se habilita sola al terminar los 14 días: hay un
   cuestionario (cómo fue la prueba, qué cambié, quién es el público). **Aquí es donde la gente
   pierde meses**: si la rechazan, otra vez 14 días. Responder con detalle y contar cambios
   concretos hechos por lo que dijeron los probadores.
6. **Revisión de la app y declaraciones.** Lo que más puede frenar en Vitrina:
   - **Servicio en primer plano de tipo ubicación** (GPS del domiciliario,
     `FOREGROUND_SERVICE_LOCATION`): pide declaración y **video** donde se vea la función y el aviso
     al usuario antes de pedir el permiso. La app **no** pide `ACCESS_BACKGROUND_LOCATION`, que es el
     permiso más rechazado; mantenerlo así.
   - Formularios de seguridad de datos, clasificación de contenido y público objetivo.
   - Enlaces web a la política de privacidad y a eliminar la cuenta.
   - Cuenta de acceso para los revisores (no pueden recibir el código de WhatsApp).
   - En cuentas nuevas la primera revisión puede tardar más de 7 días.
7. **Acceso con Google.** Pasar la pantalla de consentimiento de Google Cloud de «Prueba» a
   «Producción» y agregar el SHA-1 de la firma de Play → [[Configurar acceso con Google]].

## 🧪 Cómo se hace la prueba cerrada
- **No con el APK.** El APK sirve para pruebas informales, pero esos días **no cuentan**. La prueba
  se hace dentro de Play Store: la app está publicada pero solo la ven los invitados.
1. Subir un **AAB** al canal **Prueba cerrada** (la *Prueba interna* no cuenta).
2. Agregar a los probadores por **correo de Gmail**, mejor con un **Grupo de Google** (se invita al
   grupo y no hay que tocar Play Console cada vez).
3. Compartir el **enlace de inscripción**: cada uno lo abre con la cuenta invitada, toca «Ser
   probador» e instala desde Play Store. Las actualizaciones también les llegan por ahí.
4. Antes de publicar la prueba, Google exige casi toda la ficha: nombre, íconos, capturas,
   privacidad, clasificación de contenido y seguridad de datos.

> [!warning] Lo que puede dejar afuera a los probadores de Vitrina
> - **Códigos de WhatsApp**: mientras la cuenta de WhatsApp Business siga bloqueada, quien se
>   registre con su celular no recibe el código. Resolverlo o dar otra forma de entrar **antes** de
>   arrancar los 14 días.
> - **Acceso con Google**: la app de Play va firmada por Google con otra huella. Sin el **SHA-1 de
>   Play** en Google Cloud el botón falla para todos. En modo Prueba solo entran los correos
>   agregados en la pantalla de consentimiento.
> - **IP del VPS bloqueada** por un proveedor de internet colombiano: esos probadores verán «no fue
>   posible conectar». Preguntarles el operador o resolver lo de Cloudflare antes.

## 🚫 Errores que no debo cometer
- Conseguir **15 a 20 probadores**, no 12 justos, y pedirles que hagan cosas reales: pedir, aceptar
  un pedido, hacer un domicilio. Anotar lo que digan para la solicitud de producción.
- **No comprar probadores** (Fiverr y parecidos): es un riesgo para la cuenta.
- **No crear otra cuenta** si algo sale mal: Google asocia cuentas por tarjeta, equipo y datos, y
  suspende todas. Apelar desde la misma.
- Arrancar la prueba cerrada **el mismo día** que aprueben la cuenta y seguir con el código mientras
  corren los 14 días.

> [!todo] Al crear la cuenta, confirmar en Play Console que las reglas siguen iguales (12 personas,
> 14 días). Lo revisé el 2026-12-06 en la ayuda oficial de Google y no había cambios para 2026.

## Fuentes
- [Requisitos de prueba para cuentas personales nuevas](https://support.google.com/googleplay/android-developer/answer/14151465)
- [Permisos de ubicación y declaración](https://support.google.com/googleplay/android-developer/answer/9799150)
- [Política de servicios en primer plano](https://support.google.com/googleplay/android-developer/answer/11150561)

## Conecta con
- [[_MOC Estrategia]] · [[Configurar acceso con Google]] · [[Estado Actual]] · [[Plan de publicidad]]
