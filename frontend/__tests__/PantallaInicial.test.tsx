/**
 * La pantalla con la que arranca cada quien, de punta a punta con el navegador
 * real: al abrir la app con la sesión guardada y al iniciar sesión.
 * @format
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import App from '../App';
import { Usuario } from '../src/api';
import { useAuth } from '../src/AuthContext';
import { irAEntrar, navigationRef } from '../src/RootNavigation';

let mockSesion: ReturnType<typeof useAuth>;

// Las pantallas no importan aquí: solo dejan a mano la sesión.
function mockPantalla() {
  mockSesion = require('../src/AuthContext').useAuth();
  return null;
}
jest.mock('../src/screens/LoginScreen', () => mockPantalla);
jest.mock('../src/screens/ExplorarScreen', () => mockPantalla);
jest.mock('../src/screens/EscaparateScreen', () => mockPantalla);
jest.mock('../src/screens/HomeScreen', () => mockPantalla);
jest.mock('../src/screens/EntregasScreen', () => mockPantalla);
jest.mock('../src/screens/ConductorScreen', () => mockPantalla);
jest.mock('../src/screens/NegocioScreen', () => mockPantalla);

// Sin dispositivo no llegan las medidas de la pantalla y la app no se pintaría.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getMisNegocios: jest.fn(() => new Promise(() => {})),
  registrarDeviceToken: jest.fn().mockResolvedValue(undefined),
  eliminarDeviceToken: jest.fn().mockResolvedValue(undefined),
  getDisponibles: jest.fn().mockResolvedValue({ pedidos: [], vetado: false, en_turno: false, compartir_ubicacion: false }),
  getPedidosPorAceptar: jest.fn().mockResolvedValue([]),
  sincronizarCarrito: jest.fn().mockResolvedValue(undefined),
}));

const NEGOCIO = { id: 3, nombre: 'Zapatería', rol: 'propietario' as const };

function persona(id: number, roles: string[], negocios: Usuario['negocios'] = []): Usuario {
  return { id, name: 'Ana', email: 'ana@demo.co', roles, negocios };
}

const cliente = persona(1, ['usuario']);
const comerciante = persona(2, ['usuario'], [NEGOCIO]);
const domiciliario = persona(3, ['usuario', 'domiciliario']);
const ambos = persona(4, ['usuario', 'domiciliario'], [NEGOCIO]);

const conductor: Usuario = { ...persona(5, ['usuario']), conductor: true, conductor_aprobado: true };
const conductorEnRevision: Usuario = { ...persona(6, ['usuario']), conductor: true, conductor_aprobado: false };
const conductorYDomiciliario: Usuario = { ...persona(7, ['usuario', 'domiciliario']), conductor: true, conductor_aprobado: true };

const rutaActual = () => navigationRef.getCurrentRoute()?.name;

let app: ReactTestRenderer.ReactTestRenderer | undefined;

/** Hace algo y espera a que el navegador termine de montarse. */
async function yEsperar(accion: () => void) {
  await act(async () => {
    accion();
    await new Promise<void>(listo => setTimeout(listo, 10));
  });
}

const abrirApp = () =>
  yEsperar(() => {
    app = ReactTestRenderer.create(<App />);
  });
const entrar = (user: Usuario) => yEsperar(() => mockSesion.entrar('t', user));
const salir = () => yEsperar(() => mockSesion.salir());

beforeEach(async () => {
  jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Sin servidor en las pruebas de navegación'));
  await AsyncStorage.clear();
});

afterEach(async () => {
  await act(async () => app?.unmount());
  jest.mocked(globalThis.fetch).mockRestore();
});

test.each([
  ['el cliente', cliente, 'Explorar'],
  ['el comerciante', comerciante, 'Home'],
  ['el domiciliario', domiciliario, 'Entregas'],
  ['el domiciliario que también es comerciante', ambos, 'Entregas'],
  ['el conductor aprobado', conductor, 'Conductor'],
  ['el conductor que también es domiciliario', conductorYDomiciliario, 'Conductor'],
  ['el conductor en revisión', conductorEnRevision, 'Explorar'],
])('%s, al iniciar sesión', async (_quien, user, esperada) => {
  await abrirApp();
  // Sin cuenta se abre la vitrina pública; la cuenta se pide al comprar.
  expect(rutaActual()).toBe('Escaparate');

  await entrar(user);
  expect(rutaActual()).toBe(esperada);
});

