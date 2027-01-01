# Pendientes antes de publicar en Play Store y App Store

Revisión del 13 de noviembre de 2026. Se deja para después: por ahora se sigue
con funcionalidades de la app. Complementa a [DESPLIEGUE.md](DESPLIEGUE.md) y a
[REVISION-PRODUCTO.md](REVISION-PRODUCTO.md).

Ya resuelto desde la revisión del 6 de noviembre (no volver a hacerlo): total
reconfirmado si cambia (`total_cambio`), checkout bloqueado sin tarifa, pedidos
sin duplicar (`clave_intento`), faltantes y devoluciones, pedidos en curso del
admin, límites de peticiones, eliminar cuenta desde la app y `codigo_prueba`
solo en local.

## 1. Bloquean la publicación

### Ambas tiendas
- [ ] **Cuenta para los revisores**: Google y Apple no pueden recibir el código
      de WhatsApp. Crear en producción una cuenta con el celular ya verificado
      que entre con contraseña, y darla en "Acceso a la app" (Play) y en las
      notas de revisión (Apple).
- [ ] **Contenido real en producción**: negocios reales con productos (no los
      demo). Una app vacía la rechaza Apple (guía 2.1).
- [ ] **Valores de desarrollo** en `frontend/src/config.ts`:
      `API_URL_PRODUCCION` (hoy `api.vitrina.example`), `EN_VIVO_KEY` (hoy
      `vitrina-local`, debe ser igual a `REVERB_APP_KEY` de producción) y
      `SENTRY_DSN` (vacío).
- [ ] **Servidor de producción** con dominio, HTTPS, cola, cron y Reverb
      (DESPLIEGUE.md §2–3).
- [x] **Aceptar los términos en el registro** (resuelto el 23 de noviembre de
      2026): la casilla del registro (celular y Google) enlaza `/terminos` y
      `/privacidad`; `terminos_aceptados_at` guarda cuándo se aceptó.

### Google Play
- [ ] **Prueba cerrada obligatoria**: las cuentas personales nuevas necesitan
      12 personas probando 14 días seguidos antes de producción. Es lo más lento:
      empezarla apenas se cree la cuenta.
- [x] **`applicationId` definitivo**: `com.vitrinaapp` desde el 22 de diciembre de 2026 (en
      `frontend/android/app/build.gradle`). No se cambia tras publicar; si cambia,
      registrar de nuevo la app en Firebase y reemplazar `google-services.json`.
- [x] **Llave de subida** creada el 22 de diciembre de 2026 (fuera de git). Falta guardarla
      en otro lugar: `vitrina-upload.keystore` y `keystore.properties`.
- [ ] **SHA-1 de Play** en Google Cloud (paquete `com.vitrinaapp`) tras la primera subida: sin él
      falla «Continuar con Google» en la app de Play.
- [ ] Ficha: capturas, gráfico destacado,
      clasificación de contenido, seguridad de los datos (texto en §4.4).

### App Store (lo que más falta)
- [ ] **iOS ya compila y abre en el simulador** (11 de diciembre de 2026, Xcode
      27.2, iOS 27.2). Falta la cuenta Apple Developer (USD 99/año) y probar en
      un iPhone de verdad.
- [x] **Identificador y nombre**: `com.comercioapp` y nombre visible Vitrina.
- [ ] **Push en iOS a medias**: ya están `GoogleService-Info.plist`,
      `FirebaseApp.configure()` en `AppDelegate.swift` y `UIBackgroundModes` →
      `remote-notification` (si faltara el archivo, la app abre sin push).
      Faltan la capacidad Push Notifications (entitlements) y la llave APNs en
      Firebase, y probarlo en un iPhone.
- [ ] **Alarma de pedidos en iPhone**: iOS no repite sonidos de notificación ni
      admite más de 30 s; hay que definir cómo avisa al negocio allá.
- [ ] **`PrivacyInfo.xcprivacy`** no declara datos recogidos (nombre, teléfono,
      ubicación, dirección, identificadores de push, diagnósticos).
- [x] **Explorar sin cuenta** (resuelto el 4 de diciembre de 2026): sin
      sesión se ven negocios, productos, reseñas, propiedades y la tarifa; la
      cuenta se pide al agregar al carrito, agendar, reportar o publicar
      (`useExigirCuenta`) y al entrar se vuelve a lo que se estaba viendo.
- [x] **Bloquear usuarios** (resuelto el 5 de diciembre de 2026): los usuarios
      no se ven entre sí; el cliente bloquea al domiciliario desde un pedido
      (lista en Mi información). El bloqueado deja de recibir las ofertas de ese
      cliente, no puede tomar sus pedidos y deja de ver los que le llevó.
      Decisión: un negocio no bloquea clientes. Si Apple insiste por las
      reseñas, ocultar las reseñas de un autor bloqueado.
- [x] **Aprobación de negocios** (resuelto el 5 de diciembre de 2026): el
      negocio nuevo y sus productos quedan en revisión, invisibles al público,
      hasta que el administrador lo aprueba (app y panel web); si pide
      corrección, el dueño ve el motivo y pide otra revisión.

## 2. No bloquean la tienda, pero van antes de operar con gente real
- [x] **Transferencia sin verificar** (resuelto el 20 de noviembre de 2026): el
      cliente ve las cuentas del negocio al ser aceptado, avisa «Ya pagué» y el
      negocio confirma que le llegó; sin eso no se marca listo y el domiciliario
      solo ve «No cobrar» con el pago confirmado. La devolución de un pedido
      cancelado ya tiene estados (solicitada → devuelta → recibida, no
      recibida o rechazada), desde el 21 de noviembre.
- [ ] **Botón de ayuda**: hecho el 5 de diciembre de 2026 (en el pedido y en
      el menú del perfil, horario L–V 8 a. m.–6 p. m.), pero sigue oculto hasta
      poner el número en `VITRINA_SOPORTE_WHATSAPP` del `.env` de producción.
- [ ] **Aprobación de domiciliarios**: hoy cualquier cliente se activa solo
      (`AuthController::hacerseDomiciliario`). Pospuesto: luego habrá un
      administrador que maneje los domiciliarios.
- [ ] **Copias de seguridad automáticas** de la base y de las fotos, con una
      restauración probada.
- [ ] **Dependencias**: probar el APK release tras la subida del CLI/Metro y
      volver a correr `composer audit` y `npm audit`.
- [ ] **DESPLIEGUE.md desactualizado**: aún describe recuperar la contraseña por
      correo SMTP; ahora es por WhatsApp y el correo es opcional.
- [ ] **Token en AsyncStorage**: pasarlo al almacenamiento protegido del sistema
      (preventivo).

## 3. WhatsApp
- [x] Negocio verificado en Meta y número propio registrado (2026-12-31).
- [x] Plantillas aprobadas, app de Meta publicada y código de acceso recibido en un celular (2027-01-01).
- [x] Encendido en el VPS de pruebas (2027-01-01); repetirlo en el servidor de producción.
- [ ] En producción, `WHATSAPP_CELULARES_PRUEBA` vacío.
- [ ] Códigos de recogida y entrega de pedidos por WhatsApp: programados y apagados; Meta exige 6 números
      y los de los pedidos son de 4.

## Orden sugerido
1. Crear la cuenta de Play y arrancar la prueba cerrada de 14 días.
2. En paralelo, los cambios de código: términos, explorar sin cuenta, bloquear
   usuarios, transferencia (o solo efectivo), botón de ayuda, `applicationId` y
   nombre/identificador de iOS.
3. iOS completo cuando haya acceso a una Mac.
