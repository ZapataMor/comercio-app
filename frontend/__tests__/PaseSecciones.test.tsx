/**
 * El paso entre catálogos: la vista nueva entra por el lado de su botón; las
 * últimas visitadas quedan guardadas, ocultas y sin refrescar.
 * @format
 */

import { NavigationContext, useFocusEffect } from '@react-navigation/native';
import React, { useCallback } from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import PaseSecciones, { alLlegar, pasarA, rielEn } from '../src/components/PaseSecciones';

const ORDEN = ['productos', 'servicios', 'propiedades', 'empleos'] as const;
type Seccion = (typeof ORDEN)[number];

const en = (valor: Seccion) => rielEn<Seccion>(valor);
const visibles = (riel: ReturnType<typeof en>) => riel.capas.filter(c => !c.guardada).map(c => [c.valor, c.lugar]);

test('el botón de la derecha entra por la derecha y el de la izquierda por la izquierda', () => {
  expect(pasarA(en('productos'), 'servicios', ORDEN).lugar).toBe(1);
  expect(pasarA(en('propiedades'), 'servicios', ORDEN).lugar).toBe(-1);
  // Aunque haya botones en medio, queda justo al lado: no se ven vistas vacías.
  expect(pasarA(en('productos'), 'empleos', ORDEN).lugar).toBe(1);
});

test('al volver a mitad de camino regresa a la misma vista', () => {
  const ida = pasarA(en('productos'), 'servicios', ORDEN);
  const vuelta = pasarA(ida, 'productos', ORDEN);
  expect(vuelta.lugar).toBe(0);
  expect(vuelta.capas).toEqual(ida.capas);
});

test('otro toque a mitad de camino no deja dos vistas en el mismo lugar', () => {
  const riel = pasarA(pasarA(en('productos'), 'propiedades', ORDEN), 'servicios', ORDEN);
  expect(riel.lugar).toBe(0);
  expect(visibles(riel)).toEqual([['propiedades', 1], ['servicios', 0]]);
});

test('una guardada entra por el lado de su botón, no por donde salió', () => {
  // Productos salió hacia la izquierda de Servicios y quedó guardada.
  const enEmpleos = alLlegar(pasarA(alLlegar(pasarA(en('servicios'), 'productos', ORDEN)), 'empleos', ORDEN));
  const riel = pasarA(enEmpleos, 'servicios', ORDEN);
  expect(riel.lugar).toBe(enEmpleos.lugar - 1);
  expect(visibles(riel)).toEqual(expect.arrayContaining([['empleos', enEmpleos.lugar], ['servicios', enEmpleos.lugar - 1]]));
  expect(visibles(riel)).toHaveLength(2);
});

test('quedan guardadas solo las últimas visitadas', () => {
  const riel = ORDEN.slice(1).reduce((r, valor) => alLlegar(pasarA(r, valor, ORDEN)), en('productos'));
  expect(riel.capas.map(c => c.valor)).toEqual(['servicios', 'propiedades', 'empleos']);
  expect(visibles(riel)).toEqual([['empleos', 3]]);
});

test('al llegar, la que salió sigue montada pero sin foco; al volver lo recupera', async () => {
  const focos: string[] = [];
  function Vista({ valor }: { valor: Seccion }) {
    useFocusEffect(
      useCallback(() => {
        focos.push(`entra ${valor}`);
        return () => focos.push(`sale ${valor}`) as unknown as void;
      }, [valor]),
    );
    return <Text>{valor}</Text>;
  }
  const navegacion = { isFocused: () => true, addListener: () => () => {} } as any;
  const pintar = (valor: Seccion) => <Vista valor={valor} />;
  const pase = (activa: Seccion) => (
    <NavigationContext.Provider value={navegacion}>
      <PaseSecciones activa={activa} orden={ORDEN} pintar={pintar} />
    </NavigationContext.Provider>
  );
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(pase('productos'));
  });
  const ir = (activa: Seccion) =>
    act(async () => {
      raiz.update(pase(activa));
      await new Promise<void>(listo => setTimeout(() => listo(), 700));
    });
  const montadas = () => raiz.root.findAllByType(Text).map(t => t.props.children);

  await ir('servicios');
  expect(montadas()).toEqual(['productos', 'servicios']);
  expect([...focos].sort()).toEqual(['entra productos', 'entra servicios', 'sale productos']);

  focos.length = 0;
  await ir('productos');
  expect(montadas()).toEqual(['productos', 'servicios']);
  expect([...focos].sort()).toEqual(['entra productos', 'sale servicios']);
  act(() => raiz.unmount());
});
