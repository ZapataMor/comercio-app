/**
 * La cantidad rueda y el total cuenta: al terminar muestran el valor exacto.
 * @format
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { CantidadRodante, MontoAnimado } from '../src/components/NumeroAnimado';

const cop = (n: number) => `$${Math.round(n)}`;
let raiz: ReactTestRenderer.ReactTestRenderer;
const textos = () => raiz.root.findAllByType(Text).map(t => t.props.children);
const montar = (e: React.ReactElement) => act(() => { raiz = ReactTestRenderer.create(e); });
const cambiar = (e: React.ReactElement) => act(() => { raiz.update(e); });

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  act(() => raiz.unmount());
  jest.useRealTimers();
});

test('el total pasa por valores intermedios y termina en el exacto', () => {
  montar(<MontoAnimado valor={10000} formato={cop} />);
  expect(textos()).toEqual(['$10000']);
  cambiar(<MontoAnimado valor={20000} formato={cop} />);
  act(() => { jest.advanceTimersByTime(120); });
  const medio = Number(textos()[0].slice(1));
  expect(medio).toBeGreaterThan(10000);
  expect(medio).toBeLessThan(20000);
  // El lector de pantalla ya dice el nuevo.
  expect(raiz.root.findByType(Text).props.accessibilityLabel).toBe('$20000');
  // Otro toque a mitad de camino: sigue hacia el último.
  cambiar(<MontoAnimado valor={5000} formato={cop} />);
  act(() => { jest.advanceTimersByTime(600); });
  expect(textos()).toEqual(['$5000']);
});

test('la cantidad nueva entra en el renglón escondido', () => {
  montar(<CantidadRodante valor={1} />);
  expect(textos()).toEqual(['1', '']);
  cambiar(<CantidadRodante valor={2} />);
  expect(textos()).toEqual(['1', '2']);
  cambiar(<CantidadRodante valor={1} />);
  expect(textos()).toEqual(['1', '2']);
  cambiar(<CantidadRodante valor={0} />);
  expect(textos()).toEqual(['1', '0']);
});
