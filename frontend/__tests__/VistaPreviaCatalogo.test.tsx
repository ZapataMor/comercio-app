/**
 * Empleos, Transporte y Actividades: por ahora solo la vista, con ejemplos y pestañas
 * que filtran lo que se ve.
 * @format
 */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import ExplorarActividades from '../src/components/ExplorarActividades';
import ExplorarEmpleos from '../src/components/ExplorarEmpleos';
import ExplorarTransporte from '../src/components/ExplorarTransporte';

async function montar(elemento: React.ReactElement) {
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(elemento);
  });
  return raiz;
}

const tarjetas = (raiz: ReactTestRenderer.ReactTestRenderer) =>
  raiz.root
    .findAll(
      n =>
        typeof n.type === 'string' &&
        n.props.accessible &&
        typeof n.props.accessibilityLabel === 'string',
    )
    .map(n => n.props.accessibilityLabel as string);

const tocarPestana = (
  raiz: ReactTestRenderer.ReactTestRenderer,
  texto: string,
) =>
  act(() => {
    raiz.root
      .find(
        n =>
          typeof n.type !== 'string' &&
          n.props.accessibilityRole === 'tab' &&
          !!n.props.onPress &&
          n.findAll(t => t.props.children === texto).length > 0,
      )
      .props.onPress();
  });

test('Empleos muestra ofertas de ejemplo y filtra por jornada', async () => {
  const raiz = await montar(<ExplorarEmpleos />);
  expect(
    raiz.root.findAll(n => n.props.children === 'Ofertas laborales').length,
  ).toBeGreaterThan(0);
  expect(
    raiz.root.findAll(n => n.props.children === 'Muy pronto').length,
  ).toBeGreaterThan(0);
  const todas = tarjetas(raiz).length;
  expect(todas).toBeGreaterThan(2);

  tocarPestana(raiz, 'Por días');
  const porDias = tarjetas(raiz);
  expect(porDias.length).toBeLessThan(todas);
  expect(porDias.every(t => t.includes('Por días'))).toBe(true);

  tocarPestana(raiz, 'Todas');
  expect(tarjetas(raiz).length).toBe(todas);
  act(() => raiz.unmount());
});

test('Transporte muestra servicios de ejemplo y filtra por tipo', async () => {
  const raiz = await montar(<ExplorarTransporte />);
  tocarPestana(raiz, 'Intermunicipal');
  const rutas = tarjetas(raiz);
  expect(rutas.length).toBeGreaterThan(0);
  expect(rutas.every(t => t.includes('Intermunicipal'))).toBe(true);
  act(() => raiz.unmount());
});

test('Actividades muestra planes de ejemplo y filtra por tipo', async () => {
  const raiz = await montar(<ExplorarActividades />);
  expect(raiz.root.findAll(n => n.props.children === 'Muy pronto').length).toBeGreaterThan(0);
  tocarPestana(raiz, 'Baile');
  const baile = tarjetas(raiz);
  expect(baile.length).toBeGreaterThan(0);
  expect(baile.every(t => t.includes('Baile'))).toBe(true);
  act(() => raiz.unmount());
});
