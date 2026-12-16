/**
 * Avisos del pedido con la app abierta: si la persona la está mirando, solo
 * mensaje emergente sin sonido; si sigue abierta pero no la mira, la
 * notificación del sistema con sonido.
 */
import notifee from '@notifee/react-native';
import { onMessage } from '@react-native-firebase/messaging';
import { AppState } from 'react-native';
import { configurarMensajesForeground } from '../src/pushNotifications';

const mensaje = {
  notification: { title: 'Tu pedido está listo 🎉', body: 'Pronto un domiciliario lo recogerá.' },
  data: { tipo: 'estado_pedido', pedido_id: '7', negocio_id: '3', estado: 'listo' },
};

function recibir(estadoApp: 'active' | 'background' | 'inactive') {
  Object.defineProperty(AppState, 'currentState', { value: estadoApp, configurable: true });
  const onMensaje = jest.fn();
  configurarMensajesForeground(undefined, onMensaje);
  const handler = (onMessage as jest.Mock).mock.calls.at(-1)[1];
  handler(mensaje);
  return onMensaje;
}

beforeEach(() => {
  jest.clearAllMocks();
});

test('mirando la app: mensaje emergente y ninguna notificación con sonido', async () => {
  const onMensaje = recibir('active');
  await Promise.resolve();
  expect(notifee.displayNotification).not.toHaveBeenCalled();
  expect(onMensaje).toHaveBeenCalledWith(mensaje, true);
});

test.each(['background', 'inactive'] as const)('app abierta sin mirarla (%s): notificación con sonido', async estado => {
  const onMensaje = recibir(estado);
  await new Promise<void>(resolve => setImmediate(() => resolve()));
  expect(notifee.displayNotification).toHaveBeenCalledWith(
    expect.objectContaining({ title: mensaje.notification.title, android: expect.objectContaining({ channelId: 'pedidos' }) }),
  );
  expect(onMensaje).toHaveBeenCalledWith(mensaje, false);
});
