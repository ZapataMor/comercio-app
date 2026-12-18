/**
 * Al entrar, el comerciante no ve el Inicio de quien no tiene negocios mientras
 * llega su lista: espera con un indicador hasta que aparecen sus accesos.
 * @format
 */

import React from 'react';
import { EscenaCarga } from '../src/components/mascota/CargaMascota';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { getServicios, Usuario } from '../src/api';
import HomeScreen from '../src/screens/HomeScreen';

const NEGOCIO = { id: 3, nombre: 'Asadero', rol: 'propietario' as const };

let mockUsuario: Usuario;
const mockContexto: { negocio: unknown; negocios: unknown[]; recargar: jest.Mock } = {
  negocio: null,
  negocios: [],
  recargar: jest.fn(),
};
let refrescar: () => void;

// El atajo al pedido en curso tiene su propia prueba (PedidoEnCurso).
jest.mock('../src/components/AvisoPedidoEnCurso', () => () => null);
jest.mock('../src/components/AvisoCotizacion', () => () => null);
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (callback: () => void) => { require('react').useEffect(callback, [callback]); },
}));
jest.mock('../src/AuthContext', () => ({
  useAuth: () => ({ auth: { token: 't', user: mockUsuario } }),
}));
jest.mock('../src/NegocioContext', () => ({ useNegocio: () => mockContexto }));
jest.mock('../src/Toast', () => ({ useToast: () => ({ exito: jest.fn(), error: jest.fn(), info: jest.fn() }) }));
jest.mock('../src/usePolling', () => ({
  ...jest.requireActual('../src/usePolling'),
  useEnVivo: jest.fn(),
  // El Inicio y su lista de tareas tienen cada uno su refresco.
  usePolling: (cargar: () => void, _ms?: number, filtro?: (a: { tema: string }) => boolean) => {
    if (!filtro?.({ tema: 'tareas' })) refrescar = cargar;
  },
}));
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getPedidosComercio: jest.fn(async () => []),
  getServicios: jest.fn(async () => []),
  getCitas: jest.fn(async () => ({ citas: [] })),
  getMisTareas: jest.fn(async () => []),
  getConsultasDeMisNegocios: jest.fn(async () => []),
}));

let raiz: ReactTestRenderer.ReactTestRenderer;

async function montar(negocios: Usuario['negocios']) {
  mockUsuario = { id: 1, name: 'Asadero', email: 'a@demo.co', roles: ['usuario'], negocios };
  const props = { navigation: { setOptions: jest.fn(), navigate: jest.fn() } };
  await act(async () => {
    raiz = ReactTestRenderer.create(<HomeScreen {...(props as any)} />);
  });
}

const textos = () => raiz.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));
const cargando = () => raiz.root.findAll(n => n.type === EscenaCarga).length > 0;

beforeEach(() => {
  jest.clearAllMocks();
  (getServicios as jest.Mock).mockResolvedValue([]);
  mockContexto.negocio = null;
  mockContexto.negocios = [];
});

afterEach(() => {
  act(() => raiz.unmount());
  jest.useRealTimers();
});

test('mientras llega la lista, el comerciante espera y no ve el acceso de cliente', async () => {
  jest.useFakeTimers();
  await montar([NEGOCIO]);
  expect(cargando()).toBe(false);
  act(() => { jest.advanceTimersByTime(250); });
  expect(cargando()).toBe(true);
  expect(textos()).not.toContain('Explorar negocios');
  expect(textos()).not.toContain('Pedir en Vitrina');
});

test('si la lista no llegó, el refresco la pide de nuevo', async () => {
  await montar([NEGOCIO]);
  const cargasAlEntrar = mockContexto.recargar.mock.calls.length;

  await act(async () => {
    refrescar();
  });

  expect(mockContexto.recargar).toHaveBeenCalledTimes(cargasAlEntrar + 1);
});

test('con la lista cargada se ven sus accesos, sin indicador', async () => {
  mockContexto.negocio = NEGOCIO;
  mockContexto.negocios = [NEGOCIO];
  await montar([NEGOCIO]);

  expect(cargando()).toBe(false);
  expect(textos()).toEqual(expect.arrayContaining(['Mi negocio', 'Mis productos', 'Mis servicios', 'Pedidos y ventas', 'Equipo']));
  expect(textos()).not.toContain('Catálogo');
  // Explorar no es un cuadro del trabajo: va aparte, como su lado de cliente.
  expect(textos()).not.toContain('Explorar negocios');
  expect(textos()).toEqual(expect.arrayContaining(['Para ti como cliente', 'Pedir en Vitrina']));
  const productos = raiz.root.findAll(n => n.props.accessibilityLabel === 'Mis productos' && !!n.props.onPress)[0];
  const servicios = raiz.root.findAll(n => n.props.accessibilityLabel === 'Mis servicios' && !!n.props.onPress)[0];
  const navigation = raiz.root.findByType(HomeScreen).props.navigation;
  act(() => productos.props.onPress());
  expect(navigation.navigate).toHaveBeenLastCalledWith('MisProductos');
  act(() => servicios.props.onPress());
  expect(navigation.navigate).toHaveBeenLastCalledWith('MisServicios');
});

test('el trabajador no ve el equipo ni la vista del dueño', async () => {
  const sinPermisos = { modificar_inventario: false, gestionar_pedidos: false, cambiar_estado: false, administrador: false };
  const trabajo = { id: 3, nombre: 'Asadero', rol: 'trabajador' as const, permisos: sinPermisos };
  mockContexto.negocio = trabajo;
  mockContexto.negocios = [trabajo];
  await montar([trabajo]);

  expect(textos()).toEqual(expect.arrayContaining(['Mis negocios', 'Pedir en Vitrina']));
  for (const oculto of ['Mi negocio', 'Equipo', 'Cuentas de pago', 'Mis productos', 'Pedidos y ventas']) {
    expect(textos()).not.toContain(oculto);
  }
});

test('quien no tiene negocios sigue viendo Explorar, sin esperar nada', async () => {
  await montar([]);

  expect(cargando()).toBe(false);
  expect(textos()).toContain('Explorar negocios');
});

test('sin servicios no aparece Agenda de citas', async () => {
  mockContexto.negocio = NEGOCIO;
  mockContexto.negocios = [NEGOCIO];
  await montar([NEGOCIO]);
  expect(textos()).not.toContain('Agenda de citas');
});

test('la agenda aparece al añadir el primer servicio y desaparece al eliminar el último', async () => {
  mockContexto.negocio = NEGOCIO;
  mockContexto.negocios = [NEGOCIO];
  await montar([NEGOCIO]);
  (getServicios as jest.Mock).mockResolvedValue([{ id: 1, nombre: 'Corte' }]);
  await act(async () => { refrescar(); });
  expect(textos()).toContain('Agenda de citas');
  (getServicios as jest.Mock).mockResolvedValue([]);
  await act(async () => { refrescar(); });
  expect(textos()).not.toContain('Agenda de citas');
});
