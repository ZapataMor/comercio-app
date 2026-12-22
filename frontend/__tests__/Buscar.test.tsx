/**
 * Pantalla Buscar: la flecha vuelve, los filtros cambian lo que se pide y los
 * resultados salen en lista (negocios en tarjetas y productos en cuadrícula).
 * @format
 */

import React from 'react';
import { Text, View } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { buscarProductos, getCategoriasCatalogo, getNegocios, NegocioLista, ProductoConNegocio } from '../src/api';
import MenuDesplegable, { CapaMenus, OpcionesUnaSola } from '../src/components/MenuDesplegable';
import { RADIO_FOTO_HALLADA, TarjetaNegocio } from '../src/components/ResultadosBusqueda';
import VistaPreviaProducto from '../src/components/VistaPreviaProducto';
import * as VueloPortada from '../src/components/VueloPortada';
import BuscarScreen from '../src/screens/BuscarScreen';

// Objeto fijo, como en la app: si cambiara en cada render, la pantalla recargaría sin parar.
const mockSesion = { auth: { token: 't', user: { id: 7, name: 'Ana María', roles: ['usuario'] } } };
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../src/AuthContext', () => ({ useAuth: () => mockSesion }));
// El menú solo aplica lo elegido con la navegación lista.
jest.mock('../src/RootNavigation', () => ({
  ...jest.requireActual('../src/RootNavigation'),
  navigationRef: { isReady: () => true },
}));
// Sin navegador no hay foco: la pantalla se toma como enfocada al montarse.
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (callback: () => void) => { require('react').useEffect(callback, [callback]); },
}));

jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getNegocios: jest.fn(),
  // Tocar una tienda adelanta su catálogo.
  getCatalogo: jest.fn(() => new Promise(() => {})),
  buscarProductos: jest.fn(),
  getTiposNegocio: jest.fn(async () => []),
  getCategoriasCatalogo: jest.fn(async () => []),
  // La vista previa pide lo que falta del producto; aquí se queda con lo de la búsqueda.
  getVistaProducto: jest.fn(() => new Promise(() => {})),
}));
jest.mock('../src/useTarifaDomicilio', () => ({ useTarifaDomicilio: () => 4000 }));

// Sin navegador no hay foco: la prueba dispara el refresco cuando le conviene.
let mockRefrescar = () => {};
jest.mock('../src/usePolling', () => ({
  ...jest.requireActual('../src/usePolling'),
  useEnVivo: jest.fn(),
  REFRESCO_NEGOCIOS: 5000,
  usePolling: (cargar: () => void) => {
    mockRefrescar = cargar;
  },
}));

const mockNegocios = getNegocios as jest.Mock;
const mockProductos = buscarProductos as jest.Mock;
const mockCategorias = getCategoriasCatalogo as jest.Mock;

/** Filtros que la pantalla manda sin tocar ningún botón. */
const SIN_FILTROS = { abierto: false, categoriaCatalogoId: null, porNombre: false };

function negocio(id: number, nombre: string, abierto = true): NegocioLista {
  return {
    id,
    nombre,
    descripcion: null,
    categoria: 'Restaurante',
    categorias: ['Restaurante'],
    direccion: null,
    productos: 3,
    abierto,
    tiempo_preparacion: 20,
  };
}

function producto(id: number, nombre: string, negocioNombre: string): ProductoConNegocio {
  return {
    id,
    nombre,
    descripcion: null,
    precio: 15000,
    unidad_medida: 'unidad',
    disponible: true,
    categoria: null,
    negocio: { id: 90, nombre: negocioNombre, abierto: true },
  };
}

const pagina = (negocios: NegocioLista[]) => ({ negocios, pagina: 1, ultimaPagina: 1 });

/** Un poco más que la espera de la búsqueda. */
async function esperar(ms = 420) {
  await act(async () => {
    await new Promise<void>(listo => setTimeout(() => listo(), ms));
  });
}

let desmontar = () => {};

