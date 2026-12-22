/**
 * La tienda abierta se refresca sola: se recupera si la primera carga falló y,
 * ya cargada, solo pregunta su estado en vez de pedir todo el catálogo.
 * @format
 */

import React from 'react';
import { FlatList, Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { getCatalogo, getEstadoNegocio, getRecetasPreferidas, imagenTarjetaUrl, imagenUrl, Negocio, Producto, registrarVisita } from '../src/api';
import Icon from '../src/components/Icon';
import { ICONO_TIENDA } from '../src/components/VueloPortada';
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

let refrescar: () => void;
let mockAlCambiarCatalogo: () => void;
jest.mock('../src/usePolling', () => ({
  ...jest.requireActual('../src/usePolling'),
  useEnVivo: (_filtro: unknown, cargar: () => void) => {
    mockAlCambiarCatalogo = cargar;
  },
  REFRESCO_NEGOCIOS: 5000,
  usePolling: (cargar: () => void) => {
    refrescar = cargar;
  },
}));

const mockCatalogo = getCatalogo as jest.Mock;
const mockEstado = getEstadoNegocio as jest.Mock;
const mockRecetas = getRecetasPreferidas as jest.Mock;

const negocio = { id: 3, nombre: 'Asadero', categorias: [], activo: true, horario_hoy: null } as unknown as Negocio;
const productos = [{ id: 1, nombre: 'Pollo asado', precio: 20000, categoria: null }] as unknown as Producto[];

let raiz: ReactTestRenderer.ReactTestRenderer;

async function montar(seccion: 'productos' | 'servicios' = 'productos', extra: object = {}) {
  const props = { navigation: { navigate: jest.fn() }, route: { params: { id: 3, nombre: 'Asadero', seccion, ...extra } } };
  await act(async () => {
    raiz = ReactTestRenderer.create(<NegocioScreen {...(props as any)} />);
  });
}

async function tick() {
  await act(async () => {
    refrescar();
  });
}

const textos = () => raiz.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));

beforeEach(() => jest.clearAllMocks());

afterEach(() => {
  if (raiz) act(() => raiz.unmount());
});

test('las tarjetas prefieren la miniatura y admiten fotos anteriores o ausentes', () => {
  const imagen = '/storage/productos/ejemplo.jpg';
  const imagen_tarjeta = '/storage/miniaturas/productos/ejemplo.jpg.webp';
  expect(imagenTarjetaUrl({ imagen, imagen_tarjeta })).toBe(imagenUrl(imagen_tarjeta));
  expect(imagenTarjetaUrl({ imagen })).toBe(imagenUrl(imagen));
  expect(imagenTarjetaUrl(null)).toBeUndefined();
});

test('desde Explorar sale con los datos de la tienda mientras llega el catálogo', async () => {
  const previa = { ...negocio, categorias: ['Restaurante'], horario_hoy: 'Hoy de 8:00 a. m. a 5:00 p. m.', direccion: 'Calle 13', descripcion: 'Pollo asado al carbón.', tiempo_preparacion: 20 };
  let llega: (r: object) => void = () => {};
  mockCatalogo.mockReturnValueOnce(new Promise(r => { llega = r; }));
  await montar('productos', { previa });
  expect(textos()).toEqual(expect.arrayContaining(['Asadero', 'Restaurante', '~20 min', '$3.000', 'Hoy de 8:00 a. m. a 5:00 p. m.', 'Pollo asado al carbón.']));
  // Aún no se sabe si tiene productos: no se dice que está vacía.
  expect(textos()).not.toContain('Este negocio no tiene productos disponibles.');
  const lista = raiz.root.findByType(FlatList).instance;

  await act(async () => llega({ negocio: { ...negocio, ...previa }, productos, secciones: [] }));
  expect(textos()).toContain('Pollo asado');
  // Es la misma vista: no se cambia una por otra.
  expect(raiz.root.findByType(FlatList).instance).toBe(lista);
});

