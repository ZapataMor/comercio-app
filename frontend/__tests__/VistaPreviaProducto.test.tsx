/**
 * Vista previa de un producto de la búsqueda, en un modal como la ficha de la
 * tienda: solo para mirar (foto, precio, tiempo, domicilio, descripción,
 * ingredientes sin poder elegirlos y quién lo vende). No agrega al carrito:
 * «Pedir en esta tienda» abre el catálogo con el producto resaltado.
 * @format
 */

import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { getVistaProducto, NegocioVistaPrevia, Producto, ProductoConNegocio } from '../src/api';
import FotoViajera, { cubrir } from '../src/components/FotoViajera';
import VistaPreviaProducto from '../src/components/VistaPreviaProducto';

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

async function montar(hallado: ProductoConNegocio) {
  const onCerrar = jest.fn();
  const onIrATienda = jest.fn();
  let raiz: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(<VistaPreviaProducto producto={hallado} onCerrar={onCerrar} onIrATienda={onIrATienda} />);
  });
  desmontar = () => act(() => raiz.unmount());
  const textos = () => raiz!.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));
  const tocar = async (texto: string) => {
    const nodo = raiz!.root.findAll(
      n => !!n.props.onPress && n.findAllByType(Text).some(t => [t.props.children].flat(Infinity).join('') === texto),
    )[0];
    await act(async () => nodo.props.onPress());
  };
  return { onCerrar, onIrATienda, textos, tocar, raiz: raiz! };
}

const hallado = (p: Producto, negocio: ProductoConNegocio['negocio'] = { id: 90, nombre: 'El Rincón', abierto: true }) =>
  ({ ...p, negocio }) as ProductoConNegocio;

test('un plato: foto, precio, tiempo, domicilio, descripción, ingredientes y quién lo vende', async () => {
  const plato = producto(8, 'Hamburguesa doble', {
    precio: 22000,
    unidad_medida: 'porcion',
    precio_formateado: '$22.000 / porción',
    descripcion: 'Doble carne con queso.',
    minutos_preparacion: 20,
    atributos: ['Pan', 'Carne', 'Queso'],
    extras: [{ nombre: 'Tocineta', precio: 3000 }],
    categoria: { id: 3, nombre: 'Platos' } as Producto['categoria'],
    tipo_producto: { id: 1, nombre: 'Comida', slug: 'comida', atributo_label: 'Ingredientes' },
  });
  mockVista.mockResolvedValue({ producto: plato, negocio: tienda, relacionados: [] });
  const { textos } = await montar(hallado(plato));

  expect(mockVista).toHaveBeenCalledWith('t', 8);
  expect(textos()).toEqual(
    expect.arrayContaining([
      'Platos',
      'Hamburguesa doble',
      '$22.000',
      '/ porción',
      '~20 min',
      'Preparación',
      '$4.000',
      'Domicilio',
      'Descripción',
      'Doble carne con queso.',
      'Ingredientes',
      'Queso',
      'Lo vende',
      'El Rincón',
      'Restaurante · Centro',
      'Abierto ahora',
      'Pedir en esta tienda',
    ]),
  );
  // Solo para mirar: ni agregar, ni quitar ingredientes, ni extras.
  expect(textos().some(t => /Agregar|Personalízalo|Puedes agregarle|Tocineta/.test(t))).toBe(false);
});

test('«Pedir en esta tienda» y tocar la tienda abren su catálogo con el producto', async () => {
  mockVista.mockResolvedValue({ producto: producto(5, 'Arroz chino'), negocio: tienda, relacionados: [] });
  const { onIrATienda, tocar, raiz } = await montar(hallado(producto(5, 'Arroz chino')));

  await tocar('Pedir en esta tienda');
  expect(onIrATienda).toHaveBeenLastCalledWith({ id: 90, nombre: 'El Rincón' }, 5);

  onIrATienda.mockClear();
  await act(async () => raiz.root.findAll(n => n.props.accessibilityLabel === 'Ver la tienda El Rincón' && !!n.props.onPress)[0].props.onPress());
  expect(onIrATienda).toHaveBeenLastCalledWith({ id: 90, nombre: 'El Rincón' }, 5);
});

test('una tienda sin domicilios se recoge; cerrada dice cuándo abre', async () => {
  let responder: (v: unknown) => void = () => {};
  mockVista.mockReturnValue(new Promise(r => (responder = r)));
  const arroz = producto(5, 'Arroz chino');
  const { textos } = await montar(hallado(arroz, { id: 90, nombre: 'El Rincón', abierto: false, estado_texto: 'Cerrado' }));

  // Mientras carga, lo de la búsqueda.
  expect(textos()).toEqual(expect.arrayContaining(['Arroz chino', 'El Rincón', 'Ver la tienda']));
  await act(async () => {
    responder({
      producto: arroz,
      negocio: { ...tienda, abierto: false, hace_domicilios: false, estado_texto: 'Cerrado', abre_texto: 'Abre mañana a las 7:00 a. m.' },
      relacionados: [],
    });
  });
  expect(textos()).toEqual(expect.arrayContaining(['Recoger', 'Cerrado · Abre mañana a las 7:00 a. m.']));
  expect(textos()).not.toContain('Domicilio');
});