async function montar(seccion: 'productos' | 'servicios' = 'productos', filtroId?: number) {
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => () => {}) };
  let raiz: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(
      <CapaMenus>
        <BuscarScreen navigation={navigation as any} route={{ key: 'b', name: 'Buscar', params: { seccion, filtroId } } as any} />
      </CapaMenus>,
    );
  });
  desmontar = () => act(() => raiz.unmount());
  await esperar();
  const textos = () =>
    raiz.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));
  // Los botones de filtro también dicen «Negocios» y «Productos»: un título
  // de sección suma una vez más.
  const veces = (texto: string) => textos().filter(t => t === texto).length;
  const buscar = async (texto: string) => {
    await act(async () => {
      raiz.root.findByProps({ placeholder: 'Busca negocios o productos' }).props.onChangeText(texto);
    });
    await esperar();
  };
  const tocar = async (etiqueta: string) => {
    await act(async () => {
      raiz.root.findAll(n => n.props.accessibilityLabel === etiqueta && !!n.props.onPress)[0].props.onPress();
    });
  };
  /**
   * Abre la píldora de la categoría y elige una de la lista. La animación de la
   * lista (la píldora que baja y el menú que se recoge) se prueba en
   * MenuDesplegable: aquí se aplica lo elegido directamente.
   */
  const elegirCategoria = async (titulo: string) => {
    const ancla = raiz.root.findByType(MenuDesplegable).findByType(View).instance;
    ancla.measureInWindow = (cb: (...n: number[]) => void) => cb(20, 300, 120, 42);
    const pildora = raiz.root.findAll(
      n => String(n.props.accessibilityLabel).startsWith('Categoría:') && !!n.props.onPress,
    )[0];
    await act(async () => {
      pildora.props.onPress();
    });
    const lista = raiz.root.findByType(OpcionesUnaSola);
    const opcion = lista.props.opciones.find((o: { titulo: string }) => o.titulo === titulo);
    expect(opcion).toBeDefined();
    await act(async () => {
      lista.props.onElegir(opcion.valor);
    });
    await esperar();
  };
  return { navigation, textos, veces, buscar, tocar, elegirCategoria, raiz: raiz! };
}

async function refrescar() {
  await act(async () => {
    mockRefrescar();
  });
}

beforeEach(() => {
  mockNegocios.mockReset();
  mockProductos.mockReset();
  mockProductos.mockResolvedValue([]);
  mockCategorias.mockResolvedValue([]);
});

afterEach(() => {
  desmontar();
});

test('el refresco mantiene los resultados de la búsqueda', async () => {
  mockNegocios.mockResolvedValue(pagina([negocio(1, 'El Rincón')]));
  mockProductos.mockResolvedValue([producto(5, 'Empanada', 'El Rincón')]);
  const { textos, buscar } = await montar();
  await buscar('empa');

  mockProductos.mockResolvedValue([
    { ...producto(5, 'Empanada', 'El Rincón'), negocio: { id: 90, nombre: 'El Rincón', abierto: false } },
  ]);
  await refrescar();

  expect(textos()).toEqual(expect.arrayContaining(['Empanada', 'El Rincón · Cerrado']));
});

