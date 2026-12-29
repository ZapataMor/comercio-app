/**
 * Al pagar se elige «A domicilio» o «Recoger en la tienda». Si la tienda no
 * hace domicilios o algún producto no se lleva, solo queda recoger.
 * @format
 */

import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { crearPedido, getCatalogo } from '../src/api';
import { ConfirmacionProvider } from '../src/components/Confirmacion';
import CheckoutScreen from '../src/screens/CheckoutScreen';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PedidoPendienteProvider } from '../src/PedidoPendienteContext';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));

jest.mock('../src/AuthContext', () => ({
  useAuth: () => ({ auth: { token: 't', user: { id: 7, telefono: '3001234567' } }, actualizarUsuario: jest.fn() }),
}));

let mockItems: any[] = [];
jest.mock('../src/CartContext', () => ({
  useCart: () => ({ negocioId: 3, negocioNombre: 'Arepas Ana', total: 10000, items: mockItems, vaciar: jest.fn() }),
}));

const mockDireccion = { id: 1, direccion: 'Calle 1 #2-3', barrio: 'Centro', lat: 11.379, lng: -72.24, fotos: { frente: 'a', izquierda: 'b', derecha: 'c' }, es_principal: true };
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  crearPedido: jest.fn(),
  getCatalogo: jest.fn(),
  getEstadoNegocio: jest.fn(async () => ({ acepta_transferencia: false })),
  getClienteDirecciones: jest.fn(async () => [mockDireccion]),
  getTarifaDomicilio: jest.fn(async () => 4000),
  getPedido: jest.fn(async () => ({ estado: 'pendiente' })),
}));

const mockToast = { exito: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('../src/Toast', () => ({ useToast: () => mockToast }));

const mockCrear = crearPedido as jest.Mock;
const mockCatalogo = getCatalogo as jest.Mock;
let raiz: ReactTestRenderer.ReactTestRenderer;

async function montar(haceDomicilios = true, extra: Record<string, unknown> = {}) {
  mockCatalogo.mockResolvedValue({ negocio: { nombre: 'Arepas Ana', direccion: 'Calle 10 #5-20', hace_domicilios: haceDomicilios, ...extra }, productos: [] });
  await act(async () => {
    raiz = ReactTestRenderer.create(
      <ConfirmacionProvider>
        <PedidoPendienteProvider>
          <CheckoutScreen navigation={{ dispatch: jest.fn() } as any} route={{} as any} />
        </PedidoPendienteProvider>
      </ConfirmacionProvider>,
    );
  });
}

const textos = () => raiz.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));

async function tocar(inicio: string) {
  const nodo = raiz.root.findAll(
    n => typeof n.props.onPress === 'function'
      && n.findAll(h => h.children.some(x => typeof x === 'string' && x.startsWith(inicio))).length > 0,
  )[0];
  await act(async () => {
    await nodo.props.onPress();
  });
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockCrear.mockResolvedValue(55);
  mockItems = [{ linea: '1', producto_id: 1, nombre: 'Arepa', precio: 10000, cantidad: 1 }];
});

afterEach(() => {
  act(() => raiz.unmount());
});

test('el cliente puede elegir recoger: sin dirección ni costo de domicilio', async () => {
  await montar();
  expect(textos()).toContain('$14.000');

  await tocar('Recoger en la tienda');
  expect(textos()).toEqual(expect.arrayContaining(['Pasas por él a Calle 10 #5-20. Sin costo de domicilio.', '$10.000']));
  expect(textos()).not.toContain('¿Dónde te llevamos el pedido?');

  await tocar('Confirmar pedido');
  const cuerpo = mockCrear.mock.calls[0][1];
  expect(cuerpo).toEqual(expect.objectContaining({ tipo_entrega: 'recoger', total_esperado: 10000 }));
  expect(cuerpo).not.toHaveProperty('direccion_id');
});

test('si la tienda no hace domicilios solo se puede recoger', async () => {
  await montar(false);
  expect(textos()).toContain('Arepas Ana no hace domicilios.');
  expect(textos()).not.toContain('¿Dónde te llevamos el pedido?');

  await tocar('Confirmar pedido');
  expect(mockCrear.mock.calls[0][1]).toEqual(expect.objectContaining({ tipo_entrega: 'recoger' }));
});

test('un producto sin domicilio obliga a recoger y dice cuál es', async () => {
  mockItems = [{ ...mockItems[0], nombre: 'Torta', domicilio: false }];
  await montar();
  expect(textos()).toContain('«Torta» no se lleva a domicilio.');

  await tocar('Confirmar pedido');
  expect(mockCrear.mock.calls[0][1]).toEqual(expect.objectContaining({ tipo_entrega: 'recoger' }));
});

test('a domicilio sigue mandando la dirección', async () => {
  await montar();
  await tocar('Confirmar pedido');
  expect(mockCrear.mock.calls[0][1]).toEqual(expect.objectContaining({ tipo_entrega: 'domicilio', direccion_id: 1, total_esperado: 14000 }));
});

test('el cliente preferencial de la tienda ve su descuento y paga menos (el domicilio no se rebaja)', async () => {
  await montar(true, { mi_descuento: { nivel: '1A', porcentaje: 10, texto: 'Eres cliente 1A: 10 % menos en todo.' } });
  expect(textos()).toEqual(expect.arrayContaining(['Tu descuento: cliente 1A (10 %)', '−$1.000', '$13.000']));

  await tocar('Confirmar pedido');
  expect(mockCrear.mock.calls[0][1]).toEqual(expect.objectContaining({ total_esperado: 13000 }));
});

test('si el vendedor trabaja desde su casa, al pagar solo se ve el barrio', async () => {
  await montar(true, { direccion: null, desde_casa: true, barrio: 'Los Olivos' });
  await tocar('Recoger donde el vendedor');
  expect(textos().join('\n')).toContain('Trabaja desde su casa, en el barrio Los Olivos. Te mostramos la dirección cuando tu pedido esté listo.');
});