test('si no carga lo demás, se queda con lo de la búsqueda; la X lo cierra', async () => {
  jest.useFakeTimers();
  mockVista.mockRejectedValue(new Error('Sin conexión'));
  const { textos, onCerrar, raiz } = await montar(hallado(producto(5, 'Arroz chino', { descripcion: 'Con camarones.' })));

  expect(textos()).toEqual(expect.arrayContaining(['Arroz chino', 'Con camarones.', 'Pedir en esta tienda']));
  await act(async () => raiz.root.findAll(n => n.props.accessibilityLabel === 'Cerrar' && !!n.props.onPress)[0].props.onPress());
  await act(async () => {
    jest.runAllTimers();
  });
  expect(onCerrar).toHaveBeenCalled();
  jest.useRealTimers();
});

describe('la foto viaja de la tarjeta al modal y regresa', () => {
  const tarjeta = { x: 20, y: 600, ancho: 180, alto: 180 };
  const arroz = hallado(producto(5, 'Arroz chino', { imagen: '/storage/arroz.webp' }));

  /** Monta el modal con una capa que sí se deja medir (en Jest no hay pantalla). */
  async function volar(medir: jest.Mock) {
    jest.useFakeTimers();
    mockVista.mockReturnValue(new Promise(() => {}));
    const onCerrar = jest.fn();
    const onFotoFuera = jest.fn();
    let raiz: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      raiz = ReactTestRenderer.create(
        <VistaPreviaProducto
          producto={arroz}
          foto={{ medir, aspecto: 1, opacidad: 1 }}
          onFotoFuera={onFotoFuera}
          onCerrar={onCerrar}
          onIrATienda={jest.fn()}
        />,
      );
    });
    desmontar = () => {
      act(() => raiz.unmount());
      jest.useRealTimers();
    };
    const capa = raiz!.root.findAll(n => n.props.accessibilityViewIsModal && !!n.props.onLayout)[0];
    const nodo = capa.instance ?? capa.findAll(n => !!n.instance?.measureInWindow)[0]?.instance;
    nodo.measureInWindow = (listo: (...r: number[]) => void) => listo(0, 0, 400, 800);
    const medidas = { nativeEvent: { layout: { x: 0, y: 0, width: 376, height: 700 } } };
    await act(async () => raiz.root.findAll(n => typeof n.type === 'string' && !!n.props.onLayout).forEach(n => n.props.onLayout(medidas)));
    const pasar = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
    const cerrar = () =>
      act(async () => raiz.root.findAll(n => n.props.accessibilityLabel === 'Cerrar el producto' && !!n.props.onPress)[0].props.onPress());
    return { raiz: raiz!, onCerrar, onFotoFuera, pasar, cerrar };
  }

  test('sale de donde está la tarjeta, le deja el puesto a la del modal y vuelve a medir para regresar', async () => {
    const medir = jest.fn(listo => listo(tarjeta));
    const { raiz, onCerrar, onFotoFuera, pasar, cerrar } = await volar(medir);
    const viajera = () => raiz.root.findByType(FotoViajera).props;
    expect(viajera().ruta).toMatchObject({ origen: tarjeta, destino: { x: 12, ancho: 376, alto: 282 }, tapado: 0 });
    expect(onFotoFuera).not.toHaveBeenCalled();

    await act(async () => viajera().onLista());
    expect(onFotoFuera).toHaveBeenCalledTimes(1);
    expect(viajera().visible).toBe(true);
    await pasar(3000);
    expect(viajera().visible).toBe(false);

    // La lista se movió mientras tanto: regresa a donde está ahora.
    medir.mockImplementation(listo => listo({ ...tarjeta, y: 450 }));
    await cerrar();
    expect(viajera()).toMatchObject({ visible: true, ruta: { origen: { y: 450 } } });
    expect(onCerrar).not.toHaveBeenCalled();
    await pasar(500);
    expect(onCerrar).toHaveBeenCalledTimes(1);
  });

  test('si la tarjeta ya no está, abre y cierra con el fundido', async () => {
    const { raiz, onCerrar, onFotoFuera, pasar, cerrar } = await volar(jest.fn());
    await pasar(400);
    expect(raiz.root.findAllByType(FotoViajera)).toHaveLength(0);
    expect(onFotoFuera).not.toHaveBeenCalled();
    await cerrar();
    await pasar(500);
    expect(onCerrar).toHaveBeenCalledTimes(1);
  });
});

test('la foto llena la caja sin deformarse', () => {
  expect(cubrir(1, 400, 300)).toEqual({ ancho: 400, alto: 400 });
  expect(cubrir(2, 400, 300)).toEqual({ ancho: 600, alto: 300 });
});
