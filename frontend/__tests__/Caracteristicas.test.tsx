/**
 * Características que pone el negocio (relleno, decoración, mensaje…): el
 * cliente las elige al pedir y no agrega el producto sin lo obligatorio; el
 * comerciante las escribe en el formulario del producto o del servicio.
 * @format
 */

import React, { useState } from 'react';
import { Switch, Text, TextInput } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Caracteristica, Producto, Servicio } from '../src/api';
import EditorCaracteristicas, { CaracteristicaEditada, caracteristicasFinales, editarCaracteristicas } from '../src/components/EditorCaracteristicas';
import FichaProducto from '../src/components/FichaProducto';
import FichaServicio from '../src/components/FichaServicio';
import PersonalizarLinea from '../src/components/PersonalizarLinea';
import { ajustarElecciones, costoExtras, detalleOpciones, faltaElegir, problemaElecciones, sePersonaliza } from '../src/opcionesProducto';

jest.mock('../src/AuthContext', () => ({ useAuth: () => ({ auth: { token: 't', user: { id: 7 } } }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getResenas: jest.fn(() => new Promise(() => {})),
}));
const mockAgregar = jest.fn((..._args: unknown[]) => true);
jest.mock('../src/CartContext', () => ({ useCart: () => ({ agregar: mockAgregar, negocioNombre: null }) }));
jest.mock('../src/components/FlyToCart', () => ({ useFlyToCart: () => ({ volar: jest.fn() }) }));
jest.mock('../src/components/EspacioTeclado', () => ({ EspacioTecladoModal: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('../src/components/Confirmacion', () => ({ useConfirmar: () => jest.fn() }));

const op = (nombre: string, precio = 0, disponible = true) => ({ nombre, precio, disponible });
const relleno: Caracteristica = { nombre: 'Relleno', tipo: 'una', obligatoria: true, maximo: null, opciones: [op('Arequipe'), op('Nutella', 6000), op('Mora', 0, false)] };
const decoracion: Caracteristica = { nombre: 'Decoración', tipo: 'varias', obligatoria: false, maximo: 2, opciones: [op('Fresas', 5000), op('Chispas'), op('Flores', 4000)] };
const mensaje: Caracteristica = { nombre: 'Mensaje', tipo: 'texto', obligatoria: false, maximo: null, opciones: [] };
const torta = {
  id: 1, nombre: 'Torta', descripcion: null, precio: 40000, disponible: true, categoria: null, atributos: [], personalizacion: [relleno, decoracion, mensaje],
  tipo_producto: { id: 9, nombre: 'Otro', slug: 'otro', atributo_label: 'Características' },
} as unknown as Producto;

let raiz: ReactTestRenderer.ReactTestRenderer;
const texto = (n: ReactTestRenderer.ReactTestInstance) => [n.props.children].flat(Infinity).join('');
const textos = () => raiz.root.findAllByType(Text).map(texto);
const botones = (etiqueta: string) => raiz.root.findAll(n => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === etiqueta);
const evento = { nativeEvent: { pageX: 1, pageY: 1 } };
const tocar = (etiqueta: string) => act(() => { botones(etiqueta)[0].props.onPress(evento); });
const conTexto = (t: string) => raiz.root.find(n => typeof n.props.onPress === 'function' && n.findAllByType(Text).some(x => texto(x) === t));
const tocarTexto = (t: string) => act(() => { conTexto(t).props.onPress(evento); });
const campo = (etiqueta: string) => raiz.root.findAllByType(TextInput).find(t => t.props.accessibilityLabel === etiqueta)!;
const escribir = (etiqueta: string, valor: string) => act(() => campo(etiqueta).props.onChangeText(valor));
const montar = (nodo: React.ReactElement) => act(() => { raiz = ReactTestRenderer.create(nodo); });

beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks(); });
afterEach(() => { act(() => raiz?.unmount()); jest.useRealTimers(); });

const ficha = (producto = torta) => montar(
  <FichaProducto producto={producto} retirado={false} abierto negocioId={9} negocioNombre="La Espiga" onCerrar={jest.fn()} onVerResenas={jest.fn()} />,
);
const elegido = () => (mockAgregar.mock.calls[0][3] as { elecciones: unknown }).elecciones;

test('sin lo obligatorio no se agrega; lo elegido sube el precio y va al carrito', () => {
  ficha();
  tocarTexto('Elige «Relleno»');
  expect(mockAgregar).not.toHaveBeenCalled();
  expect(textos()).toContain('Falta elegir');

  tocar('Relleno: Arequipe');
  tocar('Relleno: Nutella'); // la reemplaza
  tocar('Decoración: Flores');
  tocar('Decoración: Fresas');
  tocar('Decoración: Chispas'); // ya lleva las 2
  escribir('Mensaje', 'Feliz día');
  expect(textos()).toContain('Llevas 2 de 2');
  tocarTexto('Agregar · $55.000');
  expect(elegido()).toEqual([
    { caracteristica: 'Relleno', opciones: [{ nombre: 'Nutella', precio: 6000 }] },
    { caracteristica: 'Decoración', opciones: [{ nombre: 'Fresas', precio: 5000 }, { nombre: 'Flores', precio: 4000 }] },
    { caracteristica: 'Mensaje', texto: 'Feliz día' },
  ]);
});

test('lo opcional se puede soltar y lo agotado no se elige', () => {
  ficha();
  expect(botones('Relleno: Mora, se acabó')[0].props.disabled).toBe(true);
  tocar('Relleno: Arequipe');
  tocar('Relleno: Arequipe'); // obligatorio: no queda vacío
  tocar('Decoración: Fresas');
  tocar('Decoración: Fresas');
  tocarTexto('Agregar · $40.000');
  expect(elegido()).toEqual([{ caracteristica: 'Relleno', opciones: [{ nombre: 'Arequipe', precio: 0 }] }]);
});

test('si de lo obligatorio no queda nada, no se puede pedir', () => {
  ficha({ ...torta, personalizacion: [{ ...relleno, opciones: [op('Mora', 0, false)] }] });
  expect(textos()).toContain('Sin opciones por ahora');
});

test('se lee de corrido como en el servidor, y el carrito avisa lo que ya no se puede', () => {
  const elecciones = [
    { caracteristica: 'Relleno', opciones: [{ nombre: 'Nutella', precio: 6000 }] },
    { caracteristica: 'Mensaje', texto: ' Feliz\n día ' },
  ];
  expect(detalleOpciones({ sin: ['Nuez'], elecciones })).toBe('Sin nuez · Relleno: nutella · Mensaje: «Feliz día»');
  expect(costoExtras({ elecciones })).toBe(6000);
  expect(problemaElecciones([relleno, mensaje], elecciones)).toBeNull();
  expect(problemaElecciones([{ ...relleno, opciones: [op('Arequipe')] }], elecciones)).toBe('Ya no hay «Nutella» en «Relleno».');
  expect(problemaElecciones([relleno], [])).toBe('Te falta elegir «Relleno».');
  expect(problemaElecciones(undefined, elecciones)).toBeNull();
  // Precio de ahora, no el de cuando se eligió.
  expect(ajustarElecciones([{ ...relleno, opciones: [op('Nutella', 7000)] }], elecciones)[0].opciones).toEqual([{ nombre: 'Nutella', precio: 7000 }]);
  expect(faltaElegir([{ ...mensaje, obligatoria: true }], [{ caracteristica: 'Mensaje', texto: '  ' }])?.nombre).toBe('Mensaje');
  expect(sePersonaliza(torta)).toBe(true);
});

test('en el carrito se cambia lo elegido, partiendo de lo que tenía', () => {
  const onGuardar = jest.fn();
  const item = {
    linea: 'x', producto_id: 1, nombre: 'Torta', precio: 40000, cantidad: 1, caracteristicas: [relleno, mensaje],
    opciones: { elecciones: [{ caracteristica: 'Relleno', opciones: [{ nombre: 'Arequipe', precio: 0 }] }] },
  };
  montar(<PersonalizarLinea item={item} onCerrar={jest.fn()} onGuardar={onGuardar} />);
  tocar('Relleno: Nutella');
  tocarTexto('Guardar · $46.000 c/u');
  expect(onGuardar.mock.calls[0][1].elecciones).toEqual([{ caracteristica: 'Relleno', opciones: [{ nombre: 'Nutella', precio: 6000 }] }]);
});

test('en un servicio lo elegido sube el precio y pasa a la cita', () => {
  const pedir = jest.fn();
  const servicio: Servicio = { id: 3, nombre: 'Baño canino', descripcion: 'Baño', precio: 45000, duracion_minutos: 60, personalizacion: [relleno] };
  montar(<FichaServicio servicio={servicio} onCerrar={jest.fn()} onSolicitarCita={pedir} />);
  expect(textos()).toContain('$45.000');
  tocar('Relleno: Nutella');
  expect(textos()).toContain('$51.000');
  tocarTexto('Solicitar cita');
  expect(pedir).toHaveBeenCalledWith([{ caracteristica: 'Relleno', opciones: [{ nombre: 'Nutella', precio: 6000 }] }]);
});

function montarEditor(inicial: Caracteristica[], otros: { id: number; nombre: string; personalizacion?: Caracteristica[] }[] = []) {
  let ultimo: CaracteristicaEditada[] = [];
  function Formulario() {
    const [valor, setValor] = useState(() => editarCaracteristicas(inicial));
    ultimo = valor;
    return <EditorCaracteristicas para="producto" valor={valor} onChange={setValor} otros={otros} />;
  }
  montar(<Formulario />);
  return () => caracteristicasFinales(ultimo);
}

test('el comerciante arranca con una sugerencia y la ajusta', () => {
  const finales = montarEditor([]);
  tocarTexto('+ Relleno');
  expect(textos()).not.toContain('+ Relleno');
  escribir('Opción 1 de Relleno', 'Arequipe casero');
  escribir('Lo que suma Mora', '4.000');
  tocar('Mora: hay');
  tocarTexto('+ Otra opción');
  escribir('Opción 3 de Relleno', ' mora '); // repetida: no entra
  tocarTexto('Elige varias');
  tocar('Una opción más');
  act(() => raiz.root.findByType(Switch).props.onValueChange(false));
  expect(finales()).toEqual({ error: null, lista: [
    { nombre: 'Relleno', tipo: 'varias', obligatoria: false, maximo: 1, opciones: [op('Arequipe casero'), op('Mora', 4000, false)] },
  ] });
});

test('avisa lo que quedó a medias y no guarda filas vacías', () => {
  const finales = montarEditor([]);
  tocarTexto('+ Otra característica');
  expect(finales()).toEqual({ error: null, lista: [] });
  escribir('Opción 1 de ', 'Rojo');
  expect(finales().error).toContain('Ponle nombre');
  escribir('Nombre de la característica', 'Color');
  expect(finales().error).toBeNull();
  escribir('Opción 1 de Color', '');
  expect(finales().error).toContain('Agrega las opciones de «Color»');
  tocarTexto('Escribe');
  expect(finales()).toEqual({ error: null, lista: [{ nombre: 'Color', tipo: 'texto', obligatoria: true, maximo: null, opciones: [] }] });
});

test('se copian las de otro producto, y lo guardado se edita sin cambiar', () => {
  const finales = montarEditor([], [{ id: 2, nombre: 'Ponqué', personalizacion: [relleno, decoracion, mensaje] }, { id: 3, nombre: 'Pan' }]);
  tocarTexto('Copiar de otro producto');
  expect(textos()).not.toContain('Pan');
  tocarTexto('Ponqué');
  expect(finales()).toEqual({ error: null, lista: [relleno, decoracion, mensaje] });
});
