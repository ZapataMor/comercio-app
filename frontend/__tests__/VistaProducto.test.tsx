/**
 * Vista previa de un producto de la búsqueda: muestra lo que ya se tenía
 * mientras carga, luego la tienda y sus otros productos; no agrega al carrito:
 * «Pedir en esta tienda» abre el catálogo con el producto resaltado.
 * @format
 */

import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { getVistaProducto, NegocioVistaPrevia, Producto } from '../src/api';
import { TarjetaProducto } from '../src/components/ResultadosBusqueda';
import VistaProductoScreen from '../src/screens/VistaProductoScreen';

const mockSesion = { auth: { token: 't', user: { id: 7, name: 'Ana', roles: ['usuario'] } } };
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../src/AuthContext', () => ({ useAuth: () => mockSesion }));
// El domicilio cuesta lo mismo en toda la ciudad.
jest.mock('../src/useTarifaDomicilio', () => ({ useTarifaDomicilio: () => 4000 }));
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getVistaProducto: jest.fn(),
}));

const mockVista = getVistaProducto as jest.Mock;

function producto(id: number, nombre: string, extra: Partial<Producto> = {}): Producto {
  return {
    id,
    nombre,
    descripcion: null,
    precio: 15000,
    unidad_medida: 'unidad',
    disponible: true,
    categoria: null,
    ...extra,
  };
}

const tienda: NegocioVistaPrevia = {
  id: 90,
  nombre: 'El Rincón',
  categoria: 'Restaurante',
  barrio: 'Centro',
  imagen: null,
  abierto: true,
  hace_domicilios: true,
};

let desmontar = () => {};
afterEach(() => desmontar());

async function montar(params: object) {
  const navigation = { navigate: jest.fn(), push: jest.fn(), goBack: jest.fn() };
  let raiz: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(
      <VistaProductoScreen navigation={navigation as any} route={{ key: 'v', name: 'VistaProducto', params } as any} />,
    );
  });
  desmontar = () => act(() => raiz.unmount());
  const textos = () => raiz!.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));
  const tocar = async (texto: string) => {
    const nodo = raiz!.root.findAll(
      n => !!n.props.onPress && n.findAllByType(Text).some(t => [t.props.children].flat(Infinity).join('') === texto),
    )[0];
    await act(async () => nodo.props.onPress());
  };
  return { navigation, textos, tocar, raiz: raiz! };
}

test('muestra el producto, su tienda y otros productos de esa tienda', async () => {
  const arroz = producto(5, 'Arroz chino', {
    descripcion: 'Con camarones y cerdo.',
    atributos: ['Camarón', 'Cerdo'],
    minutos_preparacion: 20,
    categoria: { id: 3, nombre: 'Platos' } as Producto['categoria'],
  });
  mockVista.mockResolvedValue({
    producto: arroz,
    negocio: tienda,
    relacionados: [producto(6, 'Lumpias'), producto(7, 'Chop suey')],
  });
  const { textos, navigation, raiz } = await montar({ id: 5, negocio: { id: 90, nombre: 'El Rincón', abierto: true } });

  expect(mockVista).toHaveBeenCalledWith('t', 5);
  expect(textos()).toEqual(
    expect.arrayContaining([
      'Arroz chino',
      'Platos',
      'Con camarones y cerdo.',
      'Camarón',
      '~20 min',
      'Listo en',
      '$4.000',
      'Domicilio',
      'Descripción',
      'Características',
      'Restaurante · Centro · Domicilio',
      'Más de El Rincón',
      'Lumpias',
      'Chop suey',
    ]),
  );
  // No hay botón de agregar al carrito.
  expect(textos().some(t => /Agregar/.test(t))).toBe(false);

  // Otro producto de la tienda abre su propia vista previa encima.
  await act(async () => raiz.root.findAllByType(TarjetaProducto)[0].props.onPress());
  expect(navigation.push).toHaveBeenCalledWith('VistaProducto', {
    id: 6,
    negocio: tienda,
    inicial: expect.objectContaining({ nombre: 'Lumpias' }),
  });
});

