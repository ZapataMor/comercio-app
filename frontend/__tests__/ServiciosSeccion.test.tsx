/**
 * La lista de una sección de servicios: muestra los que ofrecen los negocios
 * (no los negocios) y al tocar uno abre esa tienda ya en ese servicio.
 * @format
 */

import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { getServiciosDeSeccion } from '../src/api';
import ServiciosSeccionScreen from '../src/screens/ServiciosSeccionScreen';

const mockSesion = { auth: null };
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../src/AuthContext', () => ({ useAuth: () => mockSesion }));
jest.mock('../src/usePolling', () => ({ ...jest.requireActual('../src/usePolling'), usePolling: () => {} }));
jest.mock('../src/api', () => ({ ...jest.requireActual('../src/api'), getServiciosDeSeccion: jest.fn() }));

const mockServicios = getServiciosDeSeccion as jest.Mock;
const aires = {
  id: 31, nombre: 'Arreglo de aires', descripcion: 'x', precio: 80000, duracion_minutos: 60, imagen: null,
  negocio: { id: 9, nombre: 'Electric Carlos', barrio: null, abierto: false, estado_texto: 'Cerrado' },
};

let raiz: ReactTestRenderer.ReactTestRenderer;
async function montar() {
  const navigation = { navigate: jest.fn() };
  const route = { key: 's', name: 'ServiciosSeccion', params: { id: 1, nombre: 'Técnico de aires', buscar: 'aire' } };
  await act(async () => {
    raiz = ReactTestRenderer.create(<ServiciosSeccionScreen navigation={navigation as any} route={route as any} />);
  });
  const textos = () => raiz.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));
  return { navigation, textos };
}
afterEach(() => act(() => raiz.unmount()));

test('muestra el servicio con el negocio que lo ofrece y al tocarlo abre la tienda en él', async () => {
  mockServicios.mockResolvedValue({ servicios: [aires], ultimaPagina: 1, total: 1 });
  const { navigation, textos } = await montar();
  expect(mockServicios).toHaveBeenCalledWith('', 1, 1);
  expect(textos()).toEqual(expect.arrayContaining(['Técnico de aires', 'Arreglo de aires', '$80.000', 'Electric Carlos', 'Cerrado']));
  act(() => {
    raiz.root.findAll(n => n.props.accessibilityLabel === 'Arreglo de aires, $80.000, de Electric Carlos' && !!n.props.onPress)[0].props.onPress();
  });
  expect(navigation.navigate).toHaveBeenLastCalledWith('Negocio', { id: 9, nombre: 'Electric Carlos', seccion: 'servicios', servicioId: 31 });
});

test('una sección vacía lo dice y deja buscar en los negocios', async () => {
  mockServicios.mockResolvedValue({ servicios: [], ultimaPagina: 1, total: 0 });
  const { navigation, textos } = await montar();
  expect(textos()).toContain('Aún no hay servicios en esta sección');
  act(() => raiz.root.findAllByType(TouchableOpacity).find(b => b.findAllByType(Text).some(t => t.props.children === 'Buscar en los negocios'))!.props.onPress());
  expect(navigation.navigate).toHaveBeenLastCalledWith('Buscar', { seccion: 'servicios', consulta: 'aire' });
});
