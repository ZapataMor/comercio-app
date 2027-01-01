/**
 * Sabores por porciones: el cliente reparte las bolas de una banana split entre
 * los sabores que hay (repitiendo si quiere) y no la agrega hasta completarlas;
 * el comerciante crea la lista una vez y la usa en varios productos.
 * @format
 */

import React, { useState } from 'react';
import { Switch, Text, TextInput } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { ListaSabores, Producto, SaboresProducto } from '../src/api';
import EditorComida, { DatosComida } from '../src/components/EditorComida';
import EditorSabores, { datosSabores, DatosSabores, saboresFinales } from '../src/components/EditorSabores';
import FichaProducto from '../src/components/FichaProducto';
import HojaSabores from '../src/components/HojaSabores';
import { conSaboresNuevos } from '../src/components/ListaDeSabores';
import PersonalizarLinea from '../src/components/PersonalizarLinea';
import { ajustarSabores, avisoSabores, detalleOpciones, faltanSabores } from '../src/opcionesProducto';

jest.mock('../src/AuthContext', () => ({ useAuth: () => ({ auth: { token: 't', user: { id: 7 } } }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));

const mockDisponible = jest.fn();
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getResenas: jest.fn(() => new Promise(() => {})),
  cambiarDisponibleSabor: (...a: unknown[]) => mockDisponible(...a),
}));
const mockAgregar = jest.fn((..._args: unknown[]) => true);
jest.mock('../src/CartContext', () => ({ useCart: () => ({ agregar: mockAgregar, negocioNombre: null }) }));
jest.mock('../src/components/FlyToCart', () => ({ useFlyToCart: () => ({ volar: jest.fn() }) }));
jest.mock('../src/components/EspacioTeclado', () => ({ EspacioTecladoModal: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('../src/components/Confirmacion', () => ({ useConfirmar: () => jest.fn() }));

const helados: SaboresProducto = {
  lista_id: 4, lista: 'Sabores de helado', porciones: 3, unidad: 'bola',
  opciones: [{ nombre: 'Vainilla', disponible: true }, { nombre: 'Chocolate', disponible: true }, { nombre: 'Mora', disponible: false }],
};
const split = {
  id: 1, nombre: 'Banana split', descripcion: null, precio: 14000, disponible: true, categoria: null, atributos: [],
  extras: [{ nombre: 'Bola adicional', precio: 3500, con_sabor: true }], sabores: helados,
  tipo_producto: { id: 1, nombre: 'Comida', slug: 'comida', atributo_label: 'Ingredientes' },
} as unknown as Producto;

let raiz: ReactTestRenderer.ReactTestRenderer;
const texto = (n: ReactTestRenderer.ReactTestInstance) => [n.props.children].flat(Infinity).join('');
const textos = () => raiz.root.findAllByType(Text).map(texto);
const botones = (etiqueta: string) => raiz.root.findAll(n => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === etiqueta);
const evento = { nativeEvent: { pageX: 1, pageY: 1 } };
const tocar = (etiqueta: string) => act(() => { botones(etiqueta)[0].props.onPress(evento); });
const conTexto = (t: string) => raiz.root.find(n => typeof n.props.onPress === 'function' && n.findAllByType(Text).some(x => texto(x) === t));
const tocarTexto = (t: string) => act(() => { conTexto(t).props.onPress(evento); });
const montar = (nodo: React.ReactElement) => act(() => { raiz = ReactTestRenderer.create(nodo); });

beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks(); });
afterEach(() => { act(() => raiz?.unmount()); jest.useRealTimers(); });

const ficha = (producto = split) => montar(
  <FichaProducto producto={producto} retirado={false} abierto negocioId={9} negocioNombre="La Nieve" onCerrar={jest.fn()} onVerResenas={jest.fn()} />,
);

test('no se agrega hasta repartir las 3 bolas, y se puede repetir sabor', () => {
  ficha();
  expect(textos()).toContain('Te faltan 3. Puedes repetir sabor.');
  tocarTexto('Elige 3 bolas');
  expect(mockAgregar).not.toHaveBeenCalled();

  tocar('Agregar una bola de Vainilla');
  tocar('Agregar una bola de Vainilla');
  expect(textos()).toContain('Elige 1 bola más');
  tocar('Agregar una bola de Chocolate');
  // Completa: ya no suma más.
  expect(botones('Agregar una bola de Vainilla')[0].props.disabled).toBe(true);
  expect(textos()).toContain('Listo, ya elegiste todo.');

  tocarTexto('Agregar · $14.000');
  expect((mockAgregar.mock.calls[0][3] as { sabores: unknown }).sabores).toEqual([{ nombre: 'Vainilla', cantidad: 2 }, { nombre: 'Chocolate', cantidad: 1 }]);
});

test('un sabor agotado se ve pero no se elige, y la bola adicional pide uno más', () => {
  ficha();
  expect(textos()).toContain('Se acabó');
  expect(botones('Agregar una bola de Mora')).toHaveLength(0);
  for (let i = 0; i < 3; i++) tocar('Agregar una bola de Vainilla');
  tocar('Agregar una porción de Bola adicional');
  expect(textos()).toContain('Elige 1 bola más');
  tocar('Agregar una bola de Chocolate');
  expect(textos()).toContain('Agregar · $17.500');
  // Sin la bola adicional sobra una: sale la última que eligió.
  tocar('Quitar una porción de Bola adicional');
  tocarTexto('Agregar · $14.000');
  expect((mockAgregar.mock.calls[0][3] as { sabores: unknown }).sabores).toEqual([{ nombre: 'Vainilla', cantidad: 3 }]);
});

test('con una sola porción, tocar otro sabor lo cambia', () => {
  ficha({ ...split, sabores: { ...helados, porciones: 1 } });
  tocar('Agregar una bola de Vainilla');
  tocar('Chocolate: 0 de 1');
  tocarTexto('Agregar · $14.000');
  expect((mockAgregar.mock.calls[0][3] as { sabores: unknown }).sabores).toEqual([{ nombre: 'Chocolate', cantidad: 1 }]);
});

test('sin sabores disponibles no se puede agregar', () => {
  ficha({ ...split, sabores: { ...helados, opciones: [{ nombre: 'Mora', disponible: false }] } });
  expect(textos()).toContain('Sin sabores por ahora');
});

test('en el carrito, otra unidad empieza sin sabores y ofrece los mismos', () => {
  const onGuardar = jest.fn();
  const item = {
    linea: 'x', producto_id: 1, nombre: 'Banana split', precio: 14000, cantidad: 1, sabores: helados,
    opciones: { sabores: [{ nombre: 'Vainilla', cantidad: 2 }, { nombre: 'Chocolate', cantidad: 1 }] },
  };
  montar(<PersonalizarLinea item={item} modo="agregar" onCerrar={jest.fn()} onGuardar={onGuardar} />);
  expect(textos()).toContain('¿Qué sabores quieres en esta nueva unidad?');
  expect(textos()).toContain('Te falta elegir 3 bolas');
  tocarTexto('Los mismos de la otra (2 vainilla, 1 chocolate)');
  tocarTexto('Agregar');
  expect(onGuardar.mock.calls[0][1].sabores).toEqual(item.opciones.sabores);
});

test('las opciones se leen de corrido y una línea avisa si se acabó un sabor', () => {
  const sabores = [{ nombre: 'Vainilla', cantidad: 2 }, { nombre: 'Mora', cantidad: 1 }];
  expect(detalleOpciones({ sabores, sin: ['Cereza'] })).toBe('Sabores: 2 vainilla, 1 mora · Sin cereza');
  expect(detalleOpciones({ sabores: [{ nombre: 'Mora', cantidad: 1 }] })).toBe('Sabor: mora');
  expect(faltanSabores({ sabores: helados, opciones: { sabores } })).toBe(1);
  // La mora se acabó con el pedido en el carrito: dice cuál fue.
  expect(avisoSabores({ sabores: helados, opciones: { sabores } })).toBe('Ya no hay mora. Elige 1 bola de otro sabor.');
  expect(avisoSabores({ sabores: helados, opciones: { sabores: sabores.slice(0, 1) } })).toBe('Te falta elegir 1 bola.');
  expect(avisoSabores({ sabores: null })).toBeNull();
  expect(faltanSabores({ opciones: {} })).toBe(0);
  expect(ajustarSabores(helados, sabores, 1)).toEqual([{ nombre: 'Vainilla', cantidad: 1 }]);
});

const listas: ListaSabores[] = [{ id: 4, nombre: 'Sabores de helado', sabores: helados.opciones, productos: 3 }];

function montarEditor(inicial: DatosSabores, conListas: ListaSabores[]) {
  let ultimo = inicial;
  function Formulario() {
    const [valor, setValor] = useState(inicial);
    ultimo = valor;
    return <EditorSabores valor={valor} onChange={setValor} listas={conListas} />;
  }
  montar(<Formulario />);
  return () => ultimo;
}

test('el comerciante crea su primera lista en el mismo formulario', () => {
  const valor = montarEditor(datosSabores(null, []), []);
  expect(valor().activo).toBe(false);
  act(() => raiz.root.findByType(Switch).props.onValueChange(true));
  tocar('Una porción más');
  tocarTexto('Bolas');
  tocarTexto('+ Vainilla');
  const entrada = () => raiz.root.findAllByType(TextInput).find(t => t.props.accessibilityLabel === 'Escribe un sabor')!;
  act(() => entrada().props.onChangeText('Chocolate, fresa,  vainilla'));
  tocar('Agregar el sabor');
  // Lo escrito sin tocar «Agregar» también cuenta al guardar.
  act(() => entrada().props.onChangeText('Mora'));

  expect(valor()).toMatchObject({ activo: true, porciones: 2, unidad: 'bola', listaId: null, nombreLista: 'Sabores' });
  expect(saboresFinales(valor()).map(s => s.nombre)).toEqual(['Vainilla', 'Chocolate', 'fresa', 'Mora']);
});

test('con listas creadas se elige una, y se avisa que la comparten otros productos', () => {
  const valor = montarEditor({ ...datosSabores(null, listas), activo: true }, listas);
  expect(valor().listaId).toBe(4);
  expect(textos()).toContain('La usan 3 productos: lo que cambies aquí se ve en todos.');
  tocar('Vainilla: hay');
  expect(valor().sabores[0]).toEqual({ nombre: 'Vainilla', disponible: false });
  tocarTexto('+ Nueva lista');
  expect(valor()).toMatchObject({ listaId: null, nombreLista: '', sabores: [] });
});

test('la hoja marca «Se acabó» al instante y vuelve atrás si no se guardó', async () => {
  let actuales = listas;
  function Pantalla() {
    const [l, setL] = useState(listas);
    actuales = l;
    return <HojaSabores visible onCerrar={jest.fn()} token="t" negocioId={9} listas={l} onCambio={setL} />;
  }
  montar(<Pantalla />);
  mockDisponible.mockRejectedValueOnce(new Error('Sin conexión'));
  await act(async () => { botones('Vainilla: hay')[0].props.onPress(); });
  expect(mockDisponible).toHaveBeenCalledWith('t', 9, 4, 'Vainilla', false);
  expect(actuales[0].sabores[0].disponible).toBe(true);
  expect(textos()).toContain('Sin conexión');

  mockDisponible.mockImplementationOnce(async () => ({ ...listas[0], sabores: [{ nombre: 'Vainilla', disponible: false }, ...helados.opciones.slice(1)] }));
  await act(async () => { botones('Vainilla: hay')[0].props.onPress(); });
  expect(actuales[0].sabores[0].disponible).toBe(false);
});

test('un extra se marca con sabor solo si el producto los pide', () => {
  let ultimo: DatosComida | null = null;
  const extras = [{ nombre: 'Bola adicional', precio: 3500 }];
  montar(<EditorComida extras={extras} onChange={d => { ultimo = d; }} />);
  expect(botones('El cliente le elige sabor a Bola adicional')).toHaveLength(0);
  act(() => raiz.update(<EditorComida extras={extras} conSabores onChange={d => { ultimo = d; }} />));
  tocar('El cliente le elige sabor a Bola adicional');
  expect(ultimo!.extras).toEqual([{ nombre: 'Bola adicional', precio: 3500, con_sabor: true }]);
});

test('al editar un producto manda la lista del negocio, que es la más reciente', () => {
  const sinVainilla = [{ ...listas[0], sabores: [{ nombre: 'Vainilla', disponible: false }] }];
  expect(datosSabores(helados, sinVainilla).sabores).toEqual([{ nombre: 'Vainilla', disponible: false }]);
  expect(datosSabores(helados, []).sabores).toEqual(helados.opciones);
});

test('los sabores nuevos entran sin repetirse', () => {
  expect(conSaboresNuevos([{ nombre: 'Mora', disponible: false }], ' mora , Lulo\nMango,').map(s => s.nombre)).toEqual(['Mora', 'Lulo', 'Mango']);
});
