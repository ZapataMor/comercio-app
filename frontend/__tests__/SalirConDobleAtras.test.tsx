/**
 * En la primera pantalla, un Atrás suelto no cierra la app: avisa y solo el
 * segundo, con el aviso a la vista, deja salir.
 * @format
 */
import React from 'react';
import { BackHandler } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';

const mockInfo = jest.fn();
let mockPuedeVolver = false;

jest.mock('../src/Toast', () => {
  const real = jest.requireActual('../src/Toast');
  const toast = { info: (...a: unknown[]) => mockInfo(...a) };
  return { ...real, useToast: () => toast };
});

jest.mock('../src/RootNavigation', () => ({
  navigationRef: { isReady: () => true, canGoBack: () => mockPuedeVolver },
}));

import SalirConDobleAtras, { TEXTO_SALIR } from '../src/components/SalirConDobleAtras';

let manejador: (e: never) => boolean | null | undefined;

function montar() {
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_evento, fn) => {
    manejador = fn;
    return { remove: () => {} };
  });
  act(() => {
    ReactTestRenderer.create(<SalirConDobleAtras />);
  });
}

/** true si el Atrás quedó usado; false si Android cerraría la app. */
const atras = () => Boolean(manejador({} as never));

describe('SalirConDobleAtras', () => {
  beforeEach(() => {
    mockInfo.mockClear();
    mockPuedeVolver = false;
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('el primer Atrás avisa y el segundo deja salir', () => {
    montar();
    expect(atras()).toBe(true);
    expect(mockInfo).toHaveBeenCalledWith(TEXTO_SALIR);
    expect(atras()).toBe(false);
  });

  it('si el aviso ya se fue, vuelve a avisar', () => {
    montar();
    atras();
    jest.advanceTimersByTime(10000);
    expect(atras()).toBe(true);
    expect(mockInfo).toHaveBeenCalledTimes(2);
  });

  it('con una pantalla a la que volver no se mete', () => {
    mockPuedeVolver = true;
    montar();
    expect(atras()).toBe(false);
    expect(mockInfo).not.toHaveBeenCalled();
  });
});
