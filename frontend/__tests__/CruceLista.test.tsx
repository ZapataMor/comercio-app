/**
 * El crossfade entre categorías: la lista anterior no se va hasta que llega la
 * nueva, y si la red tarda le deja el sitio a la carga.
 * @format
 */

import React from 'react';
import { Text, View } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { useCruceLista } from '../src/components/CruceLista';

type Cruce = ReturnType<typeof useCruceLista<string>>;
const pintar = (fila: string) => <Text>{fila}</Text>;
let cruce: Cruce;
let raiz: ReactTestRenderer.ReactTestRenderer;

function Lista() {
  cruce = useCruceLista<string>({ pintar, maximo: 2 });
  return <View>{cruce.capa}</View>;
}

const copia = () => raiz.root.findAllByType(Text).map(t => t.props.children);

beforeEach(async () => {
  jest.useFakeTimers();
  await act(async () => {
    raiz = ReactTestRenderer.create(<Lista />);
  });
});

afterEach(async () => {
  await act(async () => raiz.unmount());
  jest.useRealTimers();
});

test('la copia espera a la lista nueva, se cruza con ella y se quita', async () => {
  const vaciar = jest.fn();
  await act(async () => cruce.salir(['a', 'b', 'c'], vaciar));
  // Solo las filas que llenan la pantalla, y sin animar todavía.
  expect(copia()).toEqual(['a', 'b']);
  expect(cruce.cruzando).toBe(false);

  await act(async () => {
    expect(cruce.entrar()).toBe(true);
  });
  expect(cruce.cruzando).toBe(true);

  await act(async () => {
    jest.advanceTimersByTime(2000);
  });
  expect(copia()).toEqual([]);
  expect(vaciar).not.toHaveBeenCalled();
});

test('si la respuesta tarda, la lista anterior se quita para mostrar la carga', async () => {
  const vaciar = jest.fn();
  await act(async () => cruce.salir(['a'], vaciar));
  await act(async () => {
    jest.advanceTimersByTime(1900);
  });
  expect(vaciar).toHaveBeenCalledTimes(1);
  // Ya no hay cambio en espera: la respuesta entra como una carga normal.
  expect(cruce.entrar()).toBe(false);
});

test('un refresco sin cambio de categoría no anima nada', async () => {
  await act(async () => {
    expect(cruce.entrar()).toBe(false);
  });
  expect(cruce.cruzando).toBe(false);
  expect(copia()).toEqual([]);
});
