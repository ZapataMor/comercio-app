/**
 * Cabecera de la tienda: etiquetas, estado, la ficha de datos (preparación,
 * domicilio y reseñas, que se tocan) y las secciones con su cantidad.
 * @format
 */

import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { getCatalogo, Negocio, Producto } from '../src/api';
import NegocioScreen from '../src/screens/NegocioScreen';

jest.mock('../src/useTarifaDomicilio', () => ({ useTarifaDomicilio: () => 3000 }));
jest.mock('../src/AuthContext', () => ({
  useAuth: () => ({ auth: { token: 't', user: { id: 7 } } }),
}));
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getCatalogo: jest.fn(),
  getEstadoNegocio: jest.fn(),
  getRecetasPreferidas: jest.fn(async () => []),
  registrarVisita: jest.fn(async () => {}),
}));
jest.mock('../src/Toast', () => ({ useToast: () => ({ exito: jest.fn(), error: jest.fn(), info: jest.fn() }) }));
jest.mock('../src/useAgregarAlCarrito', () => ({ useAgregarAlCarrito: () => jest.fn() }));
jest.mock('../src/components/FlyToCart', () => ({ useFlyToCart: () => ({ volar: jest.fn() }) }));
jest.mock('../src/usePolling', () => ({
  ...jest.requireActual('../src/usePolling'),
  useEnVivo: jest.fn(),
  REFRESCO_NEGOCIOS: 5000,
  usePolling: jest.fn(),
}));

const mockCatalogo = getCatalogo as jest.Mock;

const base = {
  id: 3,
  nombre: 'Asadero',
  categoria: 'Restaurante',
  categorias: ['Restaurante', 'Comidas rápidas'],
  activo: true,
  estado_texto: 'Abierto',
  horario_hoy: 'Hoy de 11:00 a. m. a 10:00 p. m.',
  direccion: 'Calle 13 # 10-24',
  barrio: 'Centro',
  tiempo_preparacion: 25,
  hace_domicilios: true,
  resenas: { promedio: 4.25, total: 3 },
  descripcion: 'Pollo asado al carbón.',
} as unknown as Negocio;

const productos = [
  { id: 1, nombre: 'Pollo asado', precio: 20000, categoria: { id: 1, nombre: 'Asados' } },
  { id: 2, nombre: 'Medio pollo', precio: 11000, domicilio: false, categoria: { id: 1, nombre: 'Asados' } },
] as unknown as Producto[];

let raiz: ReactTestRenderer.ReactTestRenderer;
const navigation = { navigate: jest.fn() };

async function montar(negocio: Negocio, productoId?: number) {
  mockCatalogo.mockResolvedValue({ negocio, productos, secciones: [{ nombre: 'Asados', cantidad: 2 }] });
  await act(async () => {
    raiz = ReactTestRenderer.create(
      <NegocioScreen {...({ navigation, route: { params: { id: 3, nombre: 'Asadero', productoId } } } as any)} />,
    );
  });
}

const textos = () => raiz.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));

afterEach(() => {
  act(() => raiz.unmount());
  jest.clearAllMocks();
});

test('muestra etiquetas, estado, la ficha y las secciones con su cantidad', async () => {
  await montar(base);
  expect(textos()).toEqual(
    expect.arrayContaining([
      'Restaurante',
      'Comidas rápidas',
      'Asadero',
      'Abierto',
      '~25 min',
      'Preparación',
      '$3.000',
      'Domicilio',
      '4,3',
      '3 reseñas',
      'Hoy de 11:00 a. m. a 10:00 p. m.',
      'Sobre la tienda',
      'Pollo asado al carbón.',
      'Asados',
      '2',
      'Solo para recoger',
    ]),
  );

  await act(async () =>
    raiz.root.findAll(n => n.props.accessibilityLabel === '4,3, 3 reseñas' && !!n.props.onPress)[0].props.onPress(),
  );
  expect(navigation.navigate).toHaveBeenCalledWith('Resenas', { negocioId: 3, titulo: 'Asadero' });
});

test('sin domicilios dice que se recoge; sin reseñas, que es nueva', async () => {
  await montar({ ...base, hace_domicilios: false, resenas: { promedio: null, total: 0 } } as Negocio);
  expect(textos()).toEqual(expect.arrayContaining(['Recoger', 'Sin domicilios', 'Nueva', 'Sin reseñas']));
  expect(textos()).not.toContain('Domicilio');
});

test('el producto buscado lleva el sello «Lo buscaste»', async () => {
  await montar(base, 1);
  expect(textos()).toContain('Lo buscaste');
});
