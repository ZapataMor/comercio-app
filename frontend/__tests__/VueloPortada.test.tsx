/**
 * La foto de la tienda viaja de su tarjeta en Explorar a la cabecera y regresa.
 * @format
 */

import React from 'react';
import { Text, View } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import FotoViajera from '../src/components/FotoViajera';
import {
  avisarPortada,
  CapaVueloPortada,
  olvidarPortada,
  regresarPortada,
  useFotoFuera,
  usePortadaEnVuelo,
  volarPortada,
} from '../src/components/VueloPortada';

const tarjeta = { x: 20, y: 500, ancho: 360, alto: 180 };
const abrir = jest.fn();
let raiz: ReactTestRenderer.ReactTestRenderer;

/** Lo que ven la tarjeta y la cabecera de la tienda 3. */
function Testigo() {
  const fuera = useFotoFuera(3);
  const enVuelo = usePortadaEnVuelo(3);
  return <Text>{`${fuera ? 'fuera' : 'en tarjeta'}, ${enVuelo ? 'en vuelo' : 'quieta'}`}</Text>;
}

const estado = () => raiz.root.findByType(Text).props.children;
const viajeras = () => raiz.root.findAllByType(FotoViajera);
const pasar = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });

function tocar({ aspecto = 1.5 as number | null, medir = (listo: (r: typeof tarjeta) => void) => listo(tarjeta) } = {}) {
  act(() => volarPortada({ id: 3, uri: 'http://x/foto.webp', foto: { medir, aspecto, opacidad: 1 }, altoBarra: 80, abrir }));
}

/** La tienda ya abierta, con su foto en la cabecera. */
function llegar() {
  tocar();
  act(() => viajeras()[0].props.onLista());
  act(() => avisarPortada(3, true));
  pasar(1000);
}

beforeEach(() => {
  jest.useFakeTimers();
  abrir.mockClear();
  act(() => {
    raiz = ReactTestRenderer.create(<><CapaVueloPortada /><Testigo /></>);
  });
  // En Jest no hay pantalla que medir.
  const capa = raiz.root.findByType(CapaVueloPortada).findAllByType(View)[0];
  const nodo = capa.instance ?? capa.findAll(n => !!n.instance?.measureInWindow)[0].instance;
  nodo.measureInWindow = (listo: (...r: number[]) => void) => listo(0, 0, 400, 800);
  act(() => capa.props.onLayout());
});

afterEach(() => {
  act(() => raiz.unmount());
  jest.useRealTimers();
});

test('la tienda abre cuando la foto está lista, y la tarjeta la recupera al volver', () => {
  tocar();
  expect(abrir).not.toHaveBeenCalled();
  expect(estado()).toBe('en tarjeta, quieta');

  act(() => viajeras()[0].props.onLista());
  expect(abrir).toHaveBeenCalledWith(true);
  expect(viajeras()[0].props.ruta.destino).toEqual({ x: 0, y: 0, ancho: 400, alto: 290 });
  expect(estado()).toBe('fuera, en vuelo');

  act(() => avisarPortada(3, true));
  pasar(1000);
  expect(estado()).toBe('fuera, quieta');

  act(() => { expect(regresarPortada(3, 40)).toBe(true); });
  expect(viajeras()[0].props.ruta.tapado).toBe(40);
  expect(estado()).toBe('fuera, en vuelo');
  // Al desmontarse la pantalla de la tienda, arranca el regreso.
  act(() => olvidarPortada(3));
  expect(estado()).toBe('fuera, en vuelo');
  pasar(1000);
  expect(estado()).toBe('en tarjeta, quieta');
  // La capa termina de desvanecerse sobre la tarjeta.
  pasar(500);
  expect(viajeras()).toHaveLength(0);
  expect(abrir).toHaveBeenCalledTimes(1);
});

test('si la foto no ha cargado o no se puede medir, abre sin vuelo', () => {
  tocar({ aspecto: null });
  expect(abrir).toHaveBeenLastCalledWith(false);

  tocar({ medir: () => {} });
  expect(abrir).toHaveBeenCalledTimes(1);
  pasar(400);
  expect(abrir).toHaveBeenCalledTimes(2);
  expect(abrir).toHaveBeenLastCalledWith(false);
  expect(estado()).toBe('en tarjeta, quieta');
});

test('con la foto de la tienda ya fuera de la vista, no regresa volando', () => {
  llegar();
  act(() => { expect(regresarPortada(3, 600)).toBe(false); });
  expect(estado()).toBe('en tarjeta, quieta');
  expect(viajeras()).toHaveLength(0);
});

test('si la tienda se cierra de otra forma, la tarjeta recupera su foto', () => {
  llegar();
  act(() => olvidarPortada(3));
  expect(estado()).toBe('en tarjeta, quieta');
});
