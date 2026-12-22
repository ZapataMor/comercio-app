/**
 * El seguimiento del pedido: la línea de tiempo avanza y, si el cliente ve
 * llegar la entrega, el muñequito celebra.
 * @format
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { getPedido } from '../src/api';
import MascotaFeliz from '../src/components/mascota/MascotaFeliz';
import PasosPedido from '../src/components/PasosPedido';
import PedidoDetalleScreen from '../src/screens/PedidoDetalleScreen';
import { usePolling } from '../src/usePolling';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
const mockAuth = { token: 'token', user: { id: 7 } };
jest.mock('../src/AuthContext', () => ({ useAuth: () => ({ auth: mockAuth }) }));
jest.mock('../src/Toast', () => ({ useToast: () => ({ exito: jest.fn(), error: jest.fn(), info: jest.fn() }) }));
jest.mock('@react-navigation/native', () => ({ ...jest.requireActual('@react-navigation/native'), useFocusEffect: (e: () => void) => require('react').useEffect(e, [e]) }));
jest.mock('../src/usePolling', () => ({ ...jest.requireActual('../src/usePolling'), usePolling: jest.fn() }));
jest.mock('../src/api', () => ({ ...jest.requireActual('../src/api'), getPedido: jest.fn() }));

const estados = ['pendiente', 'aceptado', 'listo', 'tomado', 'recogido', 'en_camino', 'entregado'];
const pedido = (estado: string) => ({
  id: 5, codigo: 'A5', estado, estado_label: estado, estados, estado_index: estados.indexOf(estado), tipo_entrega: 'domicilio',
  metodo_pago: 'efectivo', total: 20000, subtotal: 16000, costo_domicilio: 4000, negocio: 'El Rincón', items: [],
});

let raiz: ReactTestRenderer.ReactTestRenderer;
async function abrir(estado: string) {
  (getPedido as jest.Mock).mockResolvedValue(pedido(estado));
  await act(async () => { raiz = ReactTestRenderer.create(<PedidoDetalleScreen {...({ route: { params: { id: 5 } } } as any)} />); });
}
/** Llega un aviso con el estado nuevo. */
async function pasarA(estado: string) {
  (getPedido as jest.Mock).mockResolvedValue(pedido(estado));
  await act(async () => { (usePolling as jest.Mock).mock.lastCall![0](); });
}
const textos = () => raiz.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  act(() => raiz.unmount());
  jest.useRealTimers();
});

test('la línea avanza y, al llegar la entrega, el muñequito celebra', async () => {
  await abrir('aceptado');
  expect(textos()).toContain('La tienda prepara tu pedido  · ahora');
  expect(raiz.root.findAllByType(MascotaFeliz)).toHaveLength(0);

  await pasarA('en_camino');
  expect(raiz.root.findByType(PasosPedido).props).toEqual(expect.objectContaining({ indice: 5, terminado: false }));
  expect(textos()).toEqual(expect.arrayContaining(['Tu pedido va en camino', 'Va en camino a tu casa  · ahora']));

  await pasarA('entregado');
  // Terminado: el último paso también queda hecho, ya no es «ahora».
  expect(textos()).toContain('Entregado');
  expect(raiz.root.findByType(MascotaFeliz).props.celebrar).toBe(true);
});

test('un pedido que ya estaba entregado no vuelve a celebrar', async () => {
  await abrir('entregado');
  expect(raiz.root.findByType(MascotaFeliz).props.celebrar).toBe(false);
});