test('un producto abre su vista previa en un modal y un negocio, su catálogo entero', async () => {
  mockNegocios.mockResolvedValue(pagina([negocio(1, 'El Arrocero')]));
  mockProductos.mockResolvedValue([producto(5, 'Arroz chino', 'El Rincón'), producto(6, 'Arroz con coco', 'El Rincón')]);
  const { navigation, buscar, tocar, veces, raiz } = await montar();
  await buscar('arro');

  // Títulos con su cantidad; los productos van de a dos por fila.
  expect(veces('2')).toBe(1);
  await tocar('Arroz chino, $15.000');
  // El modal se abre sobre la búsqueda: no se navega a ninguna parte.
  expect(navigation.navigate).not.toHaveBeenCalled();
  const previa = raiz.root.findByType(VistaPreviaProducto);
  expect(previa.props.producto).toEqual(expect.objectContaining({ id: 5, nombre: 'Arroz chino' }));

  // Desde el modal, a la tienda con el producto resaltado; el modal se cierra.
  await act(async () => previa.props.onIrATienda({ id: 90, nombre: 'El Rincón' }, 5));
  expect(navigation.navigate).toHaveBeenLastCalledWith('Negocio', { id: 90, nombre: 'El Rincón', productoId: 5, seccion: 'productos' });
  expect(raiz.root.findAllByType(VistaPreviaProducto)).toHaveLength(0);

  await act(async () => {
    raiz.root.findByType(TarjetaNegocio).props.onPress({ medir: () => {}, aspecto: null, opacidad: 1 });
  });
  // Con lo que ya se sabe de la tienda, para que su cabecera salga completa.
  expect(navigation.navigate).toHaveBeenLastCalledWith('Negocio', expect.objectContaining({
    id: 1, nombre: 'El Arrocero', seccion: 'productos', previa: expect.objectContaining({ id: 1, nombre: 'El Arrocero', activo: true }),
  }));
});

test('la foto de un negocio hallado sale volando desde su tarjeta, con sus medidas', async () => {
  const volar = jest.spyOn(VueloPortada, 'volarPortada').mockImplementation(({ abrir }) => abrir(true));
  mockNegocios.mockResolvedValue(pagina([{ ...negocio(1, 'El Arrocero'), imagen: '/storage/a.webp' }]));
  const { navigation, buscar, raiz } = await montar();
  await buscar('arro');
  const foto = { medir: () => {}, aspecto: 1.5, opacidad: 1 };
  await act(async () => {
    raiz.root.findByType(TarjetaNegocio).props.onPress(foto);
  });
  expect(volar).toHaveBeenCalledWith(expect.objectContaining({
    id: 1, uri: expect.stringContaining('/storage/a.webp'), foto, radio: RADIO_FOTO_HALLADA, remedir: true,
  }));
  expect(navigation.navigate).toHaveBeenLastCalledWith('Negocio', expect.objectContaining({ id: 1, vuelo: true }));
  volar.mockRestore();
});

test('la búsqueda encuentra negocios por su nombre, sin importar las tildes', async () => {
  mockNegocios.mockResolvedValue(pagina([negocio(1, 'El Rincón Paisa')]));
  const { buscar, textos, veces } = await montar();

  await buscar('rincon');

  expect(textos()).toContain('El Rincón Paisa');
  expect(veces('Negocios')).toBe(2);
  expect(veces('Productos')).toBe(1);
});

test('un negocio que solo vende lo buscado sale en Productos, no en Negocios', async () => {
  mockNegocios.mockResolvedValue(pagina([negocio(1, 'El Rincón Paisa')]));
  mockProductos.mockResolvedValue([producto(5, 'Bandeja paisa', 'El Rincón Paisa')]);
  const { buscar, textos, veces } = await montar();

  await buscar('bandeja');

  expect(textos()).toEqual(expect.arrayContaining(['Bandeja paisa', '$15.000', 'El Rincón Paisa']));
  expect(veces('Productos')).toBe(2);
  expect(veces('Negocios')).toBe(1);
});

test('sin resultados lo dice y sugiere qué hacer', async () => {
  mockNegocios.mockResolvedValue(pagina([]));
  const { buscar, textos } = await montar();

  await buscar('zzz');

  expect(textos()).toEqual(
    expect.arrayContaining(['No encontramos "zzz"', 'Prueba con otro nombre o producto.']),
  );
});

test('una búsqueda vieja que responde tarde no pisa la nueva', async () => {
  mockNegocios.mockResolvedValue(pagina([]));
  const { buscar, textos } = await montar();

  let responderVieja: (valor: unknown) => void = () => {};
  mockNegocios.mockReturnValueOnce(new Promise(resolver => (responderVieja = resolver)));
  await buscar('pollo');

  mockNegocios.mockResolvedValue(pagina([negocio(2, 'Pizza Nostra')]));
  await buscar('pizza');
  await act(async () => {
    responderVieja(pagina([negocio(3, 'Pollo Express')]));
  });
  await esperar();

  expect(textos()).toContain('Pizza Nostra');
  expect(textos()).not.toContain('Pollo Express');
});