test('un plato: ingredientes, lo que se le puede agregar y sus reseñas', async () => {
  const plato = producto(8, 'Hamburguesa doble', {
    precio: 22000,
    unidad_medida: 'porcion',
    precio_formateado: '$22.000 / porción',
    atributos: ['Pan', 'Carne', 'Queso'],
    ingredientes_fijos: ['Pan'],
    extras: [
      { nombre: 'Salsa de la casa', precio: 0 },
      { nombre: 'Tocineta', precio: 3000 },
    ],
    resenas: { promedio: 4.5, total: 2 },
    tipo_producto: { id: 1, nombre: 'Comida', slug: 'comida', atributo_label: 'Ingredientes' },
  });
  mockVista.mockResolvedValue({ producto: plato, negocio: { ...tienda, hace_domicilios: false }, relacionados: [] });
  const { textos, navigation, raiz } = await montar({ id: 8, negocio: { id: 90, nombre: 'El Rincón' } });

  expect(textos()).toEqual(
    expect.arrayContaining([
      '$22.000',
      '/ porción',
      'Ingredientes',
      'Queso',
      'Al pedirlo puedes quitar los que no quieras.',
      'Puedes agregarle',
      'Salsa de la casa',
      'Gratis',
      '+ $3.000',
      // La tienda no hace domicilios: se recoge.
      'Recoger',
      '4,5',
      '2 reseñas',
    ]),
  );
  expect(textos()).not.toContain('Domicilio');

  await act(async () =>
    raiz.root.findAll(n => n.props.accessibilityLabel === '4,5, 2 reseñas' && !!n.props.onPress)[0].props.onPress(),
  );
  expect(navigation.navigate).toHaveBeenCalledWith('Resenas', { negocioId: 90, productoId: 8, titulo: 'Hamburguesa doble' });
});

test('una descripción larga se recoge y se abre con «Leer más»', async () => {
  const larga = 'Una descripción muy completa del producto. '.repeat(8);
  mockVista.mockResolvedValue({ producto: producto(5, 'Arroz chino', { descripcion: larga }), negocio: tienda, relacionados: [] });
  const { textos, raiz } = await montar({ id: 5, negocio: { id: 90, nombre: 'El Rincón' } });

  const descripcion = () => raiz.root.findAllByType(Text).find(t => t.props.children === larga)!;
  expect(descripcion().props.numberOfLines).toBe(5);
  await act(async () => raiz.root.findAllByType(Text).find(t => t.props.children === 'Leer más')!.props.onPress());
  expect(descripcion().props.numberOfLines).toBeUndefined();
  expect(textos()).toContain('Leer menos');
});

test('«Pedir en esta tienda» abre el catálogo con el producto resaltado', async () => {
  mockVista.mockResolvedValue({ producto: producto(5, 'Arroz chino'), negocio: tienda, relacionados: [] });
  const { navigation, tocar, textos } = await montar({ id: 5, negocio: { id: 90, nombre: 'El Rincón' } });

  // Sin relacionados no sale la sección.
  expect(textos()).not.toContain('Más de El Rincón');
  await tocar('Pedir en esta tienda');
  expect(navigation.navigate).toHaveBeenCalledWith('Negocio', {
    id: 90,
    nombre: 'El Rincón',
    productoId: 5,
    seccion: 'productos',
  });
});

test('muestra lo que llegó de la búsqueda mientras carga, y la tienda cerrada', async () => {
  let responder: (v: unknown) => void = () => {};
  mockVista.mockReturnValue(new Promise(r => (responder = r)));
  const { textos } = await montar({
    id: 5,
    negocio: { id: 90, nombre: 'El Rincón', abierto: false, estado_texto: 'Cerrado' },
    inicial: producto(5, 'Arroz chino'),
  });

  expect(textos()).toEqual(expect.arrayContaining(['Arroz chino', 'Ver la tienda']));
  await act(async () => {
    responder({
      producto: producto(5, 'Arroz chino'),
      negocio: { ...tienda, abierto: false, estado_texto: 'Cerrado', abre_texto: 'Abre mañana a las 7:00 a. m.' },
      relacionados: [],
    });
  });
  expect(textos()).toContain('Cerrado · Abre mañana a las 7:00 a. m.');
});

test('si no carga, lo dice y deja reintentar', async () => {
  mockVista.mockRejectedValueOnce(new Error('Sin conexión'));
  const { textos, tocar } = await montar({ id: 5, negocio: { id: 90, nombre: 'El Rincón' } });
  expect(textos()).toContain('No pudimos cargar esto');

  mockVista.mockResolvedValue({ producto: producto(5, 'Arroz chino'), negocio: tienda, relacionados: [] });
  await tocar('Intentar de nuevo');
  expect(textos()).toContain('Arroz chino');
});
