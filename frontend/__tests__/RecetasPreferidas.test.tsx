/**
 * Recetas preferidas: la tienda le recomienda al cliente lo que ya pidió varias
 * veces con los mismos ajustes, y un toque lo agrega tal cual al carrito.
 * @format
 */

import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { getCatalogo, getRecetasPreferidas, Negocio, Producto, RecetaPreferida } from '../src/api';
import NegocioScreen from '../src/screens/NegocioScreen';

jest.mock('../src/AuthContext', () => ({
  useAuth: () => ({ auth: { token: 't', user: { id: 7 } } }),
}));

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getCatalogo: jest.fn(),
  getRecetasPreferidas: jest.fn(),
  registrarVisita: jest.fn(async () => {}),
  // Las reseñas de la ficha no son parte de esto: se quedan cargando.
  getResenas: jest.fn(() => new Promise(() => {})),
}));

const mockAgregar = jest.fn((..._args: unknown[]) => true);
jest.mock('../src/CartContext', () => ({ useCart: () => ({ agregar: mockAgregar }) }));

const mockToast = { exito: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('../src/Toast', () => ({ useToast: () => mockToast }));

const mockVolar = jest.fn();
jest.mock('../src/components/FlyToCart', () => ({ useFlyToCart: () => ({ volar: mockVolar }) }));
jest.mock('../src/components/Confirmacion', () => ({ useConfirmar: () => jest.fn() }));
jest.mock('../src/useTarifaDomicilio', () => ({ useTarifaDomicilio: () => 3000 }));
jest.mock('../src/usePolling', () => ({
  ...jest.requireActual('../src/usePolling'),
  REFRESCO_NEGOCIOS: 1000,
  useEnVivo: jest.fn(),
  usePolling: jest.fn(),
}));

const mockCatalogo = getCatalogo as jest.Mock;
const mockRecetas = getRecetasPreferidas as jest.Mock;

const hamburguesa = {
  id: 1,
  nombre: 'Hamburguesa',
  precio: 15000,
  atributos: ['Pan', 'Tomate', 'Queso'],
  tipo_producto: { id: 1, nombre: 'Comida', slug: 'comida', atributo_label: 'Ingredientes' },
} as Producto;

const receta: RecetaPreferida = {
  producto: hamburguesa,
  opciones: { sin: ['Tomate'], extras: [{ nombre: 'Queso', cantidad: 2, precio: 2500 }] },
  veces: 3,
};

let raiz: ReactTestRenderer.ReactTestRenderer;

async function abrirTienda({ activo = true, recetas = [receta] } = {}) {
  mockCatalogo.mockResolvedValue({
    negocio: { id: 9, nombre: 'La Parrilla', activo } as Negocio,
    productos: [hamburguesa],
  });
  mockRecetas.mockResolvedValue(recetas);
  const props = { navigation: { navigate: jest.fn() }, route: { params: { id: 9, nombre: 'La Parrilla' } } };
  await act(async () => {
    raiz = ReactTestRenderer.create(<NegocioScreen {...(props as any)} />);
  });
}

const textos = () => raiz.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));

const tocarReceta = () =>
  act(async () => {
    raiz.root
      .find(h => typeof h.props.onPress === 'function' && h.props.accessibilityLabel === 'Agregar Hamburguesa: Sin tomate · Extras: queso x2')
      .props.onPress({ nativeEvent: { pageX: 10, pageY: 20 } });
  });

beforeEach(() => jest.clearAllMocks());

test('muestra la receta con sus ajustes y cuántas veces la ha pedido', async () => {
  await abrirTienda();

  expect(mockRecetas).toHaveBeenCalledWith('t', 9);
  expect(textos()).toContain('Tus recetas preferidas');
  expect(textos()).toContain('Sin tomate · Extras: queso x2');
  // El precio que ve incluye los dos quesos.
  expect(textos().join(' ')).toContain('$20.000 · Pedida 3 veces');
});

test('sin recetas la sección no aparece', async () => {
  await abrirTienda({ recetas: [] });

  expect(textos()).not.toContain('Tus recetas preferidas');
});

