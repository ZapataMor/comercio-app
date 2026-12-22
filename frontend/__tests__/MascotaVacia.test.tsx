/**
 * El muñequito de las pantallas vacías.
 * @format
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import MascotaVacia from '../src/components/mascota/MascotaVacia';
import { FIN_VACIO, muestrearVacio, poseVacio, QUIETO_VACIO } from '../src/components/mascota/lanzamiento';
import { SinResultados } from '../src/components/ResultadosBusqueda';

test.each([true, false])('la vuelta empieza y termina igual, para repetirse sin salto (con objeto: %s)', conObjeto => {
  const { tiempos, pose } = muestrearVacio(conObjeto);
  const fin = pose[pose.length - 1];
  expect(tiempos[tiempos.length - 1]).toBe(FIN_VACIO);
  (['inclina', 'altoTorso', 'cabeza', 'brazoI', 'brazoD', 'miraX', 'miraY', 'parpado'] as const).forEach(k =>
    expect(fin[k]).toBeCloseTo(pose[0][k], 5));
});

test('con un objeto se inclina hacia él, y quieto queda encogido de hombros', () => {
  expect(poseVacio(1500, true).inclina).toBeGreaterThan(10);
  const quieto = poseVacio(QUIETO_VACIO, true);
  expect(quieto.inclina).toBeCloseTo(0, 5);
  expect(quieto.manoI.x).toBeLessThan(10);
  expect(quieto.manoD.x).toBeGreaterThan(190);
});

test('acompaña al aviso de búsqueda sin resultados', () => {
  jest.useFakeTimers();
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  act(() => { raiz = ReactTestRenderer.create(<SinResultados titulo="No encontramos «zzz»" />); });
  expect(raiz.root.findAllByType(MascotaVacia)).toHaveLength(1);
  expect(raiz.root.findAllByType(Text).map(t => t.props.children)).toContain('No encontramos «zzz»');
  act(() => raiz.unmount());
  jest.useRealTimers();
});
