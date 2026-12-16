import notifee, { AndroidImportance, Event, EventType } from '@notifee/react-native';
import { getApps } from '@react-native-firebase/app';
import {
  FirebaseMessagingTypes,
  getInitialNotification,
  getMessaging,
  getToken,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  requestPermission,
  setBackgroundMessageHandler,
} from '@react-native-firebase/messaging';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import { detenerAlarma, sonarAlarma } from './alarmaPedidos';
import { eliminarDeviceToken, registrarDeviceToken, Usuario } from './api';
import {
  ACCION_ACEPTAR,
  ACCION_RECHAZAR,
  aceptarOferta,
  mostrarOferta,
  quitarOferta,
  rechazarOferta,
} from './ofertasPedidos';
import { abrirNotificacion } from './RootNavigation';

/**
 * Sin GoogleService-Info.plist (iOS) o google-services.json (Android) no hay app
 * de Firebase y getMessaging() revienta al cargar el módulo. Así la app abre
 * igual, solo que sin notificaciones push.
 */
const fcm = getApps().length > 0 ? getMessaging() : null;
if (!fcm) {
  console.warn('Firebase no está configurado en esta plataforma: la app funciona sin notificaciones push.');
}
const CANAL_PEDIDOS = 'pedidos';

function dataPlano(data?: Record<string, unknown>): Record<string, string> {
  const plano: Record<string, string> = {};
  for (const [key, value] of Object.entries(data ?? {})) {
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      plano[key] = String(value);
    }
  }
  return plano;
}

async function pedirPermisoAndroid() {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) {
    return true;
  }

  const result = await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS');
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

let permisosPedidos = false;

/**
 * Una sola vez por arranque. registrarPush corre cada vez que la app vuelve al
 * frente, y pedir el permiso abre una ventana del sistema que la manda al fondo.
 * Si la persona ya lo negó, Android cierra esa ventana al instante: la app
 * volvía al frente, lo pedía otra vez y quedaba en un bucle que tapaba los
 * toques y llenaba la API de registros del token.
 */
async function prepararPermisos() {
  if (permisosPedidos) {
    return;
  }
  permisosPedidos = true;
  await pedirPermisoAndroid();
  if (fcm) {
    await requestPermission(fcm);
  }
}

async function canalPedidos() {
  return notifee.createChannel({
    id: CANAL_PEDIDOS,
    name: 'Pedidos',
    importance: AndroidImportance.HIGH,
    sound: 'default',
    vibration: true,
  });
}

/**
 * Los avisos de la alarma de pedidos: cuando llega uno nuevo suena, y cuando
 * alguien del equipo lo atiende (o lo cancelan, o vence) se calla.
 */
async function atenderAlarma(data: Record<string, string>) {
  const pedidoId = Number(data.pedido_id);
  if (!Number.isFinite(pedidoId)) {
    return;
  }

  try {
    if (data.tipo === 'nuevo_pedido') {
      await sonarAlarma({
        pedidoId,
        negocioId: Number(data.negocio_id),
        titulo: data.titulo ?? '¡Nuevo pedido! 🛒',
        cuerpo: data.cuerpo ?? 'Acéptalo antes de que venza.',
        segundos: Number(data.segundos),
      });
    } else if (data.tipo === 'pedido_atendido' || data.tipo === 'pedido_cancelado') {
      await detenerAlarma(pedidoId);
    }
  } catch (error) {
    console.warn('No se pudo actualizar la alarma de pedidos.', error);
  }
}

/** Otro tomó el pedido o se canceló: su notificación ya no sirve para nada. */
async function retirarOferta(data: Record<string, string>) {
  const pedidoId = Number(data.pedido_id);
  if (data.tipo !== 'pedido_no_disponible' || !Number.isFinite(pedidoId)) {
    return;
  }

  try {
    await quitarOferta(pedidoId);
  } catch (error) {
    console.warn('No se pudo retirar el pedido disponible.', error);
  }
}

/**
 * Con la app abierta el pedido disponible se ve en el modal OfertaPedido; aquí
 * solo se publica la notificación, y solo la llama el código de segundo plano.
 */
async function ofrecerPedido(data: Record<string, string>) {
  const pedidoId = Number(data.pedido_id);
  if (data.tipo !== 'pedido_disponible' || !Number.isFinite(pedidoId)) {
    return;
  }

  try {
    const segundos = data.segundos ? Number(data.segundos) : undefined;
    await mostrarOferta(
      pedidoId,
      data.titulo ?? 'Pedido listo para recoger 🛵',
      data.cuerpo ?? '',
      false,
      Number.isFinite(segundos) ? segundos : undefined,
    );
  } catch (error) {
    console.warn('No se pudo mostrar el pedido disponible.', error);
  }
}

/** Aceptar: pasa a Mis entregas y el modal pregunta en cuánto lo recoge. */
function aceptarDesdeNotificacion(data: Record<string, string>, user?: Usuario) {
  const pedidoId = Number(data.pedido_id);
  quitarOferta(pedidoId).catch(() => {});
  aceptarOferta(pedidoId);
  abrirNotificacion(data, user);
}

