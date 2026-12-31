import React from 'react';
import { ScrollView, Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { OfertaConsulta } from '../src/api';
import CompararOfertas from '../src/components/CompararOfertas';
import {
  compararOfertas,
  guardarBorrador,
  leerBorrador,
  leerItem,
  listasAnteriores,
  partirTexto,
  sugerirProductos,
  sumarALista,
} from '../src/mercado';

const lista = [
  { nombre: 'Arroz', cantidad: 2 },
  { nombre: 'Huevos', cantidad: 30 },
];
const oferta = (id: number, nombre: string, lineas: any[], faltan: string[] = []) =>
  ({
    id,
    orden: id,
    negocio: { nombre },
    lineas,
    cobertura: { tiene: 2 - faltan.length, de: 2, faltan, reemplazos: 0 },
    costo_domicilio: 4000,
    total: 4000 + lineas.reduce((s, l) => s + l.precio * l.cantidad, 0),
  }) as unknown as OfertaConsulta;
const beto = oferta(1, 'Don Beto', [{ item: 0, precio: 4600, cantidad: 2, reemplazo: true }], ['Huevos']);
const ahorro = oferta(2, 'El Ahorro', [
  { item: 0, precio: 4800, cantidad: 2 },
  { item: 1, precio: 18000, cantidad: 1 },
]);

test('entiende cantidades y deja las medidas en el nombre', () => {
  expect(leerItem('2 arroz')).toEqual({ nombre: 'Arroz', cantidad: 2 });
  expect(leerItem('30 x huevos')).toEqual({ nombre: 'Huevos', cantidad: 30 });
  expect(leerItem('2 kg de arroz')).toEqual({ nombre: '2 kg de arroz', cantidad: 1 });
  expect(leerItem('- leche')).toEqual({ nombre: 'Leche', cantidad: 1 });
  expect(leerItem('a')).toBeNull();
});

test('parte por comas y renglones, pero no los decimales', () => {
  expect(partirTexto('2 arroz, leche, 30 huevos').items).toEqual([
    { nombre: 'Arroz', cantidad: 2 },
    { nombre: 'Leche', cantidad: 1 },
    { nombre: 'Huevos', cantidad: 30 },
  ]);
  expect(partirTexto('Gaseosa 1,5 L\nPan\n').items.map(x => x.nombre)).toEqual(['Gaseosa 1,5 L', 'Pan']);
  expect(partirTexto('leche, caf')).toMatchObject({ anteriores: [{ nombre: 'Leche' }], ultimo: 'caf' });
  expect(partirTexto('leche,').items).toHaveLength(1);
});

test('el repetido suma y no pasa de 30 productos', () => {
  expect(sumarALista(lista, [{ nombre: 'arróz', cantidad: 1 }]).lista[0].cantidad).toBe(3);
  const llena = Array.from({ length: 30 }, (_, i) => ({ nombre: `Producto ${i}`, cantidad: 1 }));
  expect(sumarALista(llena, [{ nombre: 'Otro', cantidad: 1 }])).toEqual({ lista: llena, sobraron: 1 });
});

test('sugiere lo que venden cerca, sin tildes, y no lo que ya está', () => {
  const hay = ['Aceite de café', 'Café molido', 'Arroz'];
  expect(sugerirProductos('2 cafe', hay, [])).toEqual(['Café molido', 'Aceite de café']);
  expect(sugerirProductos('arr', hay, lista)).toEqual([]);
  expect(sugerirProductos('c', hay, [])).toEqual([]);
});

test('las listas anteriores salen sin repetirse, la última primero', () => {
  const de = (id: number, l: any) => ({ id, datos: { lista: l } }) as any;
  expect(listasAnteriores([de(1, lista), de(3, [lista[0]]), de(2, [...lista].reverse()), de(4, null)])).toEqual([[lista[0]], [...lista].reverse()]);
});

test('la lista a medio hacer se guarda por cuenta y se borra al quedar vacía', async () => {
  await guardarBorrador(7, { lista, nota: 'rojos', reemplazos: false });
  expect(await leerBorrador(7)).toEqual({ lista, nota: 'rojos', reemplazos: false });
  expect(await leerBorrador(8)).toBeNull();
  await guardarBorrador(7, { lista: [], nota: 'rojos', reemplazos: false });
  expect(await leerBorrador(7)).toBeNull();
});

test('compara producto por producto y marca el más barato solo si hay diferencia', () => {
  const [arroz, huevos] = compararOfertas(lista, [beto, ahorro]);
  expect(arroz.valores).toEqual([
    { total: 9200, reemplazo: true, menor: true },
    { total: 9600, reemplazo: false, menor: false },
  ]);
  expect(huevos.valores).toEqual([null, { total: 18000, reemplazo: false, menor: false }]);
});

test('la tabla muestra a cada tienda, lo que le falta, y tocarla lleva a su oferta', async () => {
  const onVer = jest.fn();
  let r!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => { r = ReactTestRenderer.create(<CompararOfertas lista={lista} ofertas={[beto, ahorro]} onVer={onVer} />); });
  await act(async () => { r.root.findByType(ScrollView).props.onLayout({ nativeEvent: { layout: { width: 240 } } }); });
  const textos = r.root.findAllByType(Text).map(t => [t.props.children].flat().join(''));
  expect(textos).toEqual(expect.arrayContaining(['Don Beto', 'El Ahorro', '—', 'Le falta 1', 'Completa', 'Otra marca']));
  const columna = r.root.findAll(n => typeof n.type !== 'string' && n.props.accessibilityLabel?.startsWith('Don Beto') && n.props.onPress)[0];
  await act(async () => { columna.props.onPress(); });
  expect(onVer).toHaveBeenCalledWith(beto);
  await act(async () => { r.unmount(); });
});
