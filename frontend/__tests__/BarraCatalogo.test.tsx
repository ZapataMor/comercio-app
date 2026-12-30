/**
 * La barra inferior de Explorar: tres catálogos a un toque y, al lado, el
 * botón «+», que abre el panel con todos. Si se elige uno de los que no
 * están en la barra, toma el tercer lugar. Solo los módulos que el
 * administrador dejó encendidos; "Mi perfil" ya no va aquí (va arriba).
 * @format
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import BarraCatalogo from '../src/components/BarraCatalogo';
import Icon from '../src/components/Icon';
import VidrioNativo from '../src/components/VidrioNativo';
import { SeccionCatalogo } from '../src/navTypes';
import { paletas } from '../src/theme';

const COLUMNAS_PANEL = 3;

let mockVidrio = false;
jest.mock('../src/components/VidrioNativo', () => ({
  ...jest.requireActual('../src/components/VidrioNativo'),
  __esModule: true,
  default: () => null,
  get vidrioNativoDisponible() { return mockVidrio; },
}));

const TODOS = { productos: true, servicios: true, propiedades: true, empleos: true, transporte: true, actividades: true };
let mockModulos: Record<string, boolean> = TODOS;
jest.mock('../src/modulos', () => ({ useModulos: () => mockModulos }));
beforeEach(() => {
  mockModulos = TODOS;
  mockVidrio = false;
});

async function montar(seccion: SeccionCatalogo, cambiar = jest.fn()) {
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(<BarraCatalogo seccion={seccion} onCambiar={cambiar} abajo={10} />);
  });
  return raiz;
}

type Raiz = ReactTestRenderer.ReactTestRenderer;
const tocables = (raiz: Raiz) => raiz.root.findAll(n => typeof n.type !== 'string' && !!n.props.onPress);
const pestanas = (raiz: Raiz) => tocables(raiz).filter(n => n.props.accessibilityRole === 'tab');
const titulos = (raiz: Raiz) => pestanas(raiz).map(p => p.props.accessibilityLabel);
const seleccionadas = (raiz: Raiz) =>
  pestanas(raiz).filter(p => p.props.accessibilityState.selected).map(p => p.props.accessibilityLabel);
const botonMas = (raiz: Raiz) =>
  tocables(raiz).find(n => n.props.accessibilityRole === 'button' && /catálogos$/.test(String(n.props.accessibilityLabel)));
/** Las casillas del panel de todos los catálogos. */
const casillas = (raiz: Raiz) =>
  tocables(raiz).filter(n => n.props.accessibilityRole === 'button' && !!n.props.accessibilityHint);

test('muestra tres catálogos a un toque con el actual seleccionado, y el «+» al lado', async () => {
  const raiz = await montar('servicios');
  expect(titulos(raiz)).toEqual(['Productos', 'Servicios', 'Propiedades']);
  expect(seleccionadas(raiz)).toEqual(['Servicios']);
  expect(botonMas(raiz)!.props.accessibilityLabel).toBe('Más catálogos');
  act(() => raiz.unmount());
});

test('adapta cada tinta al fondo y la mantiene estable en tonos intermedios', async () => {
  mockVidrio = true;
  const raiz = await montar('productos');
  const medir = (columnas: number, valores: number[]) => {
    const vidrio = raiz.root.findAllByType(VidrioNativo).find(v => v.props.zonas?.columnas === columnas)!;
    act(() => vidrio.props.onTonoFondo!(valores));
  };
  const colores = () => pestanas(raiz).map((p, i) => p.findAllByType(Icon)[i === 0 ? 1 : 0].props.color);
  const c = paletas.dia;
  medir(3, [0.04, 0.8, 0.15]);
  expect(colores()).toEqual([c.vidrioTintaClaraActiva, c.vidrioTinta, c.vidrioTintaClara]);
  medir(3, [0.2, 0.2, 0.2]);
  expect(colores()).toEqual([c.vidrioTintaClaraActiva, c.vidrioTinta, c.vidrioTintaClara]);
  medir(3, [0.9, 0.05, 0.7]);
  expect(colores()).toEqual([c.vidrioTintaActiva, c.vidrioTintaClara, c.vidrioTinta]);
  medir(1, [0.05]);
  expect(botonMas(raiz)!.findByType(Icon).props.color).toBe(c.vidrioTintaClara);
  act(() => botonMas(raiz)!.props.onPress());
  medir(3, [0.05, 0.7, 0.7, 0.05, 0.7, 0.05]);
  expect(casillas(raiz)[5].findByType(Icon).props.color).toBe(c.vidrioTintaClara);
  act(() => raiz.unmount());
});

test('tocar una pestaña pide su catálogo, también la activa: con toques seguidos manda el último', async () => {
  const cambiar = jest.fn();
  const raiz = await montar('productos', cambiar);
  const tocar = (titulo: string) =>
    act(() => pestanas(raiz).find(p => p.props.accessibilityLabel === titulo)!.props.onPress());

  tocar('Servicios');
  expect(cambiar).toHaveBeenLastCalledWith('servicios');
  // La barra aún no se entera del cambio y cree que Productos es la activa.
  tocar('Productos');
  expect(cambiar).toHaveBeenLastCalledWith('productos');
  act(() => raiz.unmount());
});

