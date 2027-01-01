/**
 * El negocio pone en un servicio cuánto dura la cita y, aparte, en cuánto
 * entrega el trabajo (un tejido: 3 días), sin límite.
 * @format
 */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import CatalogoServicios from '../src/components/CatalogoServicios';
import { getServicios, guardarServicio } from '../src/api';

jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getServicios: jest.fn(),
  guardarServicio: jest.fn(async (_t, _n, datos) => ({ id: 1, ...datos })),
}));
jest.mock('../src/useLectura', () => ({ useLectura: (fn: () => void) => jest.requireActual('react').useEffect(fn, [fn]) }));
jest.mock('../src/usePolling', () => ({ temasDelNegocio: () => [], useEnVivo: () => {} }));
jest.mock('../src/Toast', () => ({ useToast: () => ({ exito: jest.fn(), error: jest.fn() }) }));
jest.mock('../src/components/Confirmacion', () => ({ useConfirmar: () => jest.fn() }));
jest.mock('../src/components/SeccionesServicio', () => () => null);
jest.mock('../src/components/SelectorImagen', () => () => null);

const servicio = { id: 1, nombre: 'Mochila tejida', descripcion: 'A mano', disponible: true, duracion_minutos: 30, entrega_minutos: 4320, precio: 90000, permite_citas: true, galeria: [], secciones: [] };
let r: ReactTestRenderer.ReactTestRenderer;
const con = (label: string) => r.root.find(n => n.props.accessibilityLabel === label && (n.props.onPress || n.props.onChangeText));
const textos = () => r.root.findAllByType(Text).map(n => [n.props.children].flat(9).join('')).join('\n');
const pulsar = (texto: string) => act(async () => {
  let n = r.root.findAllByType(Text).filter(x => [x.props.children].flat().join('') === texto).pop()!.parent!;
  while (!n.props.onPress) n = n.parent!;
  await n.props.onPress();
});

beforeEach(async () => {
  jest.clearAllMocks();
  (getServicios as jest.Mock).mockResolvedValue([servicio]);
  await act(async () => { r = ReactTestRenderer.create(<CatalogoServicios token="t" negocioId={2} />); });
  await act(async () => con('Editar Mochila tejida').props.onPress());
});
afterEach(async () => { await act(async () => r.unmount()); });

test('muestra la entrega guardada y la cambia de unidad', async () => {
  expect(textos()).toContain('Listo en unos 3 días · Cita de 30 min');
  expect(con('Tiempo de entrega').props.value).toBe('3');
  await act(async () => con('Tiempo de entrega').props.onChangeText('8'));
  await act(async () => con('Unidad de tiempo de entrega: días').props.onPress());
  await pulsar('Meses');
  await pulsar('Guardar servicio');
  expect(guardarServicio).toHaveBeenCalledWith('t', 2, expect.objectContaining({ duracion_minutos: 30, entrega_minutos: 8 * 43200 }), 1, []);
});

test('vacía, el trabajo termina en la misma cita', async () => {
  await act(async () => con('Tiempo de entrega').props.onChangeText(''));
  await pulsar('Guardar servicio');
  expect(guardarServicio).toHaveBeenCalledWith('t', 2, expect.objectContaining({ entrega_minutos: null }), 1, []);
});

test('no guarda una entrega de cero ni una cita de un día', async () => {
  await act(async () => con('Tiempo de entrega').props.onChangeText('0'));
  await pulsar('Guardar servicio');
  expect(textos()).toContain('Escribe en cuánto entregas el trabajo');
  await act(async () => con('Tiempo de entrega').props.onChangeText('3'));
  await act(async () => con('Duración de la cita').props.onChangeText('1440'));
  await pulsar('Guardar servicio');
  expect(textos()).toContain('ponlo en el tiempo de entrega');
  expect(guardarServicio).not.toHaveBeenCalled();
});
