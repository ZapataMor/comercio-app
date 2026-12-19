/**
 * «Más servicios»: los servicios generales de la ciudad por grupo; tocar uno
 * abre los que ofrecen los negocios en esa sección.
 * @format
 */

import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import MasServiciosScreen from '../src/screens/MasServiciosScreen';

const mockSesion = { auth: null };
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../src/AuthContext', () => ({ useAuth: () => mockSesion }));
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getServiciosGenerales: jest.fn(async () => ({
    destacados: [],
    grupos: [
      { clave: 'hogar', nombre: 'Hogar y reparaciones', servicios: [{ id: 3, nombre: 'Electricistas', icono: 'rayo', buscar: 'electricista' }] },
      { clave: 'vehiculos', nombre: 'Carros, motos y bicicletas', servicios: [
        { id: 4, nombre: 'Latonería y pintura', icono: 'carro', buscar: 'latoneria' },
        // Un ícono que esta versión no conoce no rompe la lista.
        { id: 5, nombre: 'Arreglo de bicicletas', icono: 'cohete', buscar: 'bicicleta' },
      ] },
    ],
  })),
}));

test('lista los servicios por grupo y al tocar uno abre su sección', async () => {
  const navigation = { navigate: jest.fn() };
  let raiz: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(
      <MasServiciosScreen navigation={navigation as any} route={{ key: 'm', name: 'MasServicios' } as any} />,
    );
  });
  const textos = raiz!.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));
  expect(textos).toEqual(
    expect.arrayContaining(['Hogar y reparaciones', 'Electricistas', 'Carros, motos y bicicletas', 'Latonería y pintura', 'Arreglo de bicicletas']),
  );

  await act(async () => {
    raiz!.root.findAll(n => n.props.accessibilityLabel === 'Latonería y pintura' && !!n.props.onPress)[0].props.onPress();
  });
  expect(navigation.navigate).toHaveBeenLastCalledWith('ServiciosSeccion', { id: 4, nombre: 'Latonería y pintura', buscar: 'latoneria' });
  act(() => raiz!.unmount());
});