test('si el catálogo falla, lo de la tarjeta no se queda y el refresco lo pide todo', async () => {
  mockCatalogo.mockRejectedValueOnce(new Error('Sin conexión'));
  await montar('productos', { previa: negocio });
  expect(textos()).toContain('Sin conexión');
  mockCatalogo.mockResolvedValueOnce({ negocio, productos, secciones: [] });
  await tick();
  expect(textos()).toContain('Pollo asado');
});

test('si la primera carga falla, el refresco la reintenta y la pantalla se recupera', async () => {
  mockCatalogo.mockRejectedValueOnce(new Error('No se pudo conectar con el servidor.'));
  await montar();
  expect(textos()).toContain('No se pudo conectar con el servidor.');

  mockCatalogo.mockRejectedValueOnce(new Error('No se pudo conectar con el servidor.'));
  await tick();
  expect(textos()).toContain('No se pudo conectar con el servidor.');
  expect(mockEstado).not.toHaveBeenCalled();

  mockCatalogo.mockResolvedValueOnce({ negocio, productos });
  await tick();

  expect(textos()).not.toContain('No se pudo conectar con el servidor.');
  expect(textos()).toContain('Pollo asado');
  // Las recomendaciones también se habían perdido con la primera carga.
  expect(mockRecetas).toHaveBeenCalledTimes(2);
});

test('ya cargada, solo pregunta el estado y conserva los productos', async () => {
  mockCatalogo.mockResolvedValue({ negocio, productos });
  await montar();
  expect(mockCatalogo).toHaveBeenCalledTimes(1);

  mockEstado.mockResolvedValueOnce({ activo: false, horario_hoy: 'Hoy no abre' });
  await tick();

  expect(mockCatalogo).toHaveBeenCalledTimes(1);
  expect(mockEstado).toHaveBeenCalledWith('t', 3);
  expect(textos()).toContain('Cerrado');
  expect(textos()).toContain('Hoy no abre');
  expect(textos()).toContain('Pollo asado');
  // Entrar a la tienda cuenta una visita; los refrescos no suman otra.
  expect(registrarVisita).toHaveBeenCalledTimes(1);
  expect(registrarVisita).toHaveBeenCalledWith('t', 3);
});

test('si el estado falla, lo que se ve no cambia', async () => {
  mockCatalogo.mockResolvedValue({ negocio, productos });
  await montar();

  mockEstado.mockRejectedValueOnce(new Error('x'));
  await tick();

  expect(textos()).toContain('Abierto');
  expect(textos()).toContain('Pollo asado');
});

test('durante el almuerzo muestra el estado actualizado y conserva el catálogo', async () => {
  mockCatalogo.mockResolvedValue({ negocio, productos });
  await montar();
  mockEstado.mockResolvedValueOnce({ activo: false, estado_texto: 'Almorzando', horario_hoy: 'Almuerzo de 12:00 a 13:00' });
  await tick();
  expect(textos()).toContain('Almorzando');
  expect(textos()).not.toContain('Cerrado');
  expect(textos()).toContain('Pollo asado');
});

test('una tienda sin foto tiene su portada desde que abre, con la imagen por defecto', async () => {
  const portadas = () => raiz.root.findAllByType(Icon).filter(i => i.props.name === ICONO_TIENDA.nombre && i.props.size === ICONO_TIENDA.ficha);
  let llega: (r: object) => void = () => {};
  mockCatalogo.mockReturnValueOnce(new Promise(r => { llega = r; }));
  await montar();
  expect(portadas()).toHaveLength(1);
  await act(async () => llega({ negocio, productos, servicios: [] }));
  expect(textos()).toContain('Pollo asado');
  expect(portadas()).toHaveLength(1);
});

test('desde Servicios muestra solo servicios con su descripción', async () => {
  mockCatalogo.mockResolvedValueOnce({ negocio, productos, servicios: [{ id: 8, nombre: 'Instalación de internet', descripcion: 'Instalación y soporte técnico a domicilio.' }] });
  await montar('servicios');
  expect(textos()).toEqual(expect.arrayContaining(['Instalación de internet', 'Instalación y soporte técnico a domicilio.']));
  expect(textos()).not.toContain('Pollo asado');
  expect(mockRecetas).not.toHaveBeenCalled();
});

