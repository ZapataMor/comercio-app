/**
 * La tarjeta de la entrega en curso: después del encabezado van primero el
 * mapa con «¿Cómo llegar?» y el código; la ruta sale dentro de la app en moto.
 * @format
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { getDisponibles, getMisEntregas, getMiReputacion, Pedido } from '../src/api';
import { comoLlegar } from '../src/comoLlegar';
import PanelDomiciliario from '../src/components/PanelDomiciliario';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
  useIsFocused: () => true,
}));
jest.mock('../src/RootNavigation', () => ({ navigationRef: { isReady: () => false } }));

let mockMapa: any;
jest.mock('../src/components/Mapa', () => ({
  MapaSeguimiento: (props: any) => {
    mockMapa = props;
    const { Text: T } = require('react-native');
    return <T>[mapa]</T>;
  },
}));
jest.mock('../src/ubicacion', () => ({
  useMiPosicion: () => ({ lat: 11.38, lng: -72.24, at: Date.now() }),
  useEstadoUbicacion: () => null,
}));
jest.mock('../src/comoLlegar', () => ({ comoLlegar: jest.fn() }));
jest.mock('../src/components/AvisoUbicacion', () => () => null);
jest.mock('../src/components/HeaderConfiabilidad', () => ({ publicarMiReputacion: jest.fn() }));
let mockEnTurno = true;
const mockCambiarTurno = jest.fn();
jest.mock('../src/components/HeaderTurno', () => ({ publicarTurno: jest.fn(), useTurno: () => ({ enTurno: mockEnTurno, cambiando: false, cambiar: mockCambiarTurno }) }));
jest.mock('../src/AuthContext', () => ({ useAuth: () => ({ auth: { token: 't', user: { id: 6 } } }) }));
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getDisponibles: jest.fn(),
  getMisEntregas: jest.fn(),
  getMiReputacion: jest.fn(),
}));
const mockToast = { exito: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('../src/Toast', () => ({ useToast: () => mockToast }));

const entrega = (estado: string): Pedido =>
  ({
    id: 192, codigo: '37EJWMQN', estado, estado_label: estado, subtotal: 40000, costo_domicilio: 4000,
    total: 44000, cobrar: 44000, metodo_pago: 'efectivo', minutos_recogida: 10, codigo_recogida: '4821',
    direccion_entrega: 'Calle 20 Carrera 2 este #19-81', telefono_contacto: '3200000000',
    entrega_ubicacion: { lat: 11.37, lng: -72.23 },
    negocio: { nombre: 'Luna Bar', direccion: 'Calle 12', lat: 11.39, lng: -72.25 },
    cliente: { name: 'Yuleidis' }, items: [],
  }) as Pedido;

async function montar(estado: string) {
  (getDisponibles as jest.Mock).mockResolvedValue({ pedidos: [], vetado: false, en_turno: true, compartir_ubicacion: true, bloqueado_por_efectivo: false });
  (getMisEntregas as jest.Mock).mockResolvedValue([entrega(estado)]);
  (getMiReputacion as jest.Mock).mockResolvedValue({});
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(<PanelDomiciliario onTomado={() => {}} />);
  });
  await act(async () => {});
  const textos = raiz.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));
  return { raiz, textos };
}

test('antes de recoger: mapa, «¿Cómo llegar al negocio?» y el código de recogida, antes que la ruta y el pago', async () => {
  const { raiz, textos } = await montar('tomado');
  const pos = (t: string) => textos.findIndex(x => x.includes(t));

  expect(pos('[mapa]')).toBeGreaterThan(pos('#37EJWMQN'));
  expect(pos('¿Cómo llegar al negocio?')).toBeGreaterThan(pos('[mapa]'));
  expect(pos('Código de recogida')).toBeGreaterThan(pos('¿Cómo llegar al negocio?'));
  expect(pos('Recoger en')).toBeGreaterThan(pos('Código de recogida'));
  expect(pos('Cobrar al cliente')).toBeGreaterThan(pos('Código de recogida'));
  expect(mockMapa.negocio.punto).toEqual({ lat: 11.39, lng: -72.25 });
  expect(mockMapa.entrega).toEqual({ lat: 11.37, lng: -72.23 });
  expect(mockMapa.domiciliario).toEqual(expect.objectContaining({ lat: 11.38, lng: -72.24 }));

  const boton = raiz.root.findAll(n => typeof n.props.onPress === 'function' && n.findAll(h => h.children.includes('¿Cómo llegar al negocio?')).length > 0)[0];
  act(() => boton.props.onPress());
  expect(comoLlegar).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'negocio', nombre: 'Luna Bar' }), { modo: 'moto' });
  act(() => raiz.unmount());
});

test('en camino: la ruta va al cliente y el código de entrega queda arriba', async () => {
  const { raiz, textos } = await montar('en_camino');
  const pos = (t: string) => textos.findIndex(x => x.includes(t));

  expect(pos('¿Cómo llegar al cliente?')).toBeGreaterThan(pos('[mapa]'));
  expect(pos('Código de entrega')).toBeGreaterThan(pos('¿Cómo llegar al cliente?'));
  expect(pos('Código de entrega')).toBeLessThan(pos('Entregar a'));
  act(() => raiz.unmount());
});

test('ya recogido: «Salir / En camino» va justo debajo de «¿Cómo llegar al cliente?»', async () => {
  const { raiz, textos } = await montar('recogido');
  const pos = (t: string) => textos.findIndex(x => x.includes(t));

  expect(pos('Salir / En camino')).toBe(pos('¿Cómo llegar al cliente?') + 1);
  expect(pos('Salir / En camino')).toBeLessThan(pos('Entregar a'));
  act(() => raiz.unmount());
});

test('fuera de turno hay un botón a la vista para entrar, con un solo toque', async () => {
  mockEnTurno = false;
  const { raiz, textos } = await montar('tomado');
  mockEnTurno = true;
  expect(textos).toContain('Estás fuera de turno');
  const boton = raiz.root.findAll(n => typeof n.props.onPress === 'function' && n.findAllByType(Text).some(t => t.props.children === 'Entrar en turno')).pop()!;
  act(() => boton.props.onPress());
  expect(mockCambiarTurno).toHaveBeenCalledWith(true);
});
