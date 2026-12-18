import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import PedidoEnviado from '../src/components/PedidoEnviado';
import { PressableScale } from '../src/components/anim';

const mockCerrar = jest.fn();
jest.mock('../src/components/OndaAgua', () => ({ useCerrarOnda: () => mockCerrar }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));

test('el éxito permanece hasta pulsar Ver mi pedido', () => {
  jest.useFakeTimers();
  let raiz: ReactTestRenderer.ReactTestRenderer;
  try {
    act(() => {
      raiz = ReactTestRenderer.create(<PedidoEnviado negocio="Arepas Ana" total={14000} />);
    });
    act(() => { jest.advanceTimersByTime(30000); });
    expect(mockCerrar).not.toHaveBeenCalled();
    act(() => raiz.root.findByType(PressableScale).props.onPress());
    expect(mockCerrar).toHaveBeenCalledTimes(1);
  } finally {
    act(() => raiz?.unmount());
    jest.useRealTimers();
  }
});