test.each([
  ['el cliente', cliente, 'Explorar'],
  ['el comerciante', comerciante, 'Home'],
  ['el domiciliario', domiciliario, 'Entregas'],
  ['el domiciliario que también es comerciante', ambos, 'Entregas'],
  ['el conductor aprobado', conductor, 'Conductor'],
  ['el conductor que también es domiciliario', conductorYDomiciliario, 'Conductor'],
  ['el conductor en revisión', conductorEnRevision, 'Explorar'],
])('%s, al abrir la app con la sesión guardada', async (_quien, user, esperada) => {
  await AsyncStorage.setItem('sesion', JSON.stringify({ token: 't', user }));

  await abrirApp();
  expect(rutaActual()).toBe(esperada);
});

test('quien entra después de otro no hereda la pantalla de la cuenta anterior', async () => {
  await AsyncStorage.setItem('sesion', JSON.stringify({ token: 't', user: comerciante }));
  await abrirApp();
  expect(rutaActual()).toBe('Home');

  await salir();
  // Al salir también se ve la vitrina pública (no el login).
  expect(rutaActual()).toBe('Escaparate');

  await entrar(cliente);
  expect(rutaActual()).toBe('Explorar');
});

test('sin cuenta mira una tienda, entra y vuelve a esa tienda', async () => {
  await abrirApp();
  await yEsperar(() => navigationRef.navigate('Negocio', { id: 7, nombre: 'La Espiga' }));
  await yEsperar(() => irAEntrar());
  expect(rutaActual()).toBe('Login');

  await entrar(cliente);
  expect(rutaActual()).toBe('Negocio');
  expect(navigationRef.getCurrentRoute()?.params).toEqual({ id: 7, nombre: 'La Espiga' });
  // Debajo queda Explorar: «atrás» no sale de la app.
  expect(navigationRef.canGoBack()).toBe(true);
});

test('el comerciante que entra desde una tienda también vuelve a ella', async () => {
  await abrirApp();
  await yEsperar(() => navigationRef.navigate('Negocio', { id: 7, nombre: 'La Espiga' }));
  await yEsperar(() => irAEntrar());

  // El comerciante también es cliente (rol usuario): tiene la pantalla Negocio.
  await entrar(comerciante);
  expect(rutaActual()).toBe('Negocio');
});

test('al cambiar de cuenta sin cerrar sesión, cada una arranca en su pantalla', async () => {
  await abrirApp();
  await yEsperar(() => mockSesion.entrar('t-comerciante', comerciante));
  expect(rutaActual()).toBe('Home');

  await yEsperar(() => mockSesion.agregarCuenta());
  expect(rutaActual()).toBe('Login');

  await yEsperar(() => mockSesion.entrar('t-cliente', cliente));
  expect(rutaActual()).toBe('Explorar');

  await yEsperar(() => mockSesion.cambiarCuenta(comerciante.id));
  expect(rutaActual()).toBe('Home');
});

test('sin cuenta, la vitrina pública lleva al login y desde el login vuelve a ella', async () => {
  await abrirApp();
  expect(rutaActual()).toBe('Escaparate');
  // Arriba a la derecha, en la barra: «Iniciar sesión o registrarse».
  const boton = app!.root.findAll(n => n.props.accessibilityLabel === 'Iniciar sesión o registrarse' && typeof n.props.onPress === 'function');
  expect(boton.length).toBeGreaterThan(0);
  await yEsperar(() => boton[0].props.onPress());
  expect(rutaActual()).toBe('Login');
  await yEsperar(() => navigationRef.goBack());
  expect(rutaActual()).toBe('Escaparate');
});
