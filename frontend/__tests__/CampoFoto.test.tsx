/**
 * Poner una foto en un formulario: se toma con la cámara, se revisa y se usa;
 * sin permiso se explica y queda la opción de elegirla del celular.
 * @format
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import CampoFoto from '../src/components/CampoFoto';
import { pedirCamara } from '../src/permisoCamara';

const mockCapture = jest.fn();
jest.mock('../src/permisoCamara', () => ({ pedirCamara: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('react-native-camera-kit', () => {
  const { forwardRef, useImperativeHandle } = require('react');
  const { View } = require('react-native');
  return {
    CameraType: { Front: 'front', Back: 'back' },
    Camera: forwardRef((props: any, ref: any) => {
      useImperativeHandle(ref, () => ({ capture: mockCapture }));
      return <View {...props} testID="camara" />;
    }),
  };
});

const onElegir = jest.fn();
let arbol: ReactTestRenderer.ReactTestRenderer;
const textos = () => arbol.root.findAllByType(Text).map(t => [t.props.children].flat().join('')).join('\n');
const camara = () => arbol.root.findAll(n => n.props.testID === 'camara')[0];
const pulsar = (es: (n: ReactTestRenderer.ReactTestInstance) => boolean) =>
  act(async () => { await arbol.root.findAll(n => !!n.props.onPress && es(n))[0].props.onPress(); });
const tocar = (etiqueta: string) => pulsar(n => n.props.accessibilityLabel === etiqueta);
const tocarTexto = (texto: string) => pulsar(n => n.findAllByType(Text).some(t => t.props.children === texto));

beforeEach(async () => {
  jest.clearAllMocks();
  await act(async () => { arbol = ReactTestRenderer.create(<CampoFoto titulo="Tu cara" ayuda="De frente." icono="usuario" frontal onElegir={onElegir} />); });
});
afterEach(() => act(() => arbol.unmount()));

test('toma la foto, deja repetirla y solo entrega la que se acepta', async () => {
  (pedirCamara as jest.Mock).mockResolvedValue('si');
  await tocar('Tu cara: tomar foto');
  expect(camara().props.cameraType).toBe('front');

  mockCapture.mockRejectedValueOnce(new Error('ocupada'));
  await tocar('Tomar la foto');
  expect(textos()).toContain('No se pudo tomar la foto');

  mockCapture.mockResolvedValueOnce({ uri: 'file:///1.jpg' });
  await tocar('Tomar la foto');
  expect(textos()).toContain('¿Quedó bien?');
  expect(onElegir).not.toHaveBeenCalled();
  await tocarTexto('Tomar otra');

  mockCapture.mockResolvedValueOnce({ uri: 'file:///2.jpg' });
  await tocar('Tomar la foto');
  await tocarTexto('Usar esta');
  expect(onElegir).toHaveBeenCalledTimes(1);
  expect(onElegir).toHaveBeenCalledWith('file:///2.jpg');
  expect(textos()).not.toContain('¿Quedó bien?');
});

test('sin permiso lo explica y deja volver a pedirlo', async () => {
  (pedirCamara as jest.Mock).mockResolvedValueOnce('no').mockResolvedValueOnce('si');
  await tocar('Tu cara: tomar foto');
  expect(textos()).toContain('Sin permiso de cámara');
  expect(camara()).toBeUndefined();
  await tocarTexto('Permitir la cámara');
  expect(camara()).toBeDefined();
});
