/**
 * «No tengo un producto»: se marca lo que falta, se ofrecen productos
 * parecidos (máximo 8) y sin marcar nada la nota es obligatoria.
 * @format
 */

import React from 'react';
import { Text, TextInput } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { ComercioPedido, getProductosParecidos } from '../src/api';
import InformarFaltante from '../src/components/InformarFaltante';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('../src/components/EspacioTeclado', () => {
  const { View } = require('react-native');
  return { EspacioTecladoModal: View };
});

jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getProductosParecidos: jest.fn(),
}));

const mockParecidos = getProductosParecidos as jest.Mock;

const pedido = {
  id: 40,
  codigo: 'K7M2X9',
  estado: 'pendiente',
  items: [
    { id: 101, producto_id: 5, nombre: 'Coca-Cola 400 ml', cantidad: 2 },
    { id: 102, producto_id: 6, nombre: 'Jabón de baño', cantidad: 1 },
  ],
} as unknown as ComercioPedido;

const catalogo = Array.from({ length: 10 }, (_, i) => ({
  id: 200 + i,
  nombre: i === 0 ? 'Pepsi 400 ml' : `Producto ${i}`,
  precio: 2800 + i * 100,
  imagen: null,
  parecido: i < 2,
}));

let raiz: ReactTestRenderer.ReactTestRenderer;
const onConfirmar = jest.fn();

async function montar() {
  await act(async () => {
    raiz = ReactTestRenderer.create(
      <InformarFaltante visible pedido={pedido} token="t" negocioId={3} enviando={false} onCerrar={() => {}} onConfirmar={onConfirmar} />,
    );
  });
}

const textos = () => raiz.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));

async function tocar(texto: string) {
  const nodo = raiz.root.findAll(
    n => typeof n.props.onPress === 'function' && n.findAll(h => h.children.includes(texto)).length > 0,
  )[0];
  await act(async () => {
    nodo.props.onPress();
  });
}

const boton = () =>
  raiz.root.findAll(n => typeof n.props.onPress === 'function' && n.findAll(h => h.children.includes('Avisar al cliente')).length > 0)[0];

beforeEach(() => {
  jest.clearAllMocks();
  mockParecidos.mockResolvedValue(catalogo);
});

afterEach(() => {
  act(() => raiz?.unmount());
});

test('marca lo que falta, trae los parecidos y envía lo que ofrece', async () => {
  await montar();
  expect(boton().props.disabled).toBe(true);

  await tocar('Coca-Cola 400 ml');
  expect(mockParecidos).toHaveBeenCalledWith('t', 3, 40, [101]);
  expect(textos()).toEqual(expect.arrayContaining(['Ofrécele algo parecido', 'Pepsi 400 ml', 'Parecido']));

  await tocar('Pepsi 400 ml');
  expect(textos()).toContain('1 de 8');
  expect(boton().props.disabled).toBe(false);

  await act(async () => boton().props.onPress());
  expect(onConfirmar).toHaveBeenCalledWith({ items: [101], ofrecidos: [200], motivo: undefined });
});

test('no deja ofrecer más de 8 productos', async () => {
  await montar();
  await tocar('Coca-Cola 400 ml');
  for (const p of catalogo) await tocar(p.nombre);
  expect(textos()).toContain('8 de 8');

  await act(async () => boton().props.onPress());
  expect(onConfirmar.mock.calls[0][0].ofrecidos).toHaveLength(8);
});

test('sin marcar productos la nota es obligatoria', async () => {
  await montar();
  const nota = raiz.root.findAllByType(TextInput).find(i => i.props.multiline)!;

  await act(async () => nota.props.onChangeText('Hola'));
  expect(boton().props.disabled).toBe(true);

  await act(async () => nota.props.onChangeText('Se acabó el hielo'));
  expect(boton().props.disabled).toBe(false);
  await act(async () => boton().props.onPress());
  expect(onConfirmar).toHaveBeenCalledWith({ items: [], ofrecidos: [], motivo: 'Se acabó el hielo' });
  expect(mockParecidos).not.toHaveBeenCalled();
});
