/**
 * Pedido nuevo en una tienda que no vende comida: un mensaje arriba que no se
 * cierra solo, abre el pedido sobre la lista «En espera» y sigue a la vista.
 * @format
 */

import React, { useEffect } from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { PedidoEnEspera } from '../src/alarmaPedidos';
import AvisoPedidoTienda from '../src/components/AvisoPedidoTienda';
import { navigationRef } from '../src/RootNavigation';
import { ToastProvider, useToast } from '../src/Toast';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('../src/RootNavigation', () => ({
  navigationRef: { isReady: () => true, dispatch: jest.fn(), navigate: jest.fn(), getCurrentRoute: jest.fn() },
}));

const irA = navigationRef.dispatch as jest.Mock;
const navegar = navigationRef.navigate as jest.Mock;
const rutaActual = navigationRef.getCurrentRoute as jest.Mock;

const pedido = (id: number, negocio_id = 3, segundos = 272): PedidoEnEspera => ({
  id,
  codigo: `K7M2X${id}`,
  negocio_id,
  negocio: 'Minimercado Ana',
  total: 25000,
  segundos,
  de_comida: false,
  vence: Date.now() + segundos * 1000,
});

let raiz: ReactTestRenderer.ReactTestRenderer;

/** El aviso vive en la pila de la esquina (Toast), con los demás avisos. */
const enPila = (pedidos: PedidoEnEspera[], negocioActual: number | null = 3, otro?: React.ReactNode) => (
  <ToastProvider>
    {otro}
    <AvisoPedidoTienda pedidos={pedidos} negocioActual={negocioActual} />
  </ToastProvider>
);

async function montar(pedidos: PedidoEnEspera[], negocioActual: number | null = 3) {
  await act(async () => {
    raiz = ReactTestRenderer.create(enPila(pedidos, negocioActual));
  });
}

const textos = () => raiz.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));
const mensaje = (id: number) => raiz.root.findByProps({ testID: `aviso-pedido-tienda-${id}` });

beforeEach(() => {
  jest.clearAllMocks();
  rutaActual.mockReturnValue({ name: 'Home', params: undefined });
});

afterEach(() => {
  act(() => raiz?.unmount());
});

test('muestra el pedido con su cuenta regresiva y no tiene botón para cerrarlo', async () => {
  await montar([pedido(1)]);

  expect(textos()).toEqual(expect.arrayContaining(['Pedido nuevo · #K7M2X1', 'Minimercado Ana · $25.000']));
  expect(textos().some(t => t.startsWith('Toca para revisarlo · vence en 4:3'))).toBe(true);
  expect(textos()).not.toContain('Cerrar');
});

test('al tocarlo abre el detalle sobre la lista de pedidos del negocio abierto', async () => {
  await montar([pedido(1)]);

  await act(async () => mensaje(1).props.onPress());

  expect(navegar).toHaveBeenCalledWith('PedidosNegocio', undefined, { pop: true });
  expect(irA).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'PUSH', payload: { name: 'ComercioPedidoDetalle', params: { pedidoId: 1, negocioId: 3 } } }),
  );
  // Sigue a la vista: solo se quita al aceptar, rechazar o vencer.
  expect(mensaje(1)).toBeTruthy();
});

test('de otro negocio abre solo el detalle, y si ya está abierto no apila otro', async () => {
  await montar([pedido(1, 9)]);
  await act(async () => mensaje(1).props.onPress());
  expect(navegar).not.toHaveBeenCalled();
  expect(irA).toHaveBeenCalledTimes(1);

  rutaActual.mockReturnValue({ name: 'ComercioPedidoDetalle', params: { pedidoId: 1, negocioId: 9 } });
  await act(async () => mensaje(1).props.onPress());
  expect(irA).toHaveBeenCalledTimes(1);
});

test('con muchos pedidos muestra tres y cuenta los demás; sin pedidos no muestra nada', async () => {
  await montar([pedido(1), pedido(2), pedido(3), pedido(4), pedido(5)]);
  expect(textos().filter(t => t.startsWith('Pedido nuevo · #'))).toHaveLength(3);
  expect(textos()).toContain('y 2 pedidos más');

  await act(async () => raiz.update(enPila([])));
  expect(raiz.toJSON()).toBeNull();
});

test('con «¿No sabes cómo hacer algo?» van uno debajo del otro, en el orden en que llegaron', async () => {
  function Ayuda() {
    const toast = useToast();
    useEffect(() => {
      toast.ayuda('¿No sabes cómo hacer algo?', 'Pulsa aquí y te guiamos paso a paso.', { alTocar: () => {} });
    }, [toast]);
    return null;
  }
  // Primero la ayuda; después llega el pedido.
  await act(async () => {
    raiz = ReactTestRenderer.create(enPila([], 3, <Ayuda />));
  });
  await act(async () => raiz.update(enPila([pedido(1)], 3, <Ayuda />)));

  const titulos = textos().filter(t => t === '¿No sabes cómo hacer algo?' || t.startsWith('Pedido nuevo · #'));
  expect(titulos).toEqual(['¿No sabes cómo hacer algo?', 'Pedido nuevo · #K7M2X1']);

  // Atendido el pedido, se va de la pila y la ayuda sigue.
  await act(async () => raiz.update(enPila([], 3, <Ayuda />)));
  expect(textos()).toContain('¿No sabes cómo hacer algo?');
  expect(textos().some(t => t.startsWith('Pedido nuevo · #'))).toBe(false);
});