/** Toques en una notificación de Notifee, con la app abierta o en segundo plano. */
async function atenderToque({ type, detail }: Event, user?: Usuario) {
  const data = dataPlano(detail.notification?.data);
  if (type === EventType.PRESS && detail.notification?.data) {
    // En segundo plano Android abre la app y queda pendiente hasta que la
    // navegación esté lista.
    abrirNotificacion(data, user);
  } else if (type === EventType.ACTION_PRESS && detail.pressAction?.id === ACCION_ACEPTAR) {
    aceptarDesdeNotificacion(data, user);
  } else if (type === EventType.ACTION_PRESS && detail.pressAction?.id === ACCION_RECHAZAR) {
    await rechazarOferta(Number(data.pedido_id));
  }
}

/**
 * La notificación del sistema, con sonido, para cuando la app sigue abierta
 * pero la persona no la está mirando (FCM no la muestra sola en ese caso).
 */
async function mostrarNotificacionForeground(message: FirebaseMessagingTypes.RemoteMessage) {
  const title = message.notification?.title ?? 'Nueva notificación';
  const body = message.notification?.body ?? 'Toca para ver el detalle.';
  const data = dataPlano(message.data);

  try {
    const channelId = await canalPedidos();
    await notifee.displayNotification({
      title,
      body,
      data,
      android: {
        channelId,
        color: '#E8A019', // dorado Vitrina: tiñe el acento de la notificación
        pressAction: { id: 'default' },
      },
    });
  } catch (error) {
    console.warn('No se pudo mostrar la notificacion local.', error);
  }
}

export async function registrarPush(tokenAuth: string): Promise<string | null> {
  if (!fcm) {
    return null;
  }
  try {
    await prepararPermisos();
    await canalPedidos();

    const token = await getToken(fcm);
    if (!token) {
      return null;
    }

    await registrarDeviceToken(tokenAuth, token);
    console.log('Token FCM registrado en el backend.');
    return token;
  } catch (error) {
    console.warn('No se pudo registrar el token FCM.', error);
    return null;
  }
}

export async function eliminarPush(tokenAuth: string): Promise<void> {
  if (!fcm) {
    return;
  }
  try {
    const token = await getToken(fcm);
    if (token) {
      await eliminarDeviceToken(tokenAuth, token);
    }
  } catch (error) {
    console.warn('No se pudo eliminar el token FCM.', error);
  }
}

export function escucharRotacionToken(tokenAuth: string) {
  if (!fcm) {
    return () => {};
  }
  return onTokenRefresh(fcm, async token => {
    try {
      await registrarDeviceToken(tokenAuth, token);
    } catch (error) {
      console.warn('No se pudo actualizar el token FCM.', error);
    }
  });
}

/**
 * ¿La persona está mirando la app en este momento? Solo con la app al frente
 * ('active'). Con el proceso vivo pero en segundo plano, con la pantalla
 * apagada o bloqueada, AppState ya no está en 'active' (y con la pantalla
 * bloqueada FCM ni siquiera llama a onMessage: muestra él la notificación).
 */
export function viendoLaApp() {
  return AppState.currentState === 'active';
}

/**
 * `onMensaje` recibe `viendo`: si la persona mira la app, el aviso se muestra
 * solo como mensaje emergente, sin sonido; si no, sale la notificación del
 * sistema con sonido (canal «pedidos») y no hace falta el mensaje emergente.
 */
export function configurarMensajesForeground(
  user: Usuario | undefined,
  onMensaje: (message: FirebaseMessagingTypes.RemoteMessage, viendo: boolean) => void,
) {
  const unsubscribeMessage = !fcm ? () => {} : onMessage(fcm, message => {
    atenderAlarma(dataPlano(message.data));
    retirarOferta(dataPlano(message.data));
    const viendo = viendoLaApp();
    // Los de datos (la alarma) no traen notificación que mostrar, y la pregunta
    // del cierre ya se ve en su modal.
    if (!viendo && message.notification && message.data?.tipo !== 'confirmar_cierre') {
      mostrarNotificacionForeground(message);
    }
    onMensaje(message, viendo);
  });

  const unsubscribeOpened = !fcm ? () => {} : onNotificationOpenedApp(fcm, message => {
    abrirNotificacion(dataPlano(message.data), user);
  });

  if (fcm) {
    getInitialNotification(fcm).then(message => {
      if (message?.data) {
        abrirNotificacion(dataPlano(message.data), user);
      }
    });
  }

  // La alarma la muestra Notifee: si se tocó con la app cerrada, se sabe aquí.
  notifee.getInitialNotification().then(inicial => {
    if (!inicial?.notification.data) {
      return;
    }
    const data = dataPlano(inicial.notification.data);
    if (inicial.pressAction?.id === ACCION_ACEPTAR) {
      aceptarDesdeNotificacion(data, user);
    } else {
      abrirNotificacion(data, user);
    }
  });

  const unsubscribeNotifee = notifee.onForegroundEvent(evento => {
    atenderToque(evento, user);
  });

  return () => {
    unsubscribeMessage();
    unsubscribeOpened();
    unsubscribeNotifee();
  };
}

export function configurarMensajesBackground() {
  // Con la app cerrada o en segundo plano, solo este código puede arrancar o
  // callar la alarma de pedidos y ofrecerle pedidos al domiciliario.
  if (fcm) {
    setBackgroundMessageHandler(fcm, async message => {
      const data = dataPlano(message.data);
      await atenderAlarma(data);
      await ofrecerPedido(data);
      await retirarOferta(data);
    });
  }
  notifee.onBackgroundEvent(evento => atenderToque(evento));
}
