/**
 * El detalle de una propiedad abre con lo que ya sabía su tarjeta y se
 * completa (contacto y mapa) cuando responde el servidor.
 * @format
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { getPropiedad, PropiedadLista } from '../src/api';
import { MapaVitrina } from '../src/components/Mapa';
import { previaPropiedad } from '../src/propiedades';
import PropiedadScreen from '../src/screens/PropiedadScreen';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../src/AuthContext', () => ({ useAuth: () => ({ auth: { token: 't', user: { id: 7 } } }) }));
jest.mock('../src/Toast', () => ({ useToast: () => ({ exito: jest.fn(), error: jest.fn(), info: jest.fn() }) }));
jest.mock('../src/api', () => ({ ...jest.requireActual('../src/api'), getPropiedad: jest.fn() }));
jest.mock('../src/usePolling', () => ({ ...jest.requireActual('../src/usePolling'), useEnVivo: jest.fn(), usePolling: jest.fn() }));

const lista: PropiedadLista = {
  id: 4, tipo: 'venta', titulo: 'Casa esquinera', precio: 200_000_000, negociable: true, direccion: 'Calle 1 # 2-3',
  barrio: 'Centro', habitaciones: 3, banos: 2, area_m2: 120, capacidad: null, foto: null, publicada_at: null,
  lat: 11.38, lng: -72.24, descripcion: 'Con patio y garaje.', estrato: 3, caracteristicas: ['Patio'], condiciones: null,
  galeria: [], disponible: true, es_mia: false,
};
const completa = { ...lista, contacto_nombre: 'Ana', contacto_telefono: '3001234567', actualizada_at: null };

let raiz: ReactTestRenderer.ReactTestRenderer;
const montar = (previa = previaPropiedad(lista)) => act(async () => {
  raiz = ReactTestRenderer.create(
    <PropiedadScreen {...({ navigation: { navigate: jest.fn() }, route: { params: { id: 4, titulo: 'Casa esquinera', previa } } } as any)} />,
  );
});
const textos = () => raiz.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));

afterEach(() => act(() => raiz?.unmount()));

test('sale completa mientras responde el servidor; después llegan el contacto y el mapa', async () => {
  let llega: (p: object) => void = () => {};
  (getPropiedad as jest.Mock).mockReturnValueOnce(new Promise(r => { llega = r; }));
  await montar();
  expect(textos()).toEqual(expect.arrayContaining(['Casa esquinera', 'Con patio y garaje.', 'Patio', 'Estrato', 'Escribir por WhatsApp']));
  expect(textos()).not.toContain('Publicado por');
  expect(raiz.root.findAllByType(MapaVitrina)).toHaveLength(0);

  await act(async () => llega(completa));
  expect(textos()).toEqual(expect.arrayContaining(['Publicado por', 'Ana', '3001234567']));
  expect(raiz.root.findAllByType(MapaVitrina)).toHaveLength(1);
});

test('si ya no está publicada, no se queda con lo de la tarjeta', async () => {
  (getPropiedad as jest.Mock).mockRejectedValueOnce(new Error('Esta propiedad ya no está publicada.'));
  await montar();
  expect(textos()).toEqual(['Esta propiedad ya no está publicada.', 'Reintentar']);
});

test('con un servidor anterior abre con el resumen de la tarjeta y su foto', async () => {
  const falta = { descripcion: undefined, estrato: undefined, caracteristicas: undefined, condiciones: undefined, galeria: undefined };
  let llega: (p: object) => void = () => {};
  (getPropiedad as jest.Mock).mockReturnValueOnce(new Promise(r => { llega = r; }));
  const previa = previaPropiedad({ ...lista, ...falta, foto: '/storage/casa.webp' });
  expect(previa.galeria).toEqual(['/storage/casa.webp']);
  await montar(previa);
  expect(textos()).toEqual(expect.arrayContaining(['Casa esquinera', 'Cargando la descripción…']));

  await act(async () => llega(completa));
  expect(textos()).toContain('Con patio y garaje.');
});
