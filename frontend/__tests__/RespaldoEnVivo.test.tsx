/**
 * Consultas de respaldo que gastan menos batería: con el WebSocket conectado
 * la alarma de pedidos (y las demás consultas sueltas) no pregunta al
 * servidor cada pocos segundos; sin él, sí.
 * @format
 */
import React from 'react';
import { AppState } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { useAlarmaPedidos } from '../src/alarmaPedidos';
import { getPedidosPorAceptar } from '../src/api';
import * as enVivo from '../src/enVivo';
import { RESPALDO_EN_VIVO, RESPALDO_EN_VIVO_URGENTE, respaldoEnVivo } from '../src/usePolling';

jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getPedidosPorAceptar: jest.fn(),
}));

const conectado = jest.spyOn(enVivo, 'enVivoConectado');
let ahora = 1_000_000;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Date, 'now').mockImplementation(() => ahora);
  jest.mocked(getPedidosPorAceptar).mockResolvedValue([]);
  AppState.currentState = 'active';
});

describe('respaldoEnVivo', () => {
  test('sin WebSocket siempre toca consultar', () => {
    conectado.mockReturnValue(false);
    const r = respaldoEnVivo();
    r.marcar();
    expect(r.toca()).toBe(true);
  });

  test('con WebSocket espera desde la última consulta, también las que trajo un aviso', () => {
    conectado.mockReturnValue(true);
    const r = respaldoEnVivo();
    expect(r.toca()).toBe(true);
    r.marcar();
    ahora += RESPALDO_EN_VIVO - 1;
    expect(r.toca()).toBe(false);
    ahora += 1;
    expect(r.toca()).toBe(true);
  });

  test('lo urgente (pedidos que vencen en 5 minutos) espera menos', () => {
    expect(RESPALDO_EN_VIVO_URGENTE).toBeLessThan(RESPALDO_EN_VIVO);
    expect(RESPALDO_EN_VIVO_URGENTE).toBeLessThanOrEqual(30000);
  });
});

describe('la alarma de pedidos', () => {
  function Alarma() {
    useAlarmaPedidos('tok', true);
    return null;
  }

  async function correr(ms: number) {
    for (let t = 0; t < ms; t += 10000) {
      ahora += 10000;
      await act(async () => {
        jest.advanceTimersByTime(10000);
      });
    }
  }

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('sin WebSocket pregunta cada 10 segundos', async () => {
    conectado.mockReturnValue(false);
    let raiz: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      raiz = ReactTestRenderer.create(<Alarma />);
    });
    expect(getPedidosPorAceptar).toHaveBeenCalledTimes(1);
    await correr(60000);
    expect(getPedidosPorAceptar).toHaveBeenCalledTimes(7);
    await act(async () => raiz.unmount());
  });

  test('con WebSocket pregunta solo cada 30 segundos y un aviso en vivo reinicia la espera', async () => {
    conectado.mockReturnValue(true);
    let raiz: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      raiz = ReactTestRenderer.create(<Alarma />);
    });
    expect(getPedidosPorAceptar).toHaveBeenCalledTimes(1);
    await correr(60000);
    // A los 30 y a los 60 segundos, no cada 10.
    expect(getPedidosPorAceptar).toHaveBeenCalledTimes(3);

    // Llega un pedido por el WebSocket: consulta al instante y el respaldo vuelve a esperar.
    await act(async () => enVivo.simularAvisoEnVivo({ tema: 'pedidos' }));
    expect(getPedidosPorAceptar).toHaveBeenCalledTimes(4);
    await correr(20000);
    expect(getPedidosPorAceptar).toHaveBeenCalledTimes(4);
    await correr(10000);
    expect(getPedidosPorAceptar).toHaveBeenCalledTimes(5);
    await act(async () => raiz.unmount());
  });
});
