/**
 * El muñequito con el cable desconectado, en los avisos de carga fallida.
 * @format
 */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import ErrorCarga from '../src/components/ErrorCarga';
import MascotaDesconectada from '../src/components/mascota/MascotaDesconectada';
import { muestrearDesconectado } from '../src/components/mascota/lanzamiento';

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

test('la vuelta empieza y termina igual, y el torso no se mueve (las puntas siguen a las manos)', () => {
  const { pose, chispa } = muestrearDesconectado();
  const fin = pose[pose.length - 1];
  (['cabeza', 'brazoI', 'brazoD', 'miraY', 'parpado', 'aprieta'] as const).forEach(k => expect(fin[k]).toBeCloseTo(pose[0][k], 5));
  expect(pose.every(p => p.salto === 0 && p.inclina === 0 && p.altoTorso === 1)).toBe(true);
  expect(Math.max(...chispa)).toBeGreaterThan(0.9);
  expect(chispa[0]).toBe(0);
});

test.each([[false, 1], [true, 0]])('serio=%s: sale %i vez', (serio, veces) => {
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  act(() => { raiz = ReactTestRenderer.create(<ErrorCarga serio={serio} mensaje="Sin internet" />); });
  expect(raiz.root.findAllByType(MascotaDesconectada)).toHaveLength(veces);
  act(() => raiz.unmount());
});