test('el refresco conserva la consulta aplicada mientras se escribe otra búsqueda', async () => {
  mockNegocios.mockResolvedValue(pagina([negocio(1, 'Panadería')]));
  const pantalla = await montar();
  await pantalla.buscar('pan');
  mockProductos.mockClear();
  await act(async () => {
    pantalla.raiz.root.findByProps({ placeholder: 'Busca negocios o productos' }).props.onChangeText('pan con');
  });
  await refrescar();
  expect(mockProductos).toHaveBeenLastCalledWith('t', 'pan', null, false, SIN_FILTROS);
});



test('«Negocios» busca solo por el nombre del negocio y no pide productos', async () => {
  mockNegocios.mockResolvedValue(pagina([negocio(1, 'Barbería Juancho')]));
  const pantalla = await montar();
  await pantalla.tocar('Negocios: Solo negocios con ese nombre o parecido');
  await esperar();
  mockProductos.mockClear();
  await act(async () => {
    pantalla.raiz.root.findByProps({ placeholder: 'Busca negocios por su nombre' }).props.onChangeText('barberia');
  });
  await esperar();

  expect(mockNegocios).toHaveBeenLastCalledWith('t', 'barberia', 1, null, 'productos', { ...SIN_FILTROS, porNombre: true });
  expect(mockProductos).not.toHaveBeenCalled();
  expect(pantalla.textos()).toContain('Barbería Juancho');
});

test('«Productos» lista solo productos, también sin escribir', async () => {
  mockNegocios.mockResolvedValue(pagina([negocio(1, 'El Rincón')]));
  mockProductos.mockResolvedValue([producto(5, 'Bandeja paisa', 'El Rincón')]);
  const pantalla = await montar();
  mockNegocios.mockClear();
  await pantalla.tocar('Productos: Solo productos');
  await esperar();

  expect(mockProductos).toHaveBeenLastCalledWith('t', '', null, true, SIN_FILTROS);
  expect(mockNegocios).not.toHaveBeenCalled();
  expect(pantalla.textos()).toContain('Bandeja paisa');
  expect(pantalla.textos()).not.toContain('Abiertos ahora');
});

test('«Abierto ahora» y una categoría se mandan a la búsqueda', async () => {
  mockNegocios.mockResolvedValue(pagina([negocio(1, 'El Rincón')]));
  mockCategorias.mockResolvedValue([{ id: 4, nombre: 'Comidas rápidas' }]);
  const pantalla = await montar();
  await pantalla.tocar('Solo abiertos: Solo los negocios abiertos ahora');
  await esperar();
  expect(mockNegocios).toHaveBeenLastCalledWith('t', undefined, 1, null, 'productos', { ...SIN_FILTROS, abierto: true });

  await pantalla.elegirCategoria('Comidas rápidas');
  const filtros = { ...SIN_FILTROS, abierto: true, categoriaCatalogoId: 4 };
  expect(mockNegocios).toHaveBeenLastCalledWith('t', undefined, 1, null, 'productos', filtros);
  // Con una categoría también salen sus productos.
  expect(mockProductos).toHaveBeenLastCalledWith('t', '', null, false, filtros);

  // «Abiertos y cerrados» vuelve a mostrarlos todos.
  await pantalla.tocar('Abiertos y cerrados');
  await esperar();
  expect(mockNegocios).toHaveBeenLastCalledWith('t', undefined, 1, null, 'productos', { ...filtros, abierto: false });
});

