/**
 * Pedidos que se le ofrecen al domiciliario en turno cuando el negocio los deja
 * listos. Con la app abierta se ven en el modal OfertaPedido; con la app cerrada
 * o en segundo plano, en una notificación con Aceptar y Rechazar.
 *
 * Rechazar no toca el servidor: el pedido sigue disponible para los demás, y
 * para este domiciliario en "Mis entregas". Solo deja de ofrecérsele, por eso se
 * guarda en el teléfono; la notificación lo rechaza sin abrir la app.
 *
 * Aceptar abre la app, y el modal sigue con el proceso normal: preguntar en
 * cuánto lo recoge.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee, { AndroidCategory, AndroidImportance, AndroidVisibility } from '@notifee/react-native';

export const ACCION_ACEPTAR = 'aceptar-oferta';
export const ACCION_RECHAZAR = 'rechazar-oferta';

/**
 * Suena como la alarma de pedidos del negocio (alarmaPedidos.ts): el mismo
 * sonido de 10 s repetido con `loopSound`, hasta que acepte, rechace u otro lo
 * tome. Android no deja cambiar el sonido de un canal ya creado: por eso este
 * canal es nuevo y no el viejo «ofertas-domiciliario» (un solo timbre).
 */
const CANAL_OFERTAS = 'ofertas-domiciliario-alarma';
const PREFIJO = 'oferta-pedido-';
const CLAVE_RECHAZADOS = 'ofertas-rechazadas';
/** Los ids de pedido solo crecen: con los últimos basta. */
const MAX_RECHAZADOS = 100;
/** Vibra al ritmo del sonido: dos toques y espera hasta completar 10 segundos. */
const VIBRACION = [300, 300, 300, 9100];
/** Deja de sonar (y se retira) si nadie la atiende en este tiempo. */
export const SEGUNDOS_SONANDO = 180;
/**
 * Publicar dos veces seguidas la misma notificación la deja MUDA («recently
 * noisy»): con la app abierta el push y el modal llegan casi a la vez.
 */
const ESPERA_MISMA_OFERTA_MS = 15000;
const ultimoAviso = new Map<number, number>();

const idOferta = (pedidoId: number) => `${PREFIJO}${pedidoId}`;

/**
 * `repique`: ya existe y hay que hacerla sonar de nuevo a propósito.
 * `segundosOferta`: lo que le queda a la oferta en el servidor (10 minutos desde
 * que el negocio avisó); si el push llega tarde, la notificación no dura más.
 */
export async function mostrarOferta(
  pedidoId: number,
  titulo: string,
  cuerpo: string,
  repique = false,
  segundosOferta?: number,
): Promise<void> {
  if (segundosOferta !== undefined && segundosOferta <= 0) return;
  const ahora = Date.now();
  const anterior = ultimoAviso.get(pedidoId);
  if (!repique && anterior && ahora - anterior < ESPERA_MISMA_OFERTA_MS) return;
  ultimoAviso.set(pedidoId, ahora);

  const channelId = await notifee.createChannel({
    id: CANAL_OFERTAS,
    name: 'Pedidos para recoger',
    description: 'Suena cada 10 segundos hasta que aceptes o rechaces el pedido listo.',
    importance: AndroidImportance.HIGH,
    sound: 'alarma_pedido',
    vibration: true,
    vibrationPattern: VIBRACION,
    visibility: AndroidVisibility.PUBLIC,
  });

  await notifee.displayNotification({
    id: idOferta(pedidoId),
    title: titulo,
    body: cuerpo,
    data: { tipo: 'pedido_disponible', pedido_id: String(pedidoId) },
    android: {
      channelId,
      category: AndroidCategory.ALARM,
      color: '#E8A019', // dorado Vitrina
      loopSound: true,
      ongoing: true,
      autoCancel: false,
      timeoutAfter: Math.min(SEGUNDOS_SONANDO, segundosOferta ?? SEGUNDOS_SONANDO) * 1000,
      visibility: AndroidVisibility.PUBLIC,
      pressAction: { id: 'default' },
      actions: [
        { title: 'Aceptar', pressAction: { id: ACCION_ACEPTAR, launchActivity: 'default' } },
        { title: 'Rechazar', pressAction: { id: ACCION_RECHAZAR } },
      ],
    },
  });
}

/**
 * Hace sonar la oferta que se está viendo con la app abierta. Si el push ya la
 * dejó sonando no se vuelve a publicar (la dejaría muda).
 */
export async function sonarOferta(pedidoId: number, titulo: string, cuerpo: string): Promise<void> {
  const mostradas = await notifee.getDisplayedNotifications();
  if (mostradas.some(m => m.id === idOferta(pedidoId))) return;
  await mostrarOferta(pedidoId, titulo, cuerpo);
}

/**
 * Retira la oferta. Android hace sonar una sola notificación a la vez: si quedan
 * otras ofertas, se hace sonar la última.
 */
export async function quitarOferta(pedidoId: number): Promise<void> {
  const id = idOferta(pedidoId);
  ultimoAviso.delete(pedidoId);
  const ofertas = (await notifee.getDisplayedNotifications()).filter(m => m.id?.startsWith(PREFIJO));
  await notifee.cancelNotification(id);

  const quedan = ofertas.filter(o => o.id !== id);
  if (quedan.length < ofertas.length && quedan.length > 0) {
    const otra = quedan[quedan.length - 1];
    await mostrarOferta(Number(otra.notification.data?.pedido_id), otra.notification.title ?? '', otra.notification.body ?? '', true);
  }
}

export async function ofertasRechazadas(): Promise<number[]> {
  try {
    const raw = await AsyncStorage.getItem(CLAVE_RECHAZADOS);
    return raw ? (JSON.parse(raw) as number[]) : [];
  } catch {
    return [];
  }
}

export async function rechazarOferta(pedidoId: number): Promise<void> {
  const lista = await ofertasRechazadas();
  const nueva = [...lista.filter(id => id !== pedidoId), pedidoId].slice(-MAX_RECHAZADOS);
  await AsyncStorage.setItem(CLAVE_RECHAZADOS, JSON.stringify(nueva));
  await quitarOferta(pedidoId);
}

// La app arranca por la notificación antes de que exista el modal: el pedido
// aceptado espera aquí hasta que el modal se ponga a escuchar.
let pendiente: number | null = null;
let oyente: ((pedidoId: number) => void) | null = null;
// Android puede avisar el mismo toque por dos caminos.
const aceptadas = new Set<number>();

export function aceptarOferta(pedidoId: number) {
  if (aceptadas.has(pedidoId)) return;
  aceptadas.add(pedidoId);
  if (oyente) {
    oyente(pedidoId);
  } else {
    pendiente = pedidoId;
  }
}

/** Para el modal. Devuelve cómo dejar de escuchar. */
export function alAceptarOferta(alAceptar: (pedidoId: number) => void): () => void {
  oyente = alAceptar;
  if (pendiente != null) {
    const id = pendiente;
    pendiente = null;
    alAceptar(id);
  }
  return () => {
    oyente = null;
  };
}