test('el «+» abre el panel con los seis catálogos; elegir uno cambia el catálogo y lo cierra', async () => {
  const cambiar = jest.fn();
  const raiz = await montar('productos', cambiar);
  const mas = botonMas(raiz)!;
  expect(mas.props.accessibilityState.expanded).toBe(false);
  expect(casillas(raiz).map(c => c.props.accessibilityLabel)).toEqual([
    'Productos',
    'Servicios',
    'Propiedades',
    'Empleos',
    'Transporte',
    'Actividades',
  ]);

  act(() => mas.props.onPress());
  expect(botonMas(raiz)!.props.accessibilityLabel).toBe('Cerrar catálogos');
  expect(botonMas(raiz)!.props.accessibilityState.expanded).toBe(true);
  expect(casillas(raiz).filter(c => c.props.accessibilityState.selected).map(c => c.props.accessibilityLabel)).toEqual([
    'Productos',
  ]);

  act(() => casillas(raiz).find(c => c.props.accessibilityLabel === 'Actividades')!.props.onPress());
  expect(cambiar).toHaveBeenLastCalledWith('actividades');
  expect(botonMas(raiz)!.props.accessibilityState.expanded).toBe(false);
  act(() => raiz.unmount());
});

test('el panel reparte los catálogos en filas fijas de tres, sin anchos calculados', async () => {
  const filas = (raiz: Raiz) => raiz.root.findAll(n => String(n.type) === 'View' && n.props.testID === 'fila-catalogos');
  const nombres = (fila: ReactTestRenderer.ReactTestInstance) =>
    fila
      .findAll(n => typeof n.type !== 'string' && !!n.props.onPress && !!n.props.accessibilityHint)
      .map(n => n.props.accessibilityLabel);
  const raiz = await montar('productos');
  expect(filas(raiz).map(nombres)).toEqual([
    ['Productos', 'Servicios', 'Propiedades'],
    ['Empleos', 'Transporte', 'Actividades'],
  ]);
  // Las casillas se reparten el ancho: una medida redondeada no puede mandar una a otra fila.
  casillas(raiz).forEach(casilla => {
    const estilo = StyleSheet.flatten(casilla.props.style({ pressed: false }));
    expect(estilo.flex).toBe(1);
    expect(estilo.width).toBeUndefined();
  });
  act(() => raiz.unmount());

  // Con cuatro, la que queda sola conserva su ancho: dos huecos completan la fila.
  mockModulos = { ...TODOS, productos: false, servicios: false };
  const cuatro = await montar('propiedades');
  expect(filas(cuatro).map(nombres)).toEqual([['Propiedades', 'Empleos', 'Transporte'], ['Actividades']]);
  expect(React.Children.toArray(filas(cuatro)[1].props.children)).toHaveLength(COLUMNAS_PANEL);
  act(() => cuatro.unmount());
});

test('elegir en el panel el catálogo que ya está activo solo cierra el panel', async () => {
  const cambiar = jest.fn();
  const raiz = await montar('servicios', cambiar);
  act(() => botonMas(raiz)!.props.onPress());
  act(() => casillas(raiz).find(c => c.props.accessibilityLabel === 'Servicios')!.props.onPress());
  expect(cambiar).not.toHaveBeenCalled();
  expect(botonMas(raiz)!.props.accessibilityState.expanded).toBe(false);
  act(() => raiz.unmount());
});

test('un catálogo que no está en la barra, al estar activo, ocupa el tercer lugar', async () => {
  const raiz = await montar('actividades');
  expect(titulos(raiz)).toEqual(['Productos', 'Servicios', 'Actividades']);
  expect(seleccionadas(raiz)).toEqual(['Actividades']);
  act(() => raiz.unmount());
});

test('"Mi perfil" ya no va en la barra de abajo', async () => {
  const raiz = await montar('productos');
  expect(raiz.root.findAll(n => n.props.accessibilityLabel === 'Mi perfil')).toHaveLength(0);
  act(() => raiz.unmount());
});

test('un módulo apagado no sale; con tres o menos encendidos van todos a un toque, sin «+»', async () => {
  mockModulos = { ...TODOS, servicios: false, propiedades: false, actividades: false };
  const raiz = await montar('transporte');
  expect(titulos(raiz)).toEqual(['Productos', 'Empleos', 'Transporte']);
  expect(botonMas(raiz)).toBeUndefined();
  expect(casillas(raiz)).toHaveLength(0);
  act(() => raiz.unmount());
});

test('sin Productos ni Servicios, los tres primeros encendidos van a un toque y el panel trae los cuatro', async () => {
  mockModulos = { ...TODOS, productos: false, servicios: false };
  const raiz = await montar('propiedades');
  expect(titulos(raiz)).toEqual(['Propiedades', 'Empleos', 'Transporte']);
  expect(casillas(raiz).map(c => c.props.accessibilityLabel)).toEqual(['Propiedades', 'Empleos', 'Transporte', 'Actividades']);
  act(() => raiz.unmount());
});

test('con un solo módulo encendido la barra no se muestra', async () => {
  mockModulos = { productos: true, servicios: false, propiedades: false, empleos: false, transporte: false, actividades: false };
  const raiz = await montar('productos');
  expect(raiz.toJSON()).toBeNull();
  act(() => raiz.unmount());
});
