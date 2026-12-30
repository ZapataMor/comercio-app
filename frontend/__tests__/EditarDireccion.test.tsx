/** El formulario de dirección no se cierra con lo escrito sin preguntar. */
import React from 'react';
import { Keyboard, Modal, TextInput } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import EditarDireccion from '../src/components/EditarDireccion';
import Confirmacion from '../src/components/Confirmacion';

jest.mock('../src/AuthContext', () => ({ useAuth: () => ({ auth: { token: 't', user: { id: 1 } }, actualizarUsuario: jest.fn() }) }));
jest.mock('../src/api', () => ({}));
jest.mock('../src/components/SelectorUbicacion', () => () => null);
jest.mock('../src/components/FotosDireccion', () => ({ __esModule: true, default: () => null, fotosCompletas: () => true }));
jest.mock('../src/components/BarrioSelect', () => () => null);
jest.mock('../src/components/CamposDireccion', () => () => null);

const onCerrar = jest.fn();
let r: ReactTestRenderer.ReactTestRenderer;
beforeEach(async () => {
  onCerrar.mockClear();
  await act(async () => { r = ReactTestRenderer.create(<EditarDireccion direccion={null} onCerrar={onCerrar} onGuardada={jest.fn()} />); });
});
afterEach(async () => { jest.restoreAllMocks(); await act(async () => r.unmount()); });
const atras = () => act(async () => r.root.findAllByType(Modal)[0].props.onRequestClose());
const escribir = () => act(async () => r.root.findAllByType(TextInput)[0].props.onChangeText('Casa'));

test('vacío se cierra de una vez', async () => {
  await atras();
  expect(onCerrar).toHaveBeenCalledTimes(1);
});

test('con algo escrito pregunta antes de salir', async () => {
  await escribir();
  await atras();
  expect(onCerrar).not.toHaveBeenCalled();
  expect(r.root.findByType(Confirmacion).props.visible).toBe(true);
  await act(async () => r.root.findByType(Confirmacion).props.onConfirmar());
  expect(onCerrar).toHaveBeenCalledTimes(1);
});

test('con el teclado abierto, atrás solo lo baja', async () => {
  jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true);
  const bajar = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  await atras();
  expect(bajar).toHaveBeenCalled();
  expect(onCerrar).not.toHaveBeenCalled();
});
