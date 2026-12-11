/**
 * «Mi llegada» del Inicio del trabajador: una sola tarjeta que cambia según
 * el momento del día (por marcar, trabajando, terminó, descansa).
 */
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import MiLlegada, { horasDespuesDe, textoHora, textoTarde } from '../src/components/MiLlegada';
import { decirSalidaOlvidada, getMiLlegada, marcarConCodigo, marcarLlegada, marcarSalida, MiLlegada as Hoy } from '../src/api';
import EscanerQR, { codigoDeQrSede } from '../src/components/EscanerQR';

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
  decirSalidaOlvidada: jest.fn(),
  marcarConCodigo: jest.fn(),
}));
// La cámara no existe en las pruebas: se reemplaza el escáner por uno que solo guarda sus props.
jest.mock('../src/components/EscanerQR', () => ({
  ...jest.requireActual('../src/components/EscanerQR'),
  __esModule: true,
  default: () => null,
}));

function hoy(extra: Partial<Hoy> = {}): Hoy {
  return {
    estado: 'por_marcar', sede: 'Fábrica', marca_desde: null, entrada_esperada: '7:30 a. m.', salida_esperada: '5:30 p. m.',
    llegada: null, salida: null, minutos_tarde: null, salida_temprano: false, vuelve: null, razon: null, olvido: null, ...extra,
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

test('muy temprano el botón espera y dice desde qué hora puede marcar', async () => {
  (getMiLlegada as jest.Mock).mockResolvedValue(hoy({ marca_desde: '7:00 a. m.' }));
  await montar();
  expect(textos().map(t => t.replace(/\u00a0/g, ' '))).toEqual(expect.arrayContaining(['Hoy entras a las 7:30 a. m.', 'Podrás marcar tu llegada desde las 7:00 a. m.']));
  expect(textos()).not.toContain('Marcar llegada');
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

test('si falta mucho para su salida, pregunta «¿Ya te vas?» antes de marcarla', async () => {
  (getMiLlegada as jest.Mock).mockResolvedValue(hoy({ estado: 'trabajando', llegada: '9:23 a. m.', minutos_tarde: 113, salida_temprano: true }));
  (marcarSalida as jest.Mock).mockResolvedValue({ message: 'Ya quedó', hoy: hoy({ estado: 'termino', llegada: '9:23 a. m.', salida: '9:30 a. m.' }) });
  await montar();
  expect(textos()).toContain('1 h 53 min tarde');

  // Un toque no marca: pregunta. «Todavía no» vuelve al botón.
  await act(async () => { boton('Marcar salida').props.onPress(); });
  expect(marcarSalida).not.toHaveBeenCalled();
  expect(textos()).toEqual(expect.arrayContaining(['¿Ya te vas?', 'Tu salida es a las 5:30 p. m.', 'Sí, ya me voy']));
  await act(async () => { boton('Todavía no me voy').props.onPress(); });
  expect(textos()).not.toContain('¿Ya te vas?');

  await act(async () => { boton('Marcar salida').props.onPress(); });
  await act(async () => { boton('Sí, marcar mi salida').props.onPress(); });
  expect(marcarSalida).toHaveBeenCalledWith('t', 7);
  expect(textos()).toContain('Terminaste por hoy');
});

test('si ayer no marcó la salida, le pregunta a qué hora salió', async () => {
  const olvido = { id: 5, dia: 'ayer', llegada: '7:24 a. m.', salida_esperada: '17:30', salida_esperada_texto: '5:30 p. m.', desde: '07:24' };
  (getMiLlegada as jest.Mock).mockResolvedValue(hoy({ olvido }));
  (decirSalidaOlvidada as jest.Mock).mockResolvedValue({ message: 'Listo: saliste a las 6:00 p. m.', hoy: hoy() });
  await montar();
  expect(textos()).toEqual(expect.arrayContaining(['Ayer no marcaste tu salida', 'Salí a las 5:30 p. m.', 'Otra hora', 'Marcar llegada']));

  // «Otra hora» muestra las horas para tocar una; desaparece al guardarla.
  await act(async () => { boton('Elegir otra hora').props.onPress(); });
  expect(textos()).toContain('6:00 p. m.');
  await act(async () => { boton('Salí a las 6:00 p. m.').props.onPress(); });
  expect(decirSalidaOlvidada).toHaveBeenCalledWith('t', 7, 5, '18:00');
  expect(textos()).not.toContain('Ayer no marcaste tu salida');
});

test('las horas se dicen como en el resto de la app', () => {
  expect(textoHora('07:05')).toBe('7:05 a. m.');
  expect(textoHora('00:30')).toBe('12:30 a. m.');
  expect(textoHora('17:30')).toBe('5:30 p. m.');
  expect(horasDespuesDe('22:40').slice(0, 3)).toEqual(['23:00', '23:30']);
  expect(horasDespuesDe('07:24')[0]).toBe('07:30');
  expect([textoTarde(20), textoTarde(60), textoTarde(113)]).toEqual(['20 min tarde', '1 h tarde', '1 h 53 min tarde']);
});

test('un festivo dice por qué descansa', async () => {
  (getMiLlegada as jest.Mock).mockResolvedValue(hoy({ estado: 'descansa', razon: 'Festivo: Navidad', vuelve: 'mañana a las 7:30 a. m.' }));
  await montar();
  expect(textos()).toEqual(expect.arrayContaining(['Hoy descansas', 'Festivo: Navidad', 'Vuelves mañana a las 7:30 a. m.']));
});

test('el día de descanso dice cuándo vuelve', async () => {
  (getMiLlegada as jest.Mock).mockResolvedValue(hoy({ estado: 'descansa', vuelve: 'mañana a las 7:30 a. m.' }));
  await montar();
  expect(textos()).toEqual(expect.arrayContaining(['Hoy descansas', 'Vuelves mañana a las 7:30 a. m.', 'Vine a trabajar hoy ›']));
});

test('si su sede pide el código, el botón abre la cámara y marca con lo que escanea', async () => {
  (getMiLlegada as jest.Mock).mockResolvedValue(hoy({ con_codigo: true }));
  (marcarConCodigo as jest.Mock).mockResolvedValue({
    message: '¡Listo! Ya quedó tu llegada. 📍 Taller',
    negocio_id: 7,
    hoy: hoy({ con_codigo: true, estado: 'trabajando', llegada: '7:24 a. m.', minutos_tarde: 0 }),
  });
  await montar();
  expect(textos()).toEqual(expect.arrayContaining(['Escanear el código', 'Está en la pantalla de la sede.']));
  const escaner = () => raiz.root.findByType(EscanerQR);
  expect(escaner().props.visible).toBe(false);

  await act(async () => { boton('Escanear el código de la sede para marcar la llegada').props.onPress(); });
  expect(marcarLlegada).not.toHaveBeenCalled();
  expect(escaner().props.visible).toBe(true);
  expect(escaner().props.titulo).toBe('Escanea para marcar tu llegada');

  await act(async () => { escaner().props.onCodigo('vitrina-sede:3-ABCDEF123456'); });
  expect(marcarConCodigo).toHaveBeenCalledWith('t', 'vitrina-sede:3-ABCDEF123456', 'llegada');
  expect(escaner().props.visible).toBe(false);
  expect(textos()).toEqual(expect.arrayContaining(['Llegaste 7:24 a. m.', 'Escanear para salir · 5:30 p. m.']));
  expect(mockToast.exito).toHaveBeenCalledWith('Llegada marcada', '¡Listo! Ya quedó tu llegada. 📍 Taller');
});

test('si la cámara no lee el QR, escribe el código corto de la pantalla', async () => {
  (getMiLlegada as jest.Mock).mockResolvedValue(hoy({ con_codigo: true }));
  (marcarConCodigo as jest.Mock).mockResolvedValue({
    message: '¡Listo! Ya quedó tu llegada. 📍 Taller',
    negocio_id: 7,
    hoy: hoy({ con_codigo: true, estado: 'trabajando', llegada: '7:24 a. m.', minutos_tarde: 0 }),
  });
  await montar();
  const escaner = () => raiz.root.findByType(EscanerQR);
  await act(async () => { boton('Escanear el código de la sede para marcar la llegada').props.onPress(); });
  expect(escaner().props.otro.texto).toBe('Escribir el código');

  await act(async () => { escaner().props.otro.onPress(); });
  expect(escaner().props.visible).toBe(false);
  const campo = () => raiz.root.findByProps({ accessibilityLabel: 'Código de la pantalla de la sede' });
  expect(textos()).not.toContain('Escanear el código');

  // Con menos de 6 letras no deja marcar; en minúsculas se vuelve mayúsculas.
  await act(async () => { campo().props.onChangeText('k7p 2m'); });
  expect(campo().props.value).toBe('K7P 2M');
  const marcarEscrito = () => raiz.root.find(n => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function'
    && n.findAllByType(Text).some(t => t.props.children === 'Marcar mi llegada'));
  expect(marcarEscrito().props.disabled).toBe(true);

  await act(async () => { campo().props.onChangeText('k7p 2m4'); });
  await act(async () => { marcarEscrito().props.onPress(); });
  expect(marcarConCodigo).toHaveBeenCalledWith('t', 'K7P 2M4', 'llegada');
  expect(textos()).toEqual(expect.arrayContaining(['Llegaste 7:24 a. m.']));
  expect(raiz.root.findAllByProps({ accessibilityLabel: 'Código de la pantalla de la sede' })).toHaveLength(0);
});

test('solo acepta el QR de la pantalla de la sede', () => {
  expect(codigoDeQrSede(' vitrina-sede:15-1a2b3c4d5e6f ')).toBe('vitrina-sede:15-1a2b3c4d5e6f');
  expect(codigoDeQrSede('vitrina-web:ABCDEFGH')).toBeNull();
  expect(codigoDeQrSede('vitrina-sede:15-123')).toBeNull();
  expect(codigoDeQrSede('https://otra-cosa.com')).toBeNull();
});
