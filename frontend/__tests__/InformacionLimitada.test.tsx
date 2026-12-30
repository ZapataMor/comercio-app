/**
 * Sin sesión el servidor manda en null los precios, el horario y la ubicación,
 * con `limitado`: la app no los confunde con «Gratis», «Cerrado» o «A convenir».
 * @format
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Producto } from '../src/api';
import InfoConCuenta from '../src/components/InfoConCuenta';
import QuienLoOfrece from '../src/components/QuienLoOfrece';
import { salarioTexto } from '../src/empleos';
import { precioDe, precioExtra } from '../src/opcionesProducto';
import { irAEntrar } from '../src/RootNavigation';

jest.mock('../src/RootNavigation', () => ({ irAEntrar: jest.fn() }));

const limitado = { id: 1, limitado: true, nombre: 'Arepa', descripcion: null, precio: null, precio_formateado: null, imagen: null, disponible: true, categoria: null } as unknown as Producto;

function pintar(elemento: React.ReactElement) {
  let r!: ReactTestRenderer.ReactTestRenderer;
  act(() => { r = ReactTestRenderer.create(elemento); });
  return r;
}
const textos = (r: ReactTestRenderer.ReactTestRenderer) =>
  r.root.findAllByType(Text).map(t => t.props.children).flat(3).filter(x => typeof x === 'string').join('|');

test('un precio o un salario ocultos no se vuelven «Gratis» ni «a convenir»', () => {
  expect(precioDe(limitado)).toBe('');
  expect(precioExtra(null)).toBe('');
  expect(precioExtra(0)).not.toBe('');
  expect(salarioTexto({ salario: null, periodo_pago: null, limitado: true })).toBe('');
  expect(salarioTexto({ salario: null, periodo_pago: null })).not.toBe('');
});

test('la tienda sin sesión sale con su nombre, sin decir que está cerrada', () => {
  const tienda = { nombre: 'La Espiga', abierto: null as unknown as boolean };
  expect(textos(pintar(<QuienLoOfrece tienda={{ ...tienda, limitado: true }} onPress={jest.fn()} />))).not.toMatch(/Cerrado|Abierto/);
  expect(textos(pintar(<QuienLoOfrece tienda={{ ...tienda, abierto: false }} onPress={jest.fn()} />))).toMatch(/Cerrado/);
});

test('la invitación dice qué falta y lleva a entrar', () => {
  const r = pintar(<InfoConCuenta que="los precios" />);
  const boton = r.root.findAll(n => n.props.accessibilityLabel === 'Inicia sesión para ver los precios' && typeof n.props.onPress === 'function')[0];
  act(() => boton.props.onPress());
  expect(irAEntrar).toHaveBeenCalledTimes(1);
});
