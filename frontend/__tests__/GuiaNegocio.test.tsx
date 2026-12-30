import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { Text, TextInput, TouchableOpacity } from 'react-native';
import MiTiendaScreen from '../src/screens/MiTiendaScreen';
import { DropdownMultiple } from '../src/components/Dropdown';
import BarrioSelect from '../src/components/BarrioSelect';
import SelectorUbicacion, { ModalMapa } from '../src/components/SelectorUbicacion';
import CamposDireccion from '../src/components/CamposDireccion';
import { PressableScale } from '../src/components/anim';
import { ApiError } from '../src/api';

const mockCrear = jest.fn();
const mockNavigate = jest.fn();
const mockConfirmar = jest.fn();
// El aviso «¿Salir sin guardar?» escucha cuando se sale de la pantalla.
jest.mock('@react-navigation/native', () => ({ ...jest.requireActual('@react-navigation/native'), useNavigation: () => ({ addListener: () => () => {}, dispatch: jest.fn() }) }));
jest.mock('../src/NegocioContext', () => ({ useNegocio: () => ({ negocio: null, cargando: false, crear: mockCrear }) }));
jest.mock('../src/Toast', () => ({ useToast: () => ({ exito: jest.fn(), error: jest.fn() }) }));
jest.mock('../src/components/SelectorImagen', () => () => null);
jest.mock('../src/components/Confirmacion', () => ({ useConfirmar: () => mockConfirmar }));
jest.mock('../src/components/SelectorUbicacion', () => ({ __esModule: true, default: () => null, ModalMapa: () => null }));
jest.mock('../src/components/BarrioSelect', () => () => null);
jest.mock('../src/components/CamposDireccion', () => () => null);
jest.mock('../src/components/Dropdown', () => ({ DropdownMultiple: () => null }));
jest.mock('../src/components/EditorHorario', () => ({ __esModule: true, default: () => null, errorHorario: () => null, DIAS: [] }));

const PUNTO = { lat: 11.38, lng: -72.24 };
let pantalla: Renderer.ReactTestRenderer;
const contiene = (texto: string) => pantalla.root.findAllByType(Text).some(t => t.props.children === texto);
async function tocar(texto: string) {
  const boton = [...pantalla.root.findAllByType(PressableScale), ...pantalla.root.findAllByType(TouchableOpacity)]
    .find(b => b.findAllByType(Text).some(t => t.props.children === texto));
  expect(boton).toBeDefined();
  await act(async () => { await boton!.props.onPress(); });
}
async function identidad() {
  await act(async () => {
    pantalla.root.findByProps({ placeholder: 'Ej: Panadería La Espiga' }).props.onChangeText('Mi panadería');
    pantalla.root.findByType(DropdownMultiple).props.onChange(['Panadería']);
  });
}
async function ubicacion() {
  await act(async () => {
    pantalla.root.findByType(CamposDireccion).props.onChangeText('Calle 10 # 5-20');
    pantalla.root.findByType(BarrioSelect).props.onSeleccionar('Centro');
    pantalla.root.findByType(SelectorUbicacion).props.onCambiar(PUNTO);
  });
}
beforeEach(async () => {
  jest.clearAllMocks();
  mockCrear.mockResolvedValue(undefined);
  await act(async () => {
    pantalla = Renderer.create(<MiTiendaScreen {...({ route: { params: { nuevo: true } }, navigation: { navigate: mockNavigate } } as any)} />);
  });
});
afterEach(async () => { await act(async () => pantalla.unmount()); });

test('impide avanzar sin datos y conserva identidad al regresar', async () => {
  await tocar('Siguiente');
  expect(contiene('Paso 1 de 3')).toBe(true);
  expect(contiene('El campo nombre del negocio es obligatorio.')).toBe(true);
  await identidad();
  await tocar('Siguiente');
  expect(contiene('Paso 2 de 3')).toBe(true);
  await tocar('Anterior');
  expect(pantalla.root.findByProps({ placeholder: 'Ej: Panadería La Espiga' }).props.value).toBe('Mi panadería');
  expect(mockCrear).not.toHaveBeenCalled();
});

