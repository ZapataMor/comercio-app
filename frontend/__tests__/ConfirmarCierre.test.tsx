/**
 * La pregunta al dueño antes del cierre automático: "sí" deja todo igual y "no"
 * pide la hora de ese día en un reloj del mismo modal.
 * @format
 */

import React from 'react';
import { AppState, Modal, Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { confirmarCierre, getCierresPorConfirmar } from '../src/api';
import ConfirmarCierre, { horasDeCierre } from '../src/components/ConfirmarCierre';
import { avisarCambioDesdePush } from '../src/usePolling';

jest.mock('../src/AuthContext', () => ({ useAuth: () => ({ auth: { token: 't', user: { id: 7 } } }) }));

jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  confirmarCierre: jest.fn(),
  getCierresPorConfirmar: jest.fn(),
}));

const mockToast = { exito: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('../src/Toast', () => ({ useToast: () => mockToast }));

const mockLista = getCierresPorConfirmar as jest.Mock;
const mockConfirmar = confirmarCierre as jest.Mock;

const cierre = {
  id: 3, nombre: 'Arepas Ana', cierra_texto: '8:00 p. m.', segundos: 1100,
  cierra: '20:00', ahora: '19:41', hasta: '08:00',
};

let raiz: ReactTestRenderer.ReactTestRenderer;

async function montar() {
  await act(async () => {
    raiz = ReactTestRenderer.create(<ConfirmarCierre />);
  });
}

const textos = () => raiz.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));
const visible = () => raiz.root.findByType(Modal).props.visible;

async function tocar(texto: string) {
  const nodo = raiz.root.findAll(
    n => typeof n.props.onPress === 'function' && n.findAll(h => h.children.includes(texto)).length > 0,
  )[0];
  await act(async () => {
    nodo.props.onPress();
  });
}

const boton = (etiqueta: string) =>
  raiz.root.findAll(n => n.props.accessibilityLabel === etiqueta && typeof n.props.onPress === 'function')[0];

async function tocarEtiqueta(etiqueta: string) {
  await act(async () => {
    boton(etiqueta).props.onPress();
  });
}

/** En el reloj: la hora de la carátula y luego los minutos. */
async function elegirHora(hhmm: string) {
  const h = Number(hhmm.slice(0, 2));
  await tocarEtiqueta(`Hora ${h % 12 || 12} ${h < 12 ? 'a. m.' : 'p. m.'}`);
  await tocarEtiqueta(`Elegir hora ${hhmm}`);
}

beforeEach(() => {
  jest.clearAllMocks();
  AppState.currentState = 'active';
  mockConfirmar.mockResolvedValue(undefined);
  mockLista.mockResolvedValue([cierre]);
});

afterEach(() => {
  if (raiz) act(() => raiz.unmount());
});

test('sin cierres por confirmar no se ve nada', async () => {
  mockLista.mockResolvedValue([]);
  await montar();
  expect(visible()).toBe(false);
});

test('un push con la app abierta muestra la pregunta sin esperar', async () => {
  mockLista.mockResolvedValue([]);
  await montar();
  expect(visible()).toBe(false);

  mockLista.mockResolvedValue([cierre]);
  await act(async () => {
    avisarCambioDesdePush();
  });

  expect(visible()).toBe(true);
});

test('pregunta por la hora del horario y el botón atrás no lo cierra', async () => {
  await montar();

  expect(textos()).toContain('¿Cierras a las 8:00 p. m.?');
  act(() => raiz.root.findByType(Modal).props.onRequestClose());
  expect(visible()).toBe(true);
});

test('"sí" confirma sin hora y cierra el modal', async () => {
  await montar();

  await tocar('Sí, cierro a esa hora');

  expect(mockConfirmar).toHaveBeenCalledWith('t', 3, null);
  expect(visible()).toBe(false);
});

test('"no" muestra un reloj en el mismo modal y guarda la hora solo para hoy', async () => {
  await montar();

  await tocar('No, cerraré a otra hora');
  expect(visible()).toBe(true);
  expect(mockConfirmar).not.toHaveBeenCalled();

  await elegirHora('21:30');
  expect(textos().join(' ')).toContain('Hoy cierra a las 9:30 p. m.');
  expect(textos().join(' ')).toContain('tu horario automático no cambia');

  await tocar('Guardar hora');

  expect(mockConfirmar).toHaveBeenCalledWith('t', 3, '21:30');
  expect(visible()).toBe(false);
});

test('no deja guardar hasta elegir hora y minutos, y apaga las horas que no se aceptan', async () => {
  await montar();
  await tocar('No, cerraré a otra hora');
  const guardar = () =>
    raiz.root.findAll(
      n => typeof n.props.onPress === 'function' && n.findAll(h => h.children.includes('Guardar hora')).length > 0,
    )[0];
  expect(guardar().props.disabled).toBe(true);

  // Abre en p. m., como el cierre de las 8:00 p. m.; hasta las 8:00 a. m. del día siguiente.
  expect(boton('Hora 9 p. m.').props.disabled).toBe(false);
  await tocarEtiqueta('Hora 7 p. m.');
  expect(boton('Elegir hora 19:40').props.disabled).toBe(true);
  expect(boton('Elegir hora 19:45').props.disabled).toBe(false);
  expect(guardar().props.disabled).toBe(true);
});

test('las horas del reloj van de después de ahora hasta el límite, pasando la medianoche', () => {
  const horas = horasDeCierre('19:41', '08:00');
  expect(horas).toContain('19:45');
  expect(horas).not.toContain('19:40');
  expect(horas).toContain('00:00');
  expect(horas).toContain('08:00');
  expect(horas).not.toContain('08:05');
  expect(horas).not.toContain('12:00');
  // Sin datos del servidor, todas las horas de 5 en 5 minutos.
  expect(horasDeCierre()).toHaveLength(288);
});

test('si el servidor rechaza la hora sigue abierto y dice por qué', async () => {
  mockConfirmar.mockRejectedValue(new Error('Esa hora ya pasó.'));
  await montar();
  await tocar('No, cerraré a otra hora');
  await elegirHora('21:30');

  await tocar('Guardar hora');

  expect(visible()).toBe(true);
  expect(textos()).toContain('Esa hora ya pasó.');
});

test('volver regresa a la pregunta', async () => {
  await montar();
  await tocar('No, cerraré a otra hora');

  await tocar('Volver');

  expect(textos()).toContain('Sí, cierro a esa hora');
});