test('desde Productos no muestra los servicios de una tienda mixta', async () => {
  mockCatalogo.mockResolvedValueOnce({ negocio, productos, servicios: [{ id: 8, nombre: 'Instalación de internet', descripcion: 'Soporte técnico' }] });
  await montar();
  expect(textos()).toContain('Pollo asado');
  expect(textos()).not.toContain('Instalación de internet');
});

test('al bajar en Servicios solo pide la página que sigue y no repite tarjetas', async () => {
  const servicio = { id: 8, nombre: 'Instalación', descripcion: 'Descripción', precio: null, duracion_minutos: 30 };
  const primera = { negocio, productos: [], servicios: [servicio], paginacion: { pagina: 1, ultima_pagina: 2 } };
  mockCatalogo.mockResolvedValueOnce(primera).mockResolvedValueOnce({
    ...primera, servicios: [servicio, { ...servicio, id: 9, nombre: 'Reparación' }], paginacion: { pagina: 2, ultima_pagina: 2 },
  });
  await montar('servicios');
  expect(mockCatalogo).toHaveBeenCalledWith('t', 3, expect.objectContaining({ seccion: 'servicios', paginas: 1 }));
  const bajar = () => act(async () => { raiz.root.findByType(FlatList).props.onEndReached(); });
  await bajar();
  await bajar();
  expect(mockCatalogo).toHaveBeenCalledTimes(2);
  expect(mockCatalogo).toHaveBeenLastCalledWith('t', 3, { seccion: 'servicios', pagina: 2 });
  expect(textos().filter(t => t === 'Instalación')).toHaveLength(1);
  expect(textos()).toContain('Reparación');
});

test('agrupa los avisos que llegan mientras se abre la tienda y aplica el precio nuevo', async () => {
  let terminar!: () => void;
  mockCatalogo.mockImplementationOnce(() => new Promise(resolve => {
    terminar = () => resolve({ negocio, productos });
  })).mockResolvedValueOnce({ negocio, productos: [{ ...productos[0], precio: 18000 }] });
  await montar();
  await act(async () => {
    mockAlCambiarCatalogo();
    mockAlCambiarCatalogo();
  });
  expect(mockCatalogo).toHaveBeenCalledTimes(1);
  await act(async () => { terminar(); });
  expect(mockCatalogo).toHaveBeenCalledTimes(2);
  expect(textos()).toContain('$18.000');
  expect(textos()).not.toContain('$20.000');
});

test('en vivo: si el negocio cambia un precio, el catálogo se actualiza sin salir', async () => {
  mockCatalogo.mockResolvedValue({ negocio, productos });
  await montar();
  expect(textos()).toContain('$20.000');

  mockCatalogo.mockResolvedValueOnce({ negocio, productos: [{ ...productos[0], precio: 18000 }] });
  await act(async () => {
    mockAlCambiarCatalogo();
  });

  expect(mockCatalogo).toHaveBeenCalledTimes(2);
  expect(textos()).toContain('$18.000');
  expect(textos()).not.toContain('$20.000');
});

test('desde una sección de servicios lleva la pantalla hasta el servicio y lo señala', async () => {
  jest.useFakeTimers();
  const bajar = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
  const servicios = [1, 2, 3, 4, 5].map(id => ({ id, nombre: `Servicio ${id}`, descripcion: 'x', precio: null, duracion_minutos: 30 }));
  mockCatalogo.mockResolvedValue({ negocio, productos: [], servicios, paginacion: null, secciones: null });
  await montar('servicios', { servicioId: 5 });
  expect(textos().filter(t => t === 'Lo buscaste')).toHaveLength(1);
  act(() => { jest.advanceTimersByTime(400); });
  // De a dos por fila: el quinto está en la tercera.
  expect(bajar).toHaveBeenCalledWith(expect.objectContaining({ index: 2 }));
  bajar.mockRestore();
  jest.useRealTimers();
});
