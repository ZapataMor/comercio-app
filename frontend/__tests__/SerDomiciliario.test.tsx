/**
 * «Ser domiciliario»: no se envía sin la placa y las siete fotos, y según la
 * revisión se ve la espera, qué corregir o el paso a «Mis entregas».
 * @format
 */
import { pick } from '@react-native-documents/picker';
import React from 'react';
import { Text, TextInput } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { enviarRegistroDomiciliario, getRegistroDomiciliario } from '../src/api';
import SerDomiciliarioScreen from '../src/screens/SerDomiciliarioScreen';

const mockSesion: any = { auth: null, actualizarUsuario: jest.fn() };
const mockNavegacion = { addListener: jest.fn((..._a: unknown[]) => () => {}), dispatch: jest.fn() };
const mockConfirmar = jest.fn();
const mockToast = { exito: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('@react-native-documents/picker', () => ({ pick: jest.fn(), types: { images: 'image/*' }, isErrorWithCode: () => false, errorCodes: {} }));
jest.mock('../src/AuthContext', () => ({ useAuth: () => mockSesion }));
jest.mock('../src/components/Confirmacion', () => ({ useConfirmar: () => mockConfirmar }));
jest.mock('@react-navigation/native', () => ({ ...jest.requireActual('@react-navigation/native'), useNavigation: () => mockNavegacion }));
jest.mock('../src/Toast', () => ({ useToast: () => mockToast }));
jest.mock('../src/components/mascota/CargaMascota', () => () => null);
jest.mock('../src/RootNavigation', () => ({ abrirEntregas: jest.fn() }));
jest.mock('../src/useLectura', () => ({ useLectura: (f: () => void) => require('react').useEffect(f, [f]) }));
jest.mock('../src/usePolling', () => ({ usePolling: jest.fn() }));
jest.mock('../src/api', () => ({ ...jest.requireActual('../src/api'), getRegistroDomiciliario: jest.fn(), enviarRegistroDomiciliario: jest.fn() }));

const usuario = { id: 7, name: 'Ana', apellidos: 'Ruiz', telefono: '3001112233', roles: ['usuario'] };
const CLAVES = ['persona', 'cedula_frente', 'cedula_atras', 'placa', 'frente', 'lado', 'atras'];
const fotos = Object.fromEntries(CLAVES.map(k => [k, `/api/domiciliarios/1/foto/${k}`]));

let arbol: ReactTestRenderer.ReactTestRenderer;
async function abrir(registro: any, user: any = usuario) {
  mockSesion.auth = { token: 't', user };
  (getRegistroDomiciliario as jest.Mock).mockResolvedValue({ registro, user });
  await act(async () => {
    arbol = ReactTestRenderer.create(<SerDomiciliarioScreen navigation={{ navigate: jest.fn() } as any} route={{} as any} />);
  });
}
const textos = () => arbol.root.findAllByType(Text).map(t => [t.props.children].flat().join('')).join('\n');
const tocar = (etiqueta: string) =>
  act(async () => {
    await arbol.root.findAll(n => n.props.accessibilityLabel === etiqueta && !!n.props.onPress)[0].props.onPress();
  });

beforeEach(() => jest.clearAllMocks());
afterEach(() => act(() => arbol.unmount()));

test('pide cada foto y la placa antes de enviar', async () => {
  await abrir(null);
  await tocar('Enviar mis datos');
  expect(mockToast.error).toHaveBeenLastCalledWith('Falta una foto', 'Pon la foto: Tu cara.');

  const titulos = ['Tu cara', 'Cédula por delante', 'Cédula por detrás', 'Foto de la placa', 'Por el frente', 'Por un lado', 'Por detrás'];
  for (const [i, t] of titulos.entries()) {
    (pick as jest.Mock).mockResolvedValue([{ uri: `file://${CLAVES[i]}.jpg` }]);
    await tocar(`${t}: elegir del celular`);
  }
  await tocar('Enviar mis datos');
  expect(mockToast.error).toHaveBeenLastCalledWith('Revisa la placa', expect.any(String));
  expect(enviarRegistroDomiciliario).not.toHaveBeenCalled();

  (enviarRegistroDomiciliario as jest.Mock).mockResolvedValue({ registro: { placa: 'ABC12D', estado: 'pendiente', motivo: null, fotos }, user: usuario, message: 'ok' });
  await act(async () => arbol.root.findByType(TextInput).props.onChangeText('abc-12d'));
  await tocar('Enviar mis datos');
  expect(enviarRegistroDomiciliario).toHaveBeenCalledWith('t', 'ABC12D', Object.fromEntries(CLAVES.map(k => [k, `file://${k}.jpg`])));
  expect(textos()).toContain('Estamos revisando tus datos');
});

test('si le piden corregir ve el motivo y envía solo la foto nueva', async () => {
  await abrir({ placa: 'ABC12D', estado: 'rechazado', motivo: 'Sales con gorra', fotos });
  expect(textos()).toContain('Sales con gorra');
  await tocar('Corregir mis datos');
  (pick as jest.Mock).mockResolvedValue([{ uri: 'file://cara2.jpg' }]);
  await tocar('Tu cara: elegir del celular');
  (enviarRegistroDomiciliario as jest.Mock).mockResolvedValue({ registro: { placa: 'ABC12D', estado: 'pendiente', motivo: null, fotos }, user: usuario, message: 'ok' });
  await tocar('Guardar y enviar');
  expect(enviarRegistroDomiciliario).toHaveBeenCalledWith('t', 'ABC12D', { persona: 'file://cara2.jpg' });
});

test('ya aprobado pasa a sus entregas', async () => {
  await abrir({ placa: 'ABC12D', estado: 'aprobado', motivo: null, fotos }, { ...usuario, roles: ['usuario', 'domiciliario'] });
  expect(textos()).toContain('¡Ya eres domiciliario!');
  await tocar('Ir a mis entregas');
  expect(require('../src/RootNavigation').abrirEntregas).toHaveBeenCalled();
});

test('con fotos puestas sin enviar, salir pregunta primero', async () => {
  await abrir(null);
  const salir = () => {
    const e = { preventDefault: jest.fn(), data: { action: { type: 'GO_BACK' } } };
    (mockNavegacion.addListener.mock.calls.at(-1)![1] as (x: typeof e) => void)(e);
    return e;
  };
  expect(salir().preventDefault).not.toHaveBeenCalled();
  (pick as jest.Mock).mockResolvedValue([{ uri: 'file:///cara.jpg' }]);
  await tocar('Tu cara: elegir del celular');
  expect(salir().preventDefault).toHaveBeenCalled();
  expect(mockConfirmar).toHaveBeenCalledWith(expect.objectContaining({ titulo: '¿Salir sin guardar?' }));
});
