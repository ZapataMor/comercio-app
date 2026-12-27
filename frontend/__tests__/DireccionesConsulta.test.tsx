import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { SelectorDireccionConsulta, useDireccionesConsulta } from '../src/components/PiezasConsulta';
import { getClienteDirecciones } from '../src/api';

const mockEditar = jest.fn();
jest.mock('@react-navigation/native', () => ({ useFocusEffect: (e: () => void) => require('react').useEffect(e, [e]) }));
jest.mock('../src/components/EditarDireccion', () => (props: any) => {
  mockEditar(props);
  return null;
});
jest.mock('../src/components/mascota/CargaMascota', () => () => null);
jest.mock('../src/api', () => ({ getClienteDirecciones: jest.fn() }));

const casa = { id: 1, nombre: 'Casa', direccion: 'Calle 1', barrio: 'Centro', es_principal: true, lat: 11.3, lng: -72.2 };
const trabajo = { ...casa, id: 2, nombre: 'Trabajo', direccion: 'Calle 2', es_principal: false };
const antigua = { ...casa, id: 3, nombre: 'Antigua', es_principal: false, lat: null, lng: null };

let elegida: number | null;
let pantalla: ReactTestRenderer.ReactTestRenderer;
function Prueba() {
  const entrega = useDireccionesConsulta('token');
  elegida = entrega.direccionId;
  return <SelectorDireccionConsulta {...entrega} />;
}
const lectura = getClienteDirecciones as jest.Mock;
async function abrir() {
  await act(async () => { pantalla = ReactTestRenderer.create(<Prueba />); });
}
const textos = () => pantalla.root.findAllByType(Text).map(t => [t.props.children].flat().join(''));
async function tocar(texto: string) {
  let nodo: any = pantalla.root.findAllByType(Text).find(t => [t.props.children].flat().join('') === texto);
  while (!nodo.props.onPress) nodo = nodo.parent;
  await act(async () => { nodo.props.onPress(); });
}

beforeEach(() => jest.clearAllMocks());
afterEach(async () => { await act(async () => pantalla.unmount()); });

test('muestra las direcciones guardadas, elige la principal y deja cambiarla', async () => {
  lectura.mockResolvedValue([trabajo, casa]);
  await abrir();
  expect(textos()).toEqual(expect.arrayContaining(['Casa', 'Trabajo', 'Agregar otra dirección']));
  expect(elegida).toBe(1);
  await tocar('Trabajo');
  expect(elegida).toBe(2);
});

test('sin direcciones, se agrega ahí mismo y queda elegida', async () => {
  lectura.mockResolvedValue([]);
  await abrir();
  expect(elegida).toBeNull();
  await tocar('Agrega tu dirección');
  const props = mockEditar.mock.calls.at(-1)[0];
  expect(props.direccion).toBeNull();
  await act(async () => { props.onGuardada(casa); });
  expect(textos()).toContain('Casa');
  expect(elegida).toBe(1);
});

test('una dirección sin punto en el mapa también sale y se completa al tocarla', async () => {
  lectura.mockResolvedValue([antigua]);
  await abrir();
  expect(elegida).toBeNull();
  await tocar('Antigua');
  const props = mockEditar.mock.calls.at(-1)[0];
  expect(props.direccion).toEqual(antigua);
  await act(async () => { props.onGuardada({ ...antigua, lat: 11.3, lng: -72.2 }); });
  expect(elegida).toBe(3);
});

test('si la carga falla no dice que faltan direcciones: deja intentar de nuevo', async () => {
  lectura.mockRejectedValueOnce(new Error('red')).mockResolvedValue([casa]);
  await abrir();
  expect(textos()).not.toContain('Agrega tu dirección');
  await tocar('No pudimos cargar tus direcciones. Intentar de nuevo');
  expect(elegida).toBe(1);
});