test('si las recetas no cargan, el catálogo se ve igual', async () => {
  mockCatalogo.mockResolvedValue({ negocio: { id: 9, nombre: 'La Parrilla', activo: true }, productos: [hamburguesa] });
  mockRecetas.mockRejectedValue(new Error('sin red'));
  const props = { navigation: { navigate: jest.fn() }, route: { params: { id: 9, nombre: 'La Parrilla' } } };
  await act(async () => {
    raiz = ReactTestRenderer.create(<NegocioScreen {...(props as any)} />);
  });

  expect(textos()).toContain('Hamburguesa');
  expect(textos()).not.toContain('Tus recetas preferidas');
});

test('un toque la agrega al carrito con los mismos ajustes', async () => {
  await abrirTienda();
  await tocarReceta();

  expect(mockAgregar).toHaveBeenCalledWith(9, 'La Parrilla', hamburguesa, receta.opciones, 1);
  expect(mockVolar).toHaveBeenCalledWith({ x: 10, y: 20 }, undefined);
});

test('con la tienda cerrada avisa y no agrega', async () => {
  await abrirTienda({ activo: false });
  await tocarReceta();

  expect(mockAgregar).not.toHaveBeenCalled();
  expect(mockToast.info).toHaveBeenCalledWith('La tienda está cerrada', expect.any(String));
});

const tocarEtiqueta = (etiqueta: string) =>
  act(async () => {
    raiz.root
      .findAll(h => typeof h.props.onPress === 'function' && h.props.accessibilityLabel === etiqueta)[0]
      .props.onPress({ nativeEvent: { pageX: 10, pageY: 20 } });
  });

test('tocar la foto de un producto abre su ficha', async () => {
  await abrirTienda({ recetas: [] });
  await tocarEtiqueta('Ver Hamburguesa');

  // La ficha abierta: sus ingredientes se tocan para quitarlos.
  expect(textos()).toContain('Toca uno para pedirlo sin él.');
  expect(mockAgregar).not.toHaveBeenCalled();
});

test('«Agregar» de un plato con algo que elegir abre la ficha en vez de agregarlo', async () => {
  await abrirTienda({ recetas: [] });
  await tocarEtiqueta('Agregar Hamburguesa al carrito');

  // La ficha abierta: sus ingredientes se tocan para quitarlos.
  expect(textos()).toContain('Toca uno para pedirlo sin él.');
  expect(mockAgregar).not.toHaveBeenCalled();
});

test('«Agregar» de un producto sin nada que elegir lo pone directo en el carrito', async () => {
  const gaseosa = { id: 2, nombre: 'Gaseosa', precio: 3000 } as Producto;
  mockCatalogo.mockResolvedValue({ negocio: { id: 9, nombre: 'La Parrilla', activo: true } as Negocio, productos: [gaseosa] });
  mockRecetas.mockResolvedValue([]);
  const props = { navigation: { navigate: jest.fn() }, route: { params: { id: 9, nombre: 'La Parrilla' } } };
  await act(async () => {
    raiz = ReactTestRenderer.create(<NegocioScreen {...(props as any)} />);
  });
  await tocarEtiqueta('Agregar Gaseosa al carrito');

  expect(mockAgregar).toHaveBeenCalledWith(9, 'La Parrilla', gaseosa, undefined, 1);
  // El muñequito aparece al lado de la tarjeta (se mide al lanzar).
  expect(mockVolar).toHaveBeenCalledWith({ x: 10, y: 20 }, undefined, { medirTarjeta: expect.any(Function) });
});

test('con la tienda cerrada, la tarjeta dice «Cerrado» y avisa cuándo abre', async () => {
  mockCatalogo.mockResolvedValue({
    negocio: { id: 9, nombre: 'La Parrilla', activo: false, abre_texto: 'Abre mañana a las 6:30 a. m.' } as Negocio,
    productos: [hamburguesa],
  });
  mockRecetas.mockResolvedValue([]);
  const props = { navigation: { navigate: jest.fn() }, route: { params: { id: 9, nombre: 'La Parrilla' } } };
  await act(async () => {
    raiz = ReactTestRenderer.create(<NegocioScreen {...(props as any)} />);
  });

  expect(textos()).toEqual(expect.arrayContaining(['Esta tienda está cerrada', 'Abre mañana a las 6:30 a. m.', 'Cerrado']));
  await tocarEtiqueta('Hamburguesa: cerrado');
  expect(mockAgregar).not.toHaveBeenCalled();
  expect(mockToast.info).toHaveBeenCalledWith('La tienda está cerrada', expect.stringContaining('Abre mañana a las 6:30 a. m.'));
});
