/**
 * La lista de una sección de servicios: muestra los que ofrecen los negocios
 * (no los negocios) y al tocar uno lo abre en un modal, desde donde se pide la
 * cita o se va a su tienda, ya en ese servicio.
 * @format
 */

import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { getCatalogo, getServiciosDeSeccion } from '../src/api';
import VistaPreviaServicio from '../src/components/VistaPreviaServicio';
import ServiciosSeccionScreen from '../src/screens/ServiciosSeccionScreen';

const mockSesion: { auth: any } = { auth: null };
const mockConfirmar = jest.fn();
jest.mock('../src/components/Confirmacion', () => ({ useConfirmar: () => mockConfirmar }));
jest.mock('../src/Toast', () => ({ useToast: () => ({ exito: jest.fn(), error: jest.fn(), info: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../src/AuthContext', () => ({ useAuth: () => mockSesion }));
jest.mock('../src/usePolling', () => ({ ...jest.requireActual('../src/usePolling'), usePolling: () => {} }));
jest.mock('../src/api', () => ({ ...jest.requireActual('../src/api'), getServiciosDeSeccion: jest.fn(), getCatalogo: jest.fn() }));

const mockServicios = getServiciosDeSeccion as jest.Mock;
const mockCatalogo = getCatalogo as jest.Mock;
const aires = {
  id: 31, nombre: 'Arreglo de aires', descripcion: 'x', precio: 80000, duracion_minutos: 60, imagen: null,
  negocio: { id: 9, nombre: 'Electric Carlos', barrio: null, abierto: false, estado_texto: 'Cerrado', resenas: { promedio: 4.3, total: 27 } },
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
const tocar = (etiqueta: string) =>
  act(async () => raiz.root.findAll(n => n.props.accessibilityLabel === etiqueta && !!n.props.onPress)[0].props.onPress());
/** En Jest no hay qué medir: el modal abre sin vuelo tras una espera corta. */
const aterrizar = () => act(() => new Promise<void>(listo => setTimeout(listo, 320)));
const TARJETA = 'Arreglo de aires, $80.000, de Electric Carlos';

beforeEach(() => {
  jest.clearAllMocks();
  mockSesion.auth = null;
  mockServicios.mockResolvedValue({ servicios: [aires], ultimaPagina: 1, total: 1 });
  mockCatalogo.mockResolvedValue({
    negocio: { id: 9, nombre: 'Electric Carlos', categoria: 'Electricista', barrio: 'Centro', telefono: '3001234567', activo: false, estado_texto: 'Cerrado', abre_texto: 'Abre mañana' },
    servicios: [{ ...aires, galeria: ['/storage/a.jpg', '/storage/b.jpg'], permite_citas: true }],
  });
});
afterEach(() => act(() => raiz.unmount()));

test('muestra el servicio con el negocio que lo ofrece y al tocarlo lo abre sobre la lista, con el resto de sus datos', async () => {
  const { navigation, textos } = await montar();
  expect(mockServicios).toHaveBeenCalledWith('', 1, 1);
  expect(textos()).toEqual(expect.arrayContaining(['Técnico de aires', 'Arreglo de aires', '$80.000', 'Electric Carlos', 'Cerrado']));
  await tocar(TARJETA);
  expect(navigation.navigate).not.toHaveBeenCalled();
  expect(mockCatalogo).toHaveBeenCalledWith('', 9, { seccion: 'servicios', paginas: 1, servicioId: 31 });
  // Lo que llega aparte espera a que la foto aterrice.
  expect(textos()).not.toContain('WhatsApp');
  await aterrizar();
  // La foto de la tarjeta va con él.
  expect(raiz.root.findByType(VistaPreviaServicio).props.foto).toEqual(expect.objectContaining({ medir: expect.any(Function), opacidad: 1 }));
  expect(textos()).toEqual(expect.arrayContaining(['1/2', 'Solicitar cita', 'WhatsApp', 'Lo ofrece', 'Electricista · Centro', 'Cerrado · Abre mañana']));

  await tocar('Ver la tienda Electric Carlos');
  expect(raiz.root.findAllByType(VistaPreviaServicio)).toHaveLength(0);
  expect(navigation.navigate).toHaveBeenLastCalledWith('Negocio', { id: 9, nombre: 'Electric Carlos', seccion: 'servicios', servicioId: 31 });
});

test('la cita se pide desde el modal; sin cuenta, primero hay que entrar', async () => {
  const { navigation } = await montar();
  const pedirCita = () =>
    act(async () => raiz.root.findAll(n => !!n.props.onPress && n.props.accessibilityRole === 'button' && n.findAllByType(Text).some(t => t.props.children === 'Solicitar cita')).pop()!.props.onPress());
  await tocar(TARJETA);
  await pedirCita();
  expect(mockConfirmar).toHaveBeenCalledTimes(1);
  expect(navigation.navigate).not.toHaveBeenCalled();

  mockSesion.auth = { token: 't' };
  await tocar(TARJETA);
  await pedirCita();
  expect(navigation.navigate).toHaveBeenLastCalledWith('AgendarCita', expect.objectContaining({ negocioId: 9, negocioNombre: 'Electric Carlos', servicio: expect.objectContaining({ id: 31 }) }));
});

test('debajo del precio dice de quién es y sus estrellas, y lleva a su tienda', async () => {
  const { navigation } = await montar();
  await tocar(TARJETA);
  const linea = raiz.root.findAll(n => n.props.accessibilityLabel === 'Lo ofrece Electric Carlos' && !!n.props.onPress)[0];
  expect(linea.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''))).toEqual(['Electric Carlos', '4,3', '(27)']);
  await tocar('Lo ofrece Electric Carlos');
  expect(navigation.navigate).toHaveBeenLastCalledWith('Negocio', { id: 9, nombre: 'Electric Carlos', seccion: 'servicios', servicioId: 31 });
});

test('sin conexión el modal se queda con lo que traía la tarjeta', async () => {
  mockCatalogo.mockRejectedValue(new Error('sin red'));
  const { textos } = await montar();
  await tocar(TARJETA);
  await aterrizar();
  expect(textos()).toEqual(expect.arrayContaining(['Lo ofrece', 'Solicitar cita']));
  expect(textos()).not.toContain('WhatsApp');
});

test('una sección vacía lo dice y deja buscar en los negocios', async () => {
  mockServicios.mockResolvedValue({ servicios: [], ultimaPagina: 1, total: 0 });
  const { navigation, textos } = await montar();
  expect(textos()).toContain('Aún no hay servicios en esta sección');
  act(() => raiz.root.findAllByType(TouchableOpacity).find(b => b.findAllByType(Text).some(t => t.props.children === 'Buscar en los negocios'))!.props.onPress());
  expect(navigation.navigate).toHaveBeenLastCalledWith('Buscar', { seccion: 'servicios', consulta: 'aire' });
});
