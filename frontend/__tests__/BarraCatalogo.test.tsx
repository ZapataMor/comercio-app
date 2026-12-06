/**
 * La barra inferior de Explorar: tres catálogos principales, «Más» con los
 * otros (el elegido toma su lugar con una flechita) y "Mi perfil".
 * @format
 */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import BarraCatalogo from '../src/components/BarraCatalogo';
import { SeccionCatalogo } from '../src/navTypes';

const mockAbrir = jest.fn();
const mockOpciones = () => [];
jest.mock('../src/AuthContext', () => ({ useAuth: () => ({ auth: { user: { name: 'Ana' } } }) }));
jest.mock('../src/components/HeaderPerfil', () => ({ useOpcionesPerfil: () => mockOpciones }));
// El menú (y su capa) tiene su propia prueba: aquí solo el botón que lo abre
// y los renglones que recibe, por etiqueta («Más catálogos», «Mi perfil»).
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

test('muestra los tres catálogos principales con el actual seleccionado', async () => {
  const raiz = await montar('servicios');
  expect(pestanas(raiz).map(p => p.props.accessibilityLabel)).toEqual(['Productos', 'Servicios', 'Propiedades']);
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

  tocar('Propiedades');
  expect(cambiar).toHaveBeenLastCalledWith('propiedades');
  tocar('Servicios');
  expect(cambiar).toHaveBeenLastCalledWith('servicios');
  tocar('Productos');
  expect(cambiar).toHaveBeenCalledTimes(2);
  act(() => raiz.unmount());
});

test('«Más» despliega hacia arriba Empleos, Transporte y Actividades, y elegir uno cambia el catálogo', async () => {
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
  expect(opciones.map(o => o.props.titulo)).toEqual(['Empleos', 'Transporte', 'Actividades']);
  expect(opciones.some(o => o.props.activa)).toBe(false);

  act(() => opciones[2].props.onPress());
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
  act(() => opciones[2].props.onPress());
  expect(cambiar).not.toHaveBeenCalled();
  act(() => opciones[0].props.onPress());
  expect(cambiar).toHaveBeenLastCalledWith('empleos');
  act(() => raiz.unmount());
});

test('sin elegir nada de «Más», la casilla no lleva flechita', async () => {
  const raiz = await montar('propiedades');
  expect(botonMas(raiz).findAll(n => n.props.name === 'chevron')).toHaveLength(0);
  act(() => raiz.unmount());
});

test('al final va "Mi perfil" con la inicial, y despliega sus opciones hacia arriba', async () => {
  const raiz = await montar('productos');
  const perfil = raiz.root.find(n => typeof n.type !== 'string' && n.props.accessibilityLabel === 'Mi perfil' && !!n.props.onPress);
  expect(raiz.root.findAll(n => n.props.children === 'A').length).toBeGreaterThan(0);
  act(() => perfil.props.onPress());
  expect(mockAbrir).toHaveBeenCalled();
  expect(mockMenus['Mi perfil'].renglones).toBe(mockOpciones);
  expect(mockMenus['Mi perfil'].haciaArriba).toBe(true);
  act(() => raiz.unmount());
});