test('la píldora de la categoría dice la elegida; sin ninguna, «Todas»', async () => {
  mockNegocios.mockResolvedValue(pagina([negocio(1, 'El Rincón')]));
  mockCategorias.mockResolvedValue([{ id: 4, nombre: 'Comidas rápidas' }, { id: 9, nombre: 'Bebidas' }]);
  const pantalla = await montar();
  const pildora = (nombre: string) => pantalla.raiz.root.findAll(n => n.props.accessibilityLabel === `Categoría: ${nombre}`);
  expect(pildora('Todas').length).toBeGreaterThan(0);

  await pantalla.elegirCategoria('Bebidas');
  // La lista empieza por «Todas» y marca la que estaba puesta.
  const lista = pantalla.raiz.root.findByType(OpcionesUnaSola);
  expect(lista.props.opciones.map((o: { titulo: string }) => o.titulo)).toEqual(['Todas', 'Comidas rápidas', 'Bebidas']);
  expect(lista.props.elegida).toBeNull();
  expect(mockNegocios).toHaveBeenLastCalledWith('t', undefined, 1, null, 'productos', { ...SIN_FILTROS, categoriaCatalogoId: 9 });
  expect(pildora('Bebidas').length).toBeGreaterThan(0);
});

test('sin resultados con filtros ofrece quitarlos', async () => {
  mockNegocios.mockResolvedValue(pagina([]));
  const pantalla = await montar();
  await pantalla.tocar('Solo abiertos: Solo los negocios abiertos ahora');
  await esperar();

  expect(pantalla.textos()).toEqual(expect.arrayContaining(['No hay negocios abiertos ahora', 'Quitar filtros']));
});

test('sin escribir ni filtrar muestra una pista y no pide nada', async () => {
  mockCategorias.mockResolvedValue([{ id: 4, nombre: 'Comidas rápidas' }]);
  const { textos, tocar, navigation } = await montar();

  expect(mockNegocios).not.toHaveBeenCalled();
  expect(mockProductos).not.toHaveBeenCalled();
  expect(textos()).toEqual(
    expect.arrayContaining(['¿Qué buscas?', 'Buscar', 'Todo', 'Negocios', 'Productos', 'Mostrar', 'Solo abiertos', 'Abiertos y cerrados', 'Categorías', 'Todas']),
  );

  await tocar('Volver');
  expect(navigation.goBack).toHaveBeenCalled();
});

test('llega con la categoría que estaba elegida en Explorar', async () => {
  mockNegocios.mockResolvedValue(pagina([negocio(1, 'El Rincón')]));
  await montar('productos', 4);
  expect(mockNegocios).toHaveBeenLastCalledWith('t', undefined, 1, null, 'productos', { ...SIN_FILTROS, categoriaCatalogoId: 4 });
});

test('en Servicios lista todos los negocios hallados, también por un servicio', async () => {
  mockNegocios.mockResolvedValue(pagina([{ ...negocio(1, 'Salón Bella'), coincide_nombre: false }]));
  const pantalla = await montar('servicios');
  await act(async () => {
    pantalla.raiz.root.findByProps({ placeholder: 'Busca negocios o servicios' }).props.onChangeText('corte');
  });
  await esperar();

  expect(mockNegocios).toHaveBeenLastCalledWith('t', 'corte', 1, null, 'servicios', SIN_FILTROS);
  expect(pantalla.textos()).toContain('Salón Bella');
});

test('un servicio de «Servicios más pedidos» llega ya escrito y se busca de una', async () => {
  mockNegocios.mockResolvedValue(pagina([negocio(1, 'Plomería Don Ramón')]));
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => () => {}) };
  let raiz: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(
      <BuscarScreen
        navigation={navigation as any}
        route={{ key: 'b', name: 'Buscar', params: { seccion: 'servicios', consulta: 'plomeria' } } as any}
      />,
    );
  });
  desmontar = () => act(() => raiz.unmount());
  await esperar(50);
  expect(mockNegocios).toHaveBeenCalledWith('t', 'plomeria', 1, null, 'servicios', expect.anything());
  expect(raiz!.root.findByProps({ placeholder: 'Busca negocios o servicios' }).props.value).toBe('plomeria');
});