test('solo crea al finalizar los tres pasos y conserva los datos de los pasos ocultos', async () => {
  await identidad();
  await tocar('Siguiente');
  await ubicacion();
  await tocar('Siguiente');
  expect(contiene('Paso 3 de 3')).toBe(true);
  expect(mockCrear).not.toHaveBeenCalled();
  await tocar('Crear negocio');
  expect(mockCrear).toHaveBeenCalledWith(expect.objectContaining({ nombre: 'Mi panadería', barrio: 'Centro', categorias: ['Panadería'], tiempo_preparacion: 20, ...PUNTO }), undefined);
  expect(mockNavigate).toHaveBeenCalledWith('Home');
});

test('sin punto en el mapa pregunta antes de seguir, y deja fijarlo ahí mismo o seguir sin él', async () => {
  await identidad();
  await tocar('Siguiente');
  await ubicacion();
  await act(async () => { pantalla.root.findByType(SelectorUbicacion).props.onCambiar(null); });
  await tocar('Siguiente');
  expect(mockConfirmar).toHaveBeenCalledTimes(1);
  expect(contiene('Paso 2 de 3')).toBe(true);

  // «Fijar en el mapa»: se abre el mapa y el punto queda en el formulario.
  jest.useFakeTimers();
  await act(async () => {
    mockConfirmar.mock.calls[0][0].accion();
    jest.advanceTimersByTime(400);
  });
  jest.useRealTimers();
  await act(async () => { pantalla.root.findByType(ModalMapa).props.onGuardar(PUNTO); });
  expect(pantalla.root.findAllByType(ModalMapa)).toHaveLength(0);
  expect(pantalla.root.findByType(SelectorUbicacion).props.valor).toEqual(PUNTO);

  // «Seguir sin el mapa»: es opcional, avanza.
  await act(async () => { mockConfirmar.mock.calls[0][0].alCancelar(); });
  expect(contiene('Paso 3 de 3')).toBe(true);
});

test('desde la casa exige marcarla, sin preguntar por el mapa, y lo manda al crear', async () => {
  await identidad();
  await tocar('Siguiente');
  await ubicacion();
  await tocar('Desde mi casa, bajo pedido');
  await act(async () => { pantalla.root.findByType(SelectorUbicacion).props.onCambiar(null); });
  expect(pantalla.root.findByType(SelectorUbicacion).props.tipo).toBe('casa');
  await tocar('Siguiente');
  expect(contiene('Paso 2 de 3')).toBe(true);
  expect(mockConfirmar).not.toHaveBeenCalled();
  expect(contiene('Marca tu casa en el mapa: solo la verá quien vaya a recoger un pedido o tenga una cita confirmada.')).toBe(true);

  await act(async () => { pantalla.root.findByType(SelectorUbicacion).props.onCambiar(PUNTO); });
  await tocar('Siguiente');
  await tocar('Crear negocio');
  expect(mockCrear).toHaveBeenCalledWith(expect.objectContaining({ desde_casa: true, ...PUNTO }), undefined);
});

test('un error del servidor devuelve al paso donde puede corregirse', async () => {
  await identidad();
  await tocar('Siguiente');
  await ubicacion();
  await tocar('Siguiente');
  mockCrear.mockRejectedValueOnce(new ApiError('Revisa los datos', 422, { telefono: ['Teléfono inválido.'] }));
  await tocar('Crear negocio');
  expect(contiene('Paso 2 de 3')).toBe(true);
  expect(contiene('Teléfono inválido.')).toBe(true);
  expect(pantalla.root.findAllByType(TextInput).length).toBeGreaterThan(0);
  expect(mockNavigate).not.toHaveBeenCalled();
});
