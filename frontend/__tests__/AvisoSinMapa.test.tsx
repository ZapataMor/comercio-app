/**
 * El Inicio avisa a quien administra un negocio sin punto en el mapa, lo deja
 * fijar ahí mismo y respeta a quien prefiere no salir.
 * @format
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import { Text } from 'react-native';
import Renderer, { act } from 'react-test-renderer';
import { Negocio } from '../src/api';
import AvisoSinMapa from '../src/components/AvisoSinMapa';
import { ModalMapa } from '../src/components/SelectorUbicacion';

const mockGuardar = jest.fn();
const mockToast = { exito: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('../src/NegocioContext', () => ({ useNegocio: () => ({ guardar: mockGuardar }) }));
jest.mock('../src/Toast', () => ({ useToast: () => mockToast }));
jest.mock('../src/components/SelectorUbicacion', () => ({ ModalMapa: () => null }));

const PUNTO = { lat: 11.38, lng: -72.24 };
const NEGOCIO = { id: 28, nombre: 'El sitio', rol: 'propietario', barrio: 'Centro', direccion: 'Calle 4 # 1-65', lat: null, lng: null } as unknown as Negocio;

let raiz: Renderer.ReactTestRenderer;
const textos = () => raiz.root.findAllByType(Text).map(t => t.props.children);
const AVISO = 'Tu negocio no sale en el mapa';
async function montar(cambios: Partial<Negocio> = {}) {
  await act(async () => { raiz = Renderer.create(<AvisoSinMapa negocio={{ ...NEGOCIO, ...cambios }} />); });
}
async function tocar(texto: string) {
  const boton = raiz.root.findAll(n => !!n.props.onPress && n.findAllByType(Text).some(t => t.props.children === texto))[0];
  await act(async () => { await boton.props.onPress(); });
}

beforeEach(async () => {
  jest.clearAllMocks();
  mockGuardar.mockResolvedValue({});
  await AsyncStorage.clear();
});
afterEach(async () => { await act(async () => raiz.unmount()); });

test('avisa sin punto y guarda solo la ubicación elegida', async () => {
  await montar();
  expect(textos()).toContain(AVISO);
  await tocar('Fijar en el mapa');
  const mapa = raiz.root.findByType(ModalMapa);
  expect(mapa.props).toMatchObject({ barrio: 'Centro', direccion: 'Calle 4 # 1-65', inicial: null });
  await act(async () => { await mapa.props.onGuardar(PUNTO); });
  expect(mockGuardar).toHaveBeenCalledWith(PUNTO);
  expect(mockToast.exito).toHaveBeenCalled();
  expect(raiz.root.findAllByType(ModalMapa)).toHaveLength(0);
});

test('si no se pudo guardar, el aviso sigue y el mapa vuelve a abrir en el punto elegido', async () => {
  mockGuardar.mockRejectedValueOnce(new Error('Sin conexión'));
  await montar();
  await tocar('Fijar en el mapa');
  await act(async () => { await raiz.root.findByType(ModalMapa).props.onGuardar(PUNTO); });
  expect(mockToast.error).toHaveBeenCalled();
  expect(textos()).toContain(AVISO);
  await tocar('Fijar en el mapa');
  expect(raiz.root.findByType(ModalMapa).props.inicial).toEqual(PUNTO);
});

test('quien trabaja desde su casa la marca y queda privada', async () => {
  await montar();
  await tocar('Trabajo desde mi casa');
  const mapa = raiz.root.findByType(ModalMapa);
  expect(mapa.props.tipo).toBe('casa');
  await act(async () => { await mapa.props.onGuardar(PUNTO); });
  expect(mockGuardar).toHaveBeenCalledWith({ ...PUNTO, desde_casa: true });
  expect(mockToast.exito).toHaveBeenCalledWith('Listo', expect.stringContaining('No sales en el mapa'));
});

test('no avisa con el punto fijado ni a quien no administra', async () => {
  await montar(PUNTO);
  expect(raiz.toJSON()).toBeNull();
  await act(async () => raiz.unmount());
  await montar({ rol: 'trabajador' });
  expect(raiz.toJSON()).toBeNull();
});

test('quien prefiere no salir no lo vuelve a ver, pero sí en otro negocio', async () => {
  await montar();
  await tocar('Prefiero no salir en el mapa');
  expect(raiz.toJSON()).toBeNull();
  await act(async () => raiz.unmount());
  await montar();
  expect(raiz.toJSON()).toBeNull();
  await act(async () => raiz.unmount());
  await montar({ id: 29 });
  expect(textos()).toContain(AVISO);
});
