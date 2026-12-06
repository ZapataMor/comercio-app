/**
 * Actividades: cuándo se hacen en palabras, la lista de Explorar → Más →
 * «Actividades» y el «Me uno» del detalle.
 * @format
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { cuandoTexto, cuposTexto, diasTexto, fechaTexto, horaTexto, precioTexto, proximaTexto } from '../src/actividades';
import { Actividad, ActividadResumen, getActividad, getActividades, getNegocios, unirmeActividad } from '../src/api';
import ActividadScreen from '../src/screens/ActividadScreen';
import ExplorarScreen from '../src/screens/ExplorarScreen';

const mockSesion: { auth: any } = { auth: { token: 't', user: { id: 7, name: 'Ana', roles: ['usuario'] } } };
const mockConfirmar = jest.fn();
const mockToast = { exito: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
// La barra de catálogos (con «Más» y "Mi perfil") tiene su propia prueba.
jest.mock('../src/components/BarraCatalogo', () => ({
  ...jest.requireActual('../src/components/BarraCatalogo'),
  __esModule: true,
  default: () => null,
}));
jest.mock('../src/components/Mapa', () => ({ MapaVitrina: () => null, PinEntrega: () => null, vistaDe: () => ({}), ZOOM: { barrio: 15 } }));
jest.mock('../src/AuthContext', () => ({ useAuth: () => mockSesion }));
jest.mock('../src/components/Confirmacion', () => ({ useConfirmar: () => mockConfirmar }));
jest.mock('../src/Toast', () => ({ useToast: () => mockToast }));
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getNegocios: jest.fn(),
  getActividades: jest.fn(),
  getActividad: jest.fn(),
  unirmeActividad: jest.fn(),
}));
jest.mock('../src/usePolling', () => ({
  ...jest.requireActual('../src/usePolling'),
  useEnVivo: jest.fn(),
  usePolling: jest.fn(),
}));

function actividad(id: number, cambios: Partial<Actividad> = {}): Actividad {
  return {
    id, tipo: 'trote', titulo: `Trote ${id}`, fecha: null, dias: [2, 4], hora: '05:30', proxima: null,
    lugar: 'Parque Simón Bolívar', barrio: 'Centro', lat: null, lng: null, precio: null, cupo: null,
    participantes: 3, foto: null, me_uni: false, descripcion: 'Cinco kilómetros suaves.', contacto_nombre: 'Luis',
    contacto_telefono: '3001234567', activa: true, ya_paso: false, es_mia: false, lista_participantes: null,
    publicada_at: null, ...cambios,
  };
}

const espera = () => act(async () => { await new Promise<void>(r => setTimeout(() => r(), 20)); });
const textos = (raiz: ReactTestRenderer.ReactTestRenderer) => raiz.root.findAllByType(Text).map(t => t.props.children).flat().join('|');

beforeEach(() => jest.clearAllMocks());

test('cuándo se hace, en palabras', () => {
  expect(horaTexto('05:30')).toBe('5:30 a. m.');
  expect(horaTexto('18:00')).toBe('6:00 p. m.');
  expect(horaTexto('12:15')).toBe('12:15 p. m.');
  expect(diasTexto([4, 2])).toBe('Martes y jueves');
  expect(diasTexto([1, 2, 3, 4, 5])).toBe('Lunes a viernes');
  expect(diasTexto([1, 3, 5])).toBe('Lunes, miércoles y viernes');
  expect(diasTexto([7])).toBe('Cada domingo');
  expect(diasTexto([1, 2, 3, 4, 5, 6, 7])).toBe('Todos los días');
  const ahora = new Date(2026, 11, 7, 10, 0); // lunes 7 de diciembre de 2026
  expect(fechaTexto('2026-12-13', ahora)).toBe('Domingo 13 de diciembre');
  expect(fechaTexto('2027-01-24', ahora)).toBe('Domingo 24 de enero de 2027');
  expect(cuandoTexto({ fecha: null, dias: [2, 4], hora: '05:30' })).toBe('Martes y jueves · 5:30 a. m.');
  expect(proximaTexto(new Date(2026, 11, 7, 19).toISOString(), ahora)).toBe('Hoy');
  expect(proximaTexto(new Date(2026, 11, 8, 6).toISOString(), ahora)).toBe('Mañana');
  expect(proximaTexto(new Date(2026, 11, 12, 6).toISOString(), ahora)).toBe('El sábado');
  expect(proximaTexto(new Date(2027, 0, 24, 5).toISOString(), ahora)).toBe('24 de enero');
});

test('precio y cupos', () => {
  expect(precioTexto(null)).toBe('Gratis');
  expect(precioTexto(3000)).toBe('$3.000');
  expect(cuposTexto({ participantes: 0, cupo: null })).toBe('Sé el primero en unirte');
  expect(cuposTexto({ participantes: 1, cupo: 10 })).toBe('1 va · quedan 9 cupos');
  expect(cuposTexto({ participantes: 9, cupo: 10 })).toBe('9 van · queda 1 cupo');
  expect(cuposTexto({ participantes: 10, cupo: 10 })).toBe('Sin cupos');
});

test('Explorar en Actividades lista los planes, filtra por tipo y abre el detalle', async () => {
  (getActividades as jest.Mock).mockResolvedValue({
    actividades: [actividad(1, { titulo: 'Trote al amanecer', me_uni: true }), actividad(2, { tipo: 'baile', titulo: 'Bailoterapia', precio: 3000 }) as ActividadResumen],
    pagina: 1, ultimaPagina: 1, total: 2,
  });
  const navigation = { navigate: jest.fn(), setParams: jest.fn() };
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(
      <ExplorarScreen navigation={navigation as any} route={{ key: 'e', name: 'Explorar', params: { seccion: 'actividades' } } as any} />,
    );
  });
  await espera();

  expect(getNegocios).not.toHaveBeenCalled();
  expect(getActividades).toHaveBeenLastCalledWith('t', { tipo: null, buscar: '' });
  expect(textos(raiz)).toContain('Trote al amanecer');
  expect(textos(raiz)).toContain('Bailoterapia');
  expect(textos(raiz)).toContain('$3.000');
  expect(textos(raiz)).toContain('Vas');

  const pestana = raiz.root.findAll(n => n.props.accessibilityRole === 'tab' && n.findAllByType(Text).some(t => t.props.children === 'Baile'))[0];
  await act(async () => pestana.props.onPress());
  await espera();
  expect(getActividades).toHaveBeenLastCalledWith('t', { tipo: 'baile', buscar: '' });

  const tarjeta = raiz.root.findAll(n => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Trote al amanecer') && n.props.onPress)[0];
  await act(async () => tarjeta.props.onPress());
  expect(navigation.navigate).toHaveBeenLastCalledWith('Actividad', { id: 1, titulo: 'Trote al amanecer' });

  // «¿Organizas una actividad?» lleva a «Mis actividades».
  const publicar = raiz.root.findAll(n => n.props.onPress && n.findAllByType(Text).some(t => t.props.children === '¿Organizas una actividad?'))[0];
  await act(async () => publicar.props.onPress());
  expect(navigation.navigate).toHaveBeenLastCalledWith('MisActividades');
  act(() => raiz.unmount());
});

async function abrirDetalle(a: Actividad) {
  (getActividad as jest.Mock).mockResolvedValue(a);
  const navigation = { navigate: jest.fn(), setOptions: jest.fn() };
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(<ActividadScreen navigation={navigation as any} route={{ key: 'a', name: 'Actividad', params: { id: a.id, titulo: a.titulo } } as any} />);
  });
  await espera();
  return { raiz, navigation };
}

const boton = (raiz: ReactTestRenderer.ReactTestRenderer, texto: string) =>
  raiz.root.findAll(n => n.props.onPress && n.findAllByType(Text).some(t => t.props.children === texto))[0];

test('«Me uno» y «Ya no voy» en el detalle', async () => {
  const { raiz } = await abrirDetalle(actividad(5, { cupo: 10 }));
  expect(textos(raiz)).toContain('3 van · quedan 7 cupos');

  (unirmeActividad as jest.Mock).mockResolvedValueOnce(actividad(5, { cupo: 10, participantes: 4, me_uni: true }));
  await act(async () => boton(raiz, 'Me uno').props.onPress());
  expect(unirmeActividad).toHaveBeenLastCalledWith('t', 5, true);
  expect(textos(raiz)).toContain('Ya te uniste a esta actividad');

  (unirmeActividad as jest.Mock).mockResolvedValueOnce(actividad(5, { cupo: 10, participantes: 3, me_uni: false }));
  await act(async () => boton(raiz, 'Ya no voy').props.onPress());
  expect(unirmeActividad).toHaveBeenLastCalledWith('t', 5, false);
  expect(boton(raiz, 'Me uno')).toBeTruthy();
  act(() => raiz.unmount());
});

test('sin cupos no deja unirse, y quien organiza ve quiénes van', async () => {
  const llena = await abrirDetalle(actividad(6, { cupo: 3, participantes: 3 }));
  expect(textos(llena.raiz)).toContain('Ya no hay cupos');
  expect(boton(llena.raiz, 'Me uno')).toBeUndefined();
  act(() => llena.raiz.unmount());

  const mia = await abrirDetalle(actividad(7, { es_mia: true, lista_participantes: [{ id: 1, nombre: 'Marta Díaz' }] }));
  expect(textos(mia.raiz)).toContain('Marta Díaz');
  await act(async () => boton(mia.raiz, 'Editar actividad').props.onPress());
  expect(mia.navigation.navigate).toHaveBeenLastCalledWith('EditarActividad', { id: 7 });
  act(() => mia.raiz.unmount());
});

test('sin cuenta, «Me uno» pide entrar', async () => {
  const sesion = mockSesion.auth;
  mockSesion.auth = null;
  const { raiz } = await abrirDetalle(actividad(8));
  await act(async () => boton(raiz, 'Me uno').props.onPress());
  expect(mockConfirmar).toHaveBeenCalledWith(expect.objectContaining({ titulo: 'Entra a tu cuenta' }));
  expect(unirmeActividad).not.toHaveBeenCalled();
  act(() => raiz.unmount());
  mockSesion.auth = sesion;
});
