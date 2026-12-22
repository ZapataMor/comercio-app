/**
 * El nombre sube a la barra en una píldora cuando el título se esconde, y al
 * tocarla se vuelve arriba.
 * @format
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { PildoraTitulo, useTituloEnBarra } from '../src/components/TituloEnBarra';

const setOptions = jest.fn();
const irArriba = jest.fn();
const alDesplazar = jest.fn();
let gancho: ReturnType<typeof useTituloEnBarra>;

function Pantalla() {
  gancho = useTituloEnBarra({ setOptions } as any, {
    titulo: 'Farma Express', fuente: 'fondo', altoBarra: 80, inicioHoja: 300, irArriba, alDesplazar,
  });
  return null;
}

let raiz: ReactTestRenderer.ReactTestRenderer;
let barra: ReactTestRenderer.ReactTestRenderer;
/** Desplaza y dibuja otra vez: en las pruebas los valores se leen al dibujar. */
async function bajarHasta(y: number) {
  await act(async () => { (gancho.onScroll as any)({ nativeEvent: { contentOffset: { y } } }); });
  await act(async () => raiz.update(<Pantalla />));
  const { headerTitle } = setOptions.mock.calls[setOptions.mock.calls.length - 1][0];
  await act(async () => { barra = ReactTestRenderer.create(headerTitle()); });
}
const avance = () => barra.root.findByType(PildoraTitulo).props.avance.value;
const textos = () => barra.root.findAllByType(Text).map(t => t.props.children);

beforeEach(async () => {
  jest.clearAllMocks();
  await act(async () => { raiz = ReactTestRenderer.create(<Pantalla />); });
});
afterEach(() => act(() => { raiz.unmount(); barra.unmount(); }));

// El título va de 350 a 380 en la pantalla y la barra tapa hasta 80: se esconde del todo en 300.
const medirTitulo = () => act(async () => gancho.onLayoutTitulo({ nativeEvent: { layout: { x: 0, y: 50, width: 200, height: 30 } } } as any));

test('sale solo cuando la barra tapa el título, siguiendo el desplazamiento', async () => {
  await medirTitulo();
  await bajarHasta(250);
  expect(textos()).toEqual([]);
  await bajarHasta(281);
  expect(avance()).toBeCloseTo(0.5);
  await bajarHasta(300);
  expect(avance()).toBe(1);
  expect(textos()).toEqual(['Farma Express']);
  expect(alDesplazar).toHaveBeenLastCalledWith(300);
});

test('sin medir el título no aparece', async () => {
  await bajarHasta(2000);
  expect(textos()).toEqual([]);
});

test('al tocarla vuelve arriba', async () => {
  await medirTitulo();
  await bajarHasta(600);
  act(() => barra.root.findAll(n => n.props.accessibilityLabel === 'Farma Express, volver arriba')[0].props.onPress());
  expect(irArriba).toHaveBeenCalledTimes(1);
});
