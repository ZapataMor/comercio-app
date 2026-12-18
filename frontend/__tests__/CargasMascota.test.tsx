import React from 'react';
import { ActivityIndicator, Image, View } from 'react-native';
import { Map as Mapa } from '@maplibre/maplibre-react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import ImagenConCarga from '../src/components/ImagenConCarga';
import CargaMascota, { EscenaCarga } from '../src/components/mascota/CargaMascota';
import { MapaVitrina } from '../src/components/Mapa';

let raiz: ReactTestRenderer.ReactTestRenderer;
const foto = (id: number, onError?: () => void) =>
  <ImagenConCarga source={{ uri: `https://example.com/${id}.jpg` }} onError={onError} />;
const carga = () => raiz.root.findAllByType(EscenaCarga);
const pasar = () => act(() => { jest.advanceTimersByTime(300); });

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => {
  act(() => raiz.unmount());
  jest.useRealTimers();
});

test('una imagen de caché no parpadea y una portada lenta muestra la mascota hasta llegar', () => {
  act(() => { raiz = ReactTestRenderer.create(foto(1)); });
  act(() => raiz.root.findByType(Image).props.onLoad({}));
  pasar();
  expect(carga()).toHaveLength(0);
  expect(raiz.root.findAllByType(ActivityIndicator)).toHaveLength(0);

  act(() => raiz.update(foto(2)));
  act(() => raiz.root.findByType(View).props.onLayout({ nativeEvent: { layout: { width: 340, height: 180 } } }));
  expect(carga()).toHaveLength(0);
  pasar();
  expect(carga()[0].props.accion).toBe('foto');
  act(() => raiz.root.findByType(Image).props.onLoad({}));
  expect(carga()).toHaveLength(0);
});

test('la miniatura conserva su espacio y deja de cargar si falla la descarga', () => {
  const fallo = jest.fn();
  act(() => { raiz = ReactTestRenderer.create(foto(1, fallo)); });
  pasar();
  expect(raiz.root.findAllByType(ActivityIndicator)).toHaveLength(1);
  act(() => raiz.root.findByType(Image).props.onError({}));
  expect(fallo).toHaveBeenCalledTimes(1);
  expect(raiz.root.findAllByType(ActivityIndicator)).toHaveLength(0);
  expect(raiz.root.findByProps({ accessibilityLabel: 'Imagen no disponible' })).toBeTruthy();
});

test.each(['onDidFinishLoadingStyle', 'onDidFailLoadingMap'] as const)('el mapa queda visible al recibir %s', evento => {
  act(() => { raiz = ReactTestRenderer.create(<MapaVitrina />); });
  expect(carga()).toHaveLength(0);
  pasar();
  expect(carga()[0].props.accion).toBe('pintar');
  act(() => raiz.root.findByType(Mapa).props[evento]());
  expect(carga()).toHaveLength(0);
});

test('una carga rápida no muestra la escena ni deja un temporizador para la siguiente', () => {
  const pantalla = <CargaMascota accion="leer" texto="Consultando pedidos" />;
  act(() => { raiz = ReactTestRenderer.create(pantalla); });
  act(() => { jest.advanceTimersByTime(200); });
  expect(carga()).toHaveLength(0);
  act(() => raiz.update(<View />));
  act(() => raiz.update(pantalla));
  act(() => { jest.advanceTimersByTime(249); });
  expect(carga()).toHaveLength(0);
  act(() => { jest.advanceTimersByTime(1); });
  expect(carga()).toHaveLength(1);
  act(() => raiz.update(<View />));
  expect(carga()).toHaveLength(0);
});

test('un mapa rápido nunca queda tapado por el indicador', () => {
  act(() => { raiz = ReactTestRenderer.create(<MapaVitrina />); });
  act(() => raiz.root.findByType(Mapa).props.onDidFinishLoadingStyle());
  pasar();
  expect(carga()).toHaveLength(0);
});
