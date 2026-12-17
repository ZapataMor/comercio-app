/**
 * La barra inferior de Explorar: dos catálogos principales y «Más» con los
 * otros (el elegido toma su lugar con una flechita). Solo los módulos que el
 * administrador dejó encendidos; "Mi perfil" ya no va aquí (va arriba).
 * @format
 */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import BarraCatalogo from '../src/components/BarraCatalogo';
import { SeccionCatalogo } from '../src/navTypes';

const mockAbrir = jest.fn();
const TODOS = { productos: true, servicios: true, propiedades: true, empleos: true, transporte: true, actividades: true };
let mockModulos: Record<string, boolean> = TODOS;
jest.mock('../src/modulos', () => ({ useModulos: () => mockModulos }));
beforeEach(() => {
  mockModulos = TODOS;
});
// El menú (y su capa) tiene su propia prueba: aquí solo el botón que lo abre
// y los renglones que recibe, por etiqueta («Más catálogos»).
const mockMenus: Record<string, any> = {};
jest.mock('../src/components/MenuDesplegable', () => {
  const real = jest.requireActual('../src/components/MenuDesplegable');
  return {
    __esModule: true,
    OpcionMenu: real.OpcionMenu,
    default: (props: any) => {
      mockMenus[props.etiqueta] = props;
      return props.boton(false, mockAbrir);
    },
  };
});

async function montar(seccion: SeccionCatalogo, cambiar = jest.fn()) {
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(<BarraCatalogo seccion={seccion} onCambiar={cambiar} abajo={10} />);
  });
  return raiz;
}

const pestanas = (raiz: ReactTestRenderer.ReactTestRenderer) =>
  raiz.root.findAll(n => typeof n.type !== 'string' && n.props.accessibilityRole === 'tab' && !!n.props.onPress);

const botonMas = (raiz: ReactTestRenderer.ReactTestRenderer) =>
  raiz.root.find(
    n =>
      typeof n.type !== 'string' &&
      n.props.accessibilityRole === 'button' &&
      String(n.props.accessibilityLabel).endsWith('Más catálogos') &&
      !!n.props.onPress,
  );

/** Las opciones del menú «Más» tal como se arman al abrirlo. */
function opcionesMas(elegir = (accion: () => void) => accion()) {
  return mockMenus['Más catálogos'].renglones(elegir) as React.ReactElement<any>[];
}

test('muestra los dos catálogos principales con el actual seleccionado', async () => {
  const raiz = await montar('servicios');
  expect(pestanas(raiz).map(p => p.props.accessibilityLabel)).toEqual(['Productos', 'Servicios']);
  expect(pestanas(raiz).filter(p => p.props.accessibilityState.selected).map(p => p.props.accessibilityLabel)).toEqual([
    'Servicios',
  ]);
  act(() => raiz.unmount());
});

test('tocar otra pestaña cambia el catálogo; la activa no hace nada', async () => {
  const cambiar = jest.fn();
  const raiz = await montar('productos', cambiar);
  const tocar = (titulo: string) =>
    act(() => pestanas(raiz).find(p => p.props.accessibilityLabel === titulo)!.props.onPress());

  tocar('Servicios');
  expect(cambiar).toHaveBeenLastCalledWith('servicios');
  tocar('Productos');
  expect(cambiar).toHaveBeenCalledTimes(1);
  act(() => raiz.unmount());
});

test('«Más» despliega hacia arriba Propiedades, Empleos, Transporte y Actividades, y elegir uno cambia el catálogo', async () => {
  const cambiar = jest.fn();
  const raiz = await montar('productos', cambiar);
  const mas = botonMas(raiz);
  expect(mas.props.accessibilityLabel).toBe('Más catálogos');
  expect(mas.props.accessibilityState.selected).toBe(false);
  expect(raiz.root.findAll(n => n.props.children === 'Más').length).toBeGreaterThan(0);

  act(() => mas.props.onPress());
  expect(mockAbrir).toHaveBeenCalled();
  expect(mockMenus['Más catálogos'].haciaArriba).toBe(true);
  const opciones = opcionesMas();
  expect(opciones.map(o => o.props.titulo)).toEqual(['Propiedades', 'Empleos', 'Transporte', 'Actividades']);
  expect(opciones.some(o => o.props.activa)).toBe(false);

  act(() => opciones[3].props.onPress());
  expect(cambiar).toHaveBeenLastCalledWith('actividades');
  act(() => raiz.unmount());
});

test('el catálogo elegido en «Más» ocupa su lugar con la flechita, y elegirlo otra vez no hace nada', async () => {
  const cambiar = jest.fn();
  const raiz = await montar('actividades', cambiar);
  const mas = botonMas(raiz);
  expect(mas.props.accessibilityLabel).toBe('Actividades. Más catálogos');
  expect(mas.props.accessibilityState.selected).toBe(true);
  expect(raiz.root.findAll(n => n.props.children === 'Actividades').length).toBeGreaterThan(0);
  expect(raiz.root.findAll(n => n.props.children === 'Más')).toHaveLength(0);
  // La flechita: el chevron dentro del botón.
  expect(mas.findAll(n => n.props.name === 'chevron').length).toBeGreaterThan(0);
  // Ninguna pestaña principal queda seleccionada.
  expect(pestanas(raiz).some(p => p.props.accessibilityState.selected)).toBe(false);

  const opciones = opcionesMas();
  expect(opciones.filter(o => o.props.activa).map(o => o.props.titulo)).toEqual(['Actividades']);
  act(() => opciones[3].props.onPress());
  expect(cambiar).not.toHaveBeenCalled();
  act(() => opciones[0].props.onPress());
  expect(cambiar).toHaveBeenLastCalledWith('propiedades');
  act(() => raiz.unmount());
});

test('sin elegir nada de «Más», la casilla no lleva flechita', async () => {
  const raiz = await montar('servicios');
  expect(botonMas(raiz).findAll(n => n.props.name === 'chevron')).toHaveLength(0);
  act(() => raiz.unmount());
});

test('"Mi perfil" ya no va en la barra de abajo', async () => {
  const raiz = await montar('productos');
  expect(raiz.root.findAll(n => n.props.accessibilityLabel === 'Mi perfil')).toHaveLength(0);
  act(() => raiz.unmount());
});

test('un módulo apagado no sale; con tres o menos encendidos van todos a un toque, sin «Más»', async () => {
  mockModulos = { ...TODOS, servicios: false, propiedades: false, actividades: false };
  const raiz = await montar('transporte');
  expect(pestanas(raiz).map(p => p.props.accessibilityLabel)).toEqual(['Productos', 'Empleos', 'Transporte']);
  expect(raiz.root.findAll(n => String(n.props.accessibilityLabel ?? '').endsWith('Más catálogos'))).toHaveLength(0);
  act(() => raiz.unmount());
});

test('sin Productos ni Servicios, los dos primeros encendidos van a un toque y el resto en «Más»', async () => {
  mockModulos = { ...TODOS, productos: false, servicios: false };
  const raiz = await montar('propiedades');
  expect(pestanas(raiz).map(p => p.props.accessibilityLabel)).toEqual(['Propiedades', 'Empleos']);
  expect(opcionesMas().map(o => o.props.titulo)).toEqual(['Transporte', 'Actividades']);
  act(() => raiz.unmount());
});

test('con un solo módulo encendido la barra no se muestra', async () => {
  mockModulos = { productos: true, servicios: false, propiedades: false, empleos: false, transporte: false, actividades: false };
  const raiz = await montar('productos');
  expect(raiz.toJSON()).toBeNull();
  act(() => raiz.unmount());
});
