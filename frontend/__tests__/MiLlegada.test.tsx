/**
 * «Mi llegada» del Inicio del trabajador: una sola tarjeta que cambia según
 * el momento del día (por marcar, trabajando, terminó, descansa).
 */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import MiLlegada from '../src/components/MiLlegada';
import { getMiLlegada, marcarLlegada, marcarSalida, MiLlegada as Hoy } from '../src/api';

const mockToast = { exito: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('../src/Toast', () => ({ useToast: () => mockToast }));
jest.mock('../src/usePolling', () => ({
  ...jest.requireActual('../src/usePolling'),
  usePolling: jest.fn(),
}));
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getMiLlegada: jest.fn(),
  marcarLlegada: jest.fn(),
  marcarSalida: jest.fn(),
}));

function hoy(extra: Partial<Hoy> = {}): Hoy {
  return {
    estado: 'por_marcar', sede: 'Fábrica', entrada_esperada: '7:30 a. m.', salida_esperada: '5:30 p. m.',
    llegada: null, salida: null, minutos_tarde: null, vuelve: null, ...extra,
  };
}

let raiz: ReactTestRenderer.ReactTestRenderer;
const textos = () => raiz.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));
const boton = (nombre: string) => raiz.root.find(n => n.props.accessibilityLabel === nombre && typeof n.props.onPress === 'function');

async function montar() {
  await act(async () => {
    raiz = ReactTestRenderer.create(<MiLlegada token="t" negocioId={7} />);
  });
}

beforeEach(() => jest.clearAllMocks());
afterEach(() => act(() => raiz.unmount()));

test('antes de llegar: su hora, su sede y el botón grande', async () => {
  (getMiLlegada as jest.Mock).mockResolvedValue(hoy());
  await montar();
  expect(getMiLlegada).toHaveBeenCalledWith('t', 7);
  expect(textos()).toEqual(expect.arrayContaining(['Hoy entras a las 7:30 a. m.', '📍 Fábrica', 'Marcar llegada']));
});

test('al marcar la llegada pasa a «Llegaste» y ofrece la salida', async () => {
  (getMiLlegada as jest.Mock).mockResolvedValue(hoy());
  (marcarLlegada as jest.Mock).mockResolvedValue({ message: '¡Listo!', hoy: hoy({ estado: 'trabajando', llegada: '7:24 a. m.', minutos_tarde: 0 }) });
  await montar();
  await act(async () => { boton('Marcar llegada').props.onPress(); });
  expect(marcarLlegada).toHaveBeenCalledWith('t', 7);
  expect(textos()).toEqual(expect.arrayContaining(['Llegaste 7:24 a. m.', 'A tiempo', 'Marcar salida · 5:30 p. m.']));
  expect(mockToast.exito).toHaveBeenCalled();

  (marcarSalida as jest.Mock).mockResolvedValue({ message: 'Ya quedó', hoy: hoy({ estado: 'termino', llegada: '7:24 a. m.', salida: '5:32 p. m.', minutos_tarde: 0 }) });
  await act(async () => { boton('Marcar salida').props.onPress(); });
  expect(textos()).toEqual(expect.arrayContaining(['Terminaste por hoy', 'Llegaste 7:24 a. m. · Saliste 5:32 p. m.']));
});

test('llegar tarde se dice sin regaños y si falla avisa', async () => {
  (getMiLlegada as jest.Mock).mockResolvedValue(hoy({ estado: 'trabajando', llegada: '7:50 a. m.', minutos_tarde: 20 }));
  await montar();
  expect(textos()).toContain('20 min tarde');

  (marcarSalida as jest.Mock).mockRejectedValue(new Error('Sin conexión'));
  await act(async () => { boton('Marcar salida').props.onPress(); });
  expect(mockToast.error).toHaveBeenCalled();
});

test('el día de descanso dice cuándo vuelve', async () => {
  (getMiLlegada as jest.Mock).mockResolvedValue(hoy({ estado: 'descansa', vuelve: 'mañana a las 7:30 a. m.' }));
  await montar();
  expect(textos()).toEqual(expect.arrayContaining(['Hoy descansas', 'Vuelves mañana a las 7:30 a. m.', 'Vine a trabajar hoy ›']));
});
