/**
 * El comerciante dice en cuántos minutos tendrá listo el pedido al aceptarlo,
 * y cuántos minutos más necesita si se pasa.
 * @format
 */

import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import MinutosPreparacion, {
  horaListo,
  MINUTOS_ACEPTAR,
  MINUTOS_MAS,
  minutosHasta,
} from '../src/components/MinutosPreparacion';
import { masCercano } from '../src/components/RuedaMinutos';

let raiz: ReactTestRenderer.ReactTestRenderer;
const textos = () => raiz.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));

async function tocar(texto: string) {
  const nodo = raiz.root.findAll(
    n => typeof n.props.onPress === 'function' && n.findAll(h => h.children.includes(texto)).length > 0,
  )[0];
  await act(async () => {
    nodo.props.onPress();
  });
}

afterEach(() => {
  act(() => raiz.unmount());
});

test('al aceptar abre en lo que suelen tardar los productos (el valor más cercano de la rueda)', async () => {
  const onConfirmar = jest.fn();
  await act(async () => {
    raiz = ReactTestRenderer.create(
      <MinutosPreparacion
        pedido={{ id: 1, codigo: 'ABC', minutos: 33 }}
        modo="aceptar"
        enviando={false}
        onCerrar={() => {}}
        onConfirmar={onConfirmar}
      />,
    );
  });

  expect(textos()).toContain('Pedido #ABC · Tus productos suelen tardar 33 min');
  await tocar('Aceptar · listo en 35 min');
  expect(onConfirmar).toHaveBeenCalledWith(35);
});

test('si se pasó, pide confirmar que lo prepara y cuántos minutos más', async () => {
  const onConfirmar = jest.fn();
  await act(async () => {
    raiz = ReactTestRenderer.create(
      <MinutosPreparacion
        pedido={{ id: 1, codigo: 'ABC', minutos: 20 }}
        modo="mas"
        enviando={false}
        error="Este pedido ya no se está preparando."
        onCerrar={() => {}}
        onConfirmar={onConfirmar}
      />,
    );
  });

  expect(textos()).toContain('¿Cuánto más vas a tardar?');
  expect(textos().join(' ')).toContain('Pasaron los 20 min que dijiste');
  expect(textos()).toContain('Este pedido ya no se está preparando.');
  await tocar('Sí, lo estoy preparando · 10 min más');
  expect(onConfirmar).toHaveBeenCalledWith(10);
});

test('al pedir más tiempo muestra la hora que dijo, no la suma de minutos', async () => {
  const listoA = new Date(2026, 11, 16, 8, 52).toISOString();
  await act(async () => {
    raiz = ReactTestRenderer.create(
      <MinutosPreparacion
        pedido={{ id: 1, codigo: 'ABC', minutos: 66, atrasado: true, listoA }}
        modo="mas"
        enviando={false}
        onCerrar={() => {}}
        onConfirmar={() => {}}
      />,
    );
  });
  const todo = textos().join(' ');
  expect(todo).toContain(`Dijiste que estaría listo a las ${horaListo(listoA)} y ya pasó la hora`);
  expect(todo).not.toContain('66 min');
  expect(todo).not.toContain('..');

  await act(async () => {
    raiz.update(
      <MinutosPreparacion
        pedido={{ id: 1, codigo: 'ABC', minutos: 35, atrasado: false, listoA }}
        modo="mas"
        enviando={false}
        onCerrar={() => {}}
        onConfirmar={() => {}}
      />,
    );
  });
  expect(textos().join(' ')).toContain(`Dijiste que estaría listo a las ${horaListo(listoA)} ¿Cuántos minutos más necesitas?`);
});

test('los rangos coinciden con el servidor', () => {
  expect(MINUTOS_ACEPTAR[0]).toBe(1);
  expect(MINUTOS_ACEPTAR[MINUTOS_ACEPTAR.length - 1]).toBe(240);
  expect(MINUTOS_MAS[MINUTOS_MAS.length - 1]).toBe(60);
  expect(masCercano(MINUTOS_ACEPTAR, 500)).toBe(240);
});

test('hora y minutos que faltan para tenerlo listo', () => {
  const iso = new Date(2026, 11, 16, 15, 5).toISOString();
  expect(horaListo(iso)).toBe('3:05 p. m.');
  expect(minutosHasta(iso, new Date(2026, 11, 16, 14, 50).getTime())).toBe(15);
  expect(minutosHasta(iso, new Date(2026, 11, 16, 15, 30).getTime())).toBe(0);
});
