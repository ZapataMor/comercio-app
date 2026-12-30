import React from 'react';
import { Text, TextInput } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { buscarEnMapa } from '../src/api';
import BuscadorMapa from '../src/components/BuscadorMapa';
import SelectorUbicacion from '../src/components/SelectorUbicacion';
import { ThemeProvider } from '../src/theme';

const mockIrA = jest.fn();
const mockMapa: { onMover?: (p: unknown) => void; onArrastrar?: () => void } = {};
jest.mock('../src/api', () => ({ ...jest.requireActual('../src/api'), buscarEnMapa: jest.fn(), getCentroBarrio: jest.fn().mockResolvedValue(null) }));
jest.mock('../src/ubicacion', () => ({
  ...jest.requireActual('../src/ubicacion'),
  permisoUbicacion: jest.fn().mockResolvedValue('denegado'),
  pedirPermisoUbicacion: jest.fn().mockResolvedValue(false),
}));
jest.mock('../src/Toast', () => ({ useToast: () => ({ error: jest.fn(), exito: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../src/components/Mapa', () => {
  const { forwardRef, useImperativeHandle } = jest.requireActual('react');
  return {
    MAICAO: { centro: { lat: 11.38, lng: -72.24 }, zoom: 12 },
    ZOOM: { ciudad: 12, zona: 14, barrio: 15, cuadra: 16, puerta: 16.5 },
    vistaDe: (centro: unknown, zoom: number) => ({ centro, zoom }),
    MapaVitrina: forwardRef((props: any, ref: unknown) => {
      Object.assign(mockMapa, props);
      useImperativeHandle(ref, () => ({ irA: mockIrA }));
      return null;
    }),
    PinEntrega: () => null,
    PinNegocio: () => null,
  };
});

const CASA = { nombre: 'Calle 15 # 10-20', detalle: 'Maicao', icono: 'ubicacion', lat: 11.3801, lng: -72.2377, direccion: true, aproximado: false };
const CALLE = { ...CASA, nombre: 'Calle 15', aproximado: true };

let arbol: renderer.ReactTestRenderer;
const montar = async (nodo: React.ReactElement) => {
  await act(async () => {
    arbol = renderer.create(<ThemeProvider>{nodo}</ThemeProvider>);
  });
};
const pasa = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const escribir = async (texto: string) => {
  act(() => arbol.root.findByType(TextInput).props.onChangeText(texto));
  await pasa(400);
};
const tocar = (etiqueta: string) =>
  act(async () => arbol.root.findAll(n => n.props.accessibilityLabel === etiqueta && !!n.props.onPress)[0].props.onPress());
const textos = () => JSON.stringify(arbol.toJSON());

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => {
  act(() => arbol.unmount());
  jest.useRealTimers();
});

test('una tienda con varias sucursales: salen todas y se pueden ver juntas en el mapa', async () => {
  const ara = (detalle: string, lat: number) => ({ nombre: 'Tiendas Ara', detalle, icono: 'carrito', lat, lng: -72.24, ciudad: 'Maicao', fuera: false });
  const aras = [ara('Calle 12 # 13-58', 11.377), ara('Calle 8 # 8-27', 11.374)];
  (buscarEnMapa as jest.Mock).mockResolvedValue([...aras, { ...ara('Riohacha', 11.54), ciudad: 'Riohacha', fuera: true }]);
  const elegir = jest.fn();
  await montar(<BuscadorMapa onElegir={elegir} />);
  await escribir('ara');
  await tocar('Tiendas Ara, Calle 8 # 8-27');
  expect(elegir).toHaveBeenLastCalledWith(aras[1], aras, false);
  // La dirección dice cuál de las dos es.
  expect(arbol.root.findByType(TextInput).props.value).toBe('Tiendas Ara, Calle 8 # 8-27');
  await escribir('aras');
  const filas = arbol.root.findAll(n => n.props.onPress && n.findAll(h => h.type === Text && [h.props.children].flat().join('') === 'Ver las 2 en el mapa').length > 0);
  await act(async () => filas[filas.length - 1].props.onPress());
  expect(elegir).toHaveBeenLastCalledWith(aras[0], aras, true);
});

test('avisa cuando lo buscado solo está en otra ciudad', async () => {
  const corral = { nombre: 'El Corral', detalle: 'Riohacha · Cl. 15', icono: 'tienda', lat: 11.53, lng: -72.92, ciudad: 'Riohacha', fuera: true };
  (buscarEnMapa as jest.Mock).mockResolvedValue([corral, { ...corral, nombre: 'Otro Corral', lat: 11.54 }]);
  await montar(<BuscadorMapa onElegir={jest.fn()} />);
  await escribir('el corral');
  expect(arbol.root.findAll(n => n.type === Text && n.props.children === 'En tu ciudad no aparece. En otras:')).toHaveLength(1);
  // Si escribió la ciudad ya lo sabe.
  await escribir('el corral riohacha');
  expect(arbol.root.findAll(n => n.type === Text && n.props.children === 'En otra ciudad')).toHaveLength(1);
  await tocar('El Corral, Riohacha · Cl. 15');
  expect(arbol.root.findByType(TextInput).props.value).toBe('El Corral, Riohacha');
});

test('busca lo escrito cerca de lo que se mira, y al elegir cierra la lista', async () => {
  (buscarEnMapa as jest.Mock).mockResolvedValue([CASA]);
  const elegir = jest.fn();
  const cerca = { lat: 11.54, lng: -72.91 };
  await montar(<BuscadorMapa onElegir={elegir} cerca={cerca} />);
  await escribir('ca');
  expect(buscarEnMapa).not.toHaveBeenCalled();
  await escribir('calle 15 # 10-20');
  expect(buscarEnMapa).toHaveBeenCalledWith('calle 15 # 10-20', cerca);

  await tocar('Calle 15 # 10-20, Maicao');
  expect(elegir).toHaveBeenCalledWith(CASA, [], false);
  await pasa(400);
  expect(buscarEnMapa).toHaveBeenCalledTimes(1);
  expect(arbol.root.findByType(TextInput).props.value).toBe('Calle 15 # 10-20');
});

test('dice qué hacer cuando no encuentra nada o no hay internet', async () => {
  (buscarEnMapa as jest.Mock).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('red'));
  await montar(<BuscadorMapa onElegir={jest.fn()} />);
  await escribir('nada de eso');
  expect(textos()).toContain('No encontramos');
  await escribir('otra cosa');
  expect(textos()).toContain('Revisa tu internet');
});

test('el mapa abre en la dirección del formulario y pide mover el pin si solo es la calle', async () => {
  (buscarEnMapa as jest.Mock).mockResolvedValue([CASA]);
  const cambiar = jest.fn();
  await montar(<SelectorUbicacion tipo="entrega" valor={null} onCambiar={cambiar} direccion="Calle 15 #10-20" />);
  await act(async () => arbol.root.findAll(n => typeof n.props.onPress === 'function')[0].props.onPress());
  await pasa(50);
  expect(mockIrA).toHaveBeenLastCalledWith({ lat: CASA.lat, lng: CASA.lng }, 16.5);
  const guardar = () => arbol.root.findAll(n => n.props.accessibilityState?.disabled !== undefined && !!n.props.onPress)[0].props.accessibilityState.disabled;
  expect(guardar()).toBe(false);

  (buscarEnMapa as jest.Mock).mockResolvedValue([CALLE]);
  await escribir('calle 15');
  await tocar('Calle 15, Maicao');
  expect(mockIrA).toHaveBeenLastCalledWith({ lat: CALLE.lat, lng: CALLE.lng }, 16);
  expect(guardar()).toBe(true);

  // El pin buscado no se mueve con el mapa hasta tocar «Mover el pin».
  const boton = (texto: string) => arbol.root.findAll(n => !!n.props.onPress && n.findAll(h => h.props.children === texto).length > 0).pop()!;
  const arrastrar = (p: unknown) => act(() => { mockMapa.onArrastrar!(); mockMapa.onMover!(p); });
  arrastrar({ lat: 11.4, lng: -72.3 });
  expect(guardar()).toBe(true);
  await act(async () => boton('Mover el pin').props.onPress());
  arrastrar({ lat: 11.381, lng: -72.238 });
  expect(guardar()).toBe(false);
  await act(async () => boton('Guardar ubicación').props.onPress());
  await act(async () => boton('Sí, es aquí').props.onPress());
  expect(cambiar).toHaveBeenCalledWith({ lat: 11.381, lng: -72.238 });
});
