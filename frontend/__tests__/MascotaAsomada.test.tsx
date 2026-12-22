/**
 * El muñequito del carrito se asoma solo cuando el total sube.
 * @format
 */
import React from 'react';
import { Animated } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import MascotaAsomada from '../src/components/mascota/MascotaAsomada';
import { FIN_BRINCO, muestrearBrinco } from '../src/components/mascota/lanzamiento';

let raiz: ReactTestRenderer.ReactTestRenderer;
let timing: jest.SpyInstance;
/** Brincos que arrancaron (animaciones del reloj de la coreografía). */
const brincos = () => timing.mock.calls.filter(([, c]) => c.toValue === FIN_BRINCO).length;
const poner = (valor: number, tapada = false) => act(() => { raiz.update(<MascotaAsomada valor={valor} base={100} tapada={tapada} />); });
const pasar = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });

beforeEach(() => {
  jest.useFakeTimers();
  timing = jest.spyOn(Animated, 'timing');
  act(() => { raiz = ReactTestRenderer.create(<MascotaAsomada valor={5000} base={100} />); });
});
afterEach(() => {
  act(() => raiz.unmount());
  timing.mockRestore();
  jest.useRealTimers();
});

test('no se asoma al abrir ni al quitar; sí al sumar', () => {
  pasar(500);
  poner(3000);
  pasar(500);
  expect(brincos()).toBe(0);
  poner(6000);
  pasar(10);
  expect(brincos()).toBe(1);
});

test('con la hoja encima espera a que baje', () => {
  poner(5000, true);
  poner(10000, false);
  pasar(100);
  expect(brincos()).toBe(0);
  pasar(300);
  expect(brincos()).toBe(1);
});

test('el brinco empieza y termina en la misma pose, para encadenarlo', () => {
  const { pose } = muestrearBrinco();
  const fin = pose[pose.length - 1];
  (['salto', 'altoTorso', 'brazoI', 'brazoD', 'aprieta', 'miraY'] as const).forEach(k => expect(fin[k]).toBeCloseTo(pose[0][k], 5));
  expect(Math.min(...pose.map(p => p.salto))).toBeLessThan(-30);
});
