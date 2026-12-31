/**
 * El atrás de una ficha abierta solo cuenta con su pantalla al frente; y la
 * solicitud de domiciliario se pone al día con el aviso en vivo.
 * @format
 */

import { NavigationContext } from '@react-navigation/native';
import React from 'react';
import { BackHandler } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import RegistroDomiciliarioAlDia from '../src/components/RegistroDomiciliarioAlDia';
import { useAtras } from '../src/useAtras';

const mockActualizar = jest.fn();
const mockAuth = { auth: { token: 't', user: { id: 7 } }, actualizarUsuario: mockActualizar };
jest.mock('../src/AuthContext', () => ({ useAuth: () => mockAuth }));
const mockRegistro = jest.fn();
jest.mock('../src/api', () => ({ getRegistroDomiciliario: (...a: unknown[]) => mockRegistro(...a) }));
let mockAviso: () => void = () => {};
jest.mock('../src/usePolling', () => ({ useAvisosEnVivo: (_temas: string[], cargar: () => void) => { mockAviso = cargar; } }));

test('con otra pantalla encima, el atrás no lo atrapa la ficha', () => {
  let oyente: () => unknown = () => false;
  const espia = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, f) => {
    oyente = f as () => unknown;
    return { remove: jest.fn() };
  });
  const cerrar = jest.fn();
  let alFrente = true;
  const navegacion = { isFocused: () => alFrente } as never;
  const Ficha = () => { useAtras(cerrar); return null; };
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  act(() => { raiz = ReactTestRenderer.create(<NavigationContext.Provider value={navegacion}><Ficha /></NavigationContext.Provider>); });

  alFrente = false;
  expect(oyente()).toBe(false);
  expect(cerrar).not.toHaveBeenCalled();
  alFrente = true;
  expect(oyente()).toBe(true);
  expect(cerrar).toHaveBeenCalledTimes(1);
  act(() => raiz.unmount());
  espia.mockRestore();
});

test('al aprobarlo, la cuenta se actualiza sin abrir «Ser domiciliario»', async () => {
  mockRegistro.mockResolvedValueOnce({ user: { id: 7, registro_domiciliario: 'pendiente' } });
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => { raiz = ReactTestRenderer.create(<RegistroDomiciliarioAlDia />); });
  const aprobado = { id: 7, roles: ['usuario', 'domiciliario'], registro_domiciliario: 'aprobado' };
  mockRegistro.mockResolvedValueOnce({ user: aprobado });
  await act(async () => { mockAviso(); });
  expect(mockActualizar).toHaveBeenLastCalledWith(aprobado);
  act(() => raiz.unmount());
});
