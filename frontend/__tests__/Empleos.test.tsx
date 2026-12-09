/**
 * Empleos: el pago en palabras, la lista de Explorar → «Empleos», «Me
 * postulo» en el detalle, lo que ve quien publicó la vacante y, al publicarla,
 * «¿Dónde se trabaja?» → «En mi negocio».
 * @format
 */
import React from 'react';
import { Text, TextInput } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Empleo, EmpleoResumen, getEmpleo, getEmpleos, getNegocios, postularmeEmpleo, retirarPostulacion } from '../src/api';
import { publicadaTexto, salarioTexto, vacantesTexto, venceTexto } from '../src/empleos';
import BarrioSelect from '../src/components/BarrioSelect';
import EditarEmpleoScreen from '../src/screens/EditarEmpleoScreen';
import EmpleoScreen from '../src/screens/EmpleoScreen';
import ExplorarScreen from '../src/screens/ExplorarScreen';

const mockSesion: { auth: any } = { auth: { token: 't', user: { id: 7, name: 'Ana', roles: ['usuario'], telefono: '3001112233' } } };
const mockNegocios: { negocios: any[] } = { negocios: [] };
const mockConfirmar = jest.fn();
const mockToast = { exito: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
// La barra de catálogos (con «Más» y "Mi perfil") tiene su propia prueba.
jest.mock('../src/components/BarraCatalogo', () => ({
  ...jest.requireActual('../src/components/BarraCatalogo'),
  __esModule: true,
  default: () => null,
}));
jest.mock('../src/AuthContext', () => ({ useAuth: () => mockSesion }));
jest.mock('../src/NegocioContext', () => ({ useNegocio: () => mockNegocios }));
jest.mock('../src/components/Confirmacion', () => ({ useConfirmar: () => mockConfirmar }));
jest.mock('../src/Toast', () => ({ useToast: () => mockToast }));
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getNegocios: jest.fn(),
  getEmpleos: jest.fn(),
  getEmpleo: jest.fn(),
  postularmeEmpleo: jest.fn(),
  retirarPostulacion: jest.fn(),
  getBarrios: jest.fn().mockResolvedValue([]),
}));
jest.mock('../src/usePolling', () => ({
  ...jest.requireActual('../src/usePolling'),
  useEnVivo: jest.fn(),
  usePolling: jest.fn(),
}));

function empleo(id: number, cambios: Partial<Empleo> = {}): Empleo {
  return {
    id, area: 'ventas', titulo: `Cajero ${id}`, empresa: 'Supermercado Mi Barrio', negocio_id: null, logo: null,
    jornada: 'completo', salario: 1600000, periodo_pago: 'mes', barrio: 'Centro', vacantes: 1, publicada_at: null,
    me_postule: false, descripcion: 'Manejo de caja.', requisitos: null, lugar: null, contacto_nombre: 'Luis',
    contacto_telefono: '3001234567', activa: true, vencida: false, vence_el: null, es_mia: false, postulaciones: null,
    lista_postulaciones: null, mi_postulacion: null, ...cambios,
  };
}

const espera = () => act(async () => { await new Promise<void>(r => setTimeout(() => r(), 20)); });
const textos = (raiz: ReactTestRenderer.ReactTestRenderer) => raiz.root.findAllByType(Text).map(t => t.props.children).flat().join('|');
const boton = (raiz: ReactTestRenderer.ReactTestRenderer, texto: string) =>
  raiz.root.findAll(n => n.props.onPress && n.findAllByType(Text).some(t => t.props.children === texto))[0];

beforeEach(() => jest.clearAllMocks());

test('el pago, las vacantes y cuándo se publicó, en palabras', () => {
  expect(salarioTexto({ salario: 1500000, periodo_pago: 'mes' })).toBe('$1.500.000 al mes');
  expect(salarioTexto({ salario: 60000, periodo_pago: 'dia' })).toBe('$60.000 el día');
  expect(salarioTexto({ salario: null, periodo_pago: null })).toBe('Pago a convenir');
  expect(vacantesTexto(1)).toBe('1 vacante');
  expect(vacantesTexto(3)).toBe('3 vacantes');
  const ahora = new Date(2026, 11, 6, 12, 0);
  expect(publicadaTexto(new Date(2026, 11, 6, 11, 40).toISOString(), ahora)).toBe('Publicada hace un momento');
  expect(publicadaTexto(new Date(2026, 11, 6, 10, 0).toISOString(), ahora)).toBe('Publicada hace 2 horas');
  expect(publicadaTexto(new Date(2026, 11, 5, 9, 0).toISOString(), ahora)).toBe('Publicada ayer');
  expect(publicadaTexto(new Date(2026, 11, 1, 9, 0).toISOString(), ahora)).toBe('Publicada hace 5 días');
  expect(venceTexto(new Date(2026, 11, 18, 12, 0).toISOString(), ahora)).toBe('Le quedan 12 días');
  expect(venceTexto(new Date(2026, 11, 6, 20, 0).toISOString(), ahora)).toBe('Le queda 1 día');
  expect(venceTexto(new Date(2026, 11, 5, 12, 0).toISOString(), ahora)).toBe('Vencida');
});

test('Explorar en Empleos lista las vacantes, filtra por área y abre el detalle', async () => {
  (getEmpleos as jest.Mock).mockResolvedValue({
    empleos: [
      empleo(1, { titulo: 'Cajero(a)', me_postule: true }) as EmpleoResumen,
      empleo(2, { area: 'domicilios', titulo: 'Domiciliario con moto', jornada: 'dias', salario: 60000, periodo_pago: 'dia' }) as EmpleoResumen,
    ],
    pagina: 1, ultimaPagina: 1, total: 2,
  });
  const navigation = { navigate: jest.fn(), setParams: jest.fn() };
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(
      <ExplorarScreen navigation={navigation as any} route={{ key: 'e', name: 'Explorar', params: { seccion: 'empleos' } } as any} />,
    );
  });
  await espera();

  expect(getNegocios).not.toHaveBeenCalled();
  expect(getEmpleos).toHaveBeenLastCalledWith('t', { area: null, buscar: '' });
  expect(textos(raiz)).toContain('Cajero(a)');
  expect(textos(raiz)).toContain('$60.000 el día');
  expect(textos(raiz)).toContain('Por días');
  expect(textos(raiz)).toContain('Postulado');

  const pestana = raiz.root.findAll(n => n.props.accessibilityRole === 'tab' && n.findAllByType(Text).some(t => t.props.children === 'Domicilios'))[0];
  await act(async () => pestana.props.onPress());
  await espera();
  expect(getEmpleos).toHaveBeenLastCalledWith('t', { area: 'domicilios', buscar: '' });

  const tarjeta = raiz.root.findAll(n => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Cajero(a)') && n.props.onPress)[0];
  await act(async () => tarjeta.props.onPress());
  expect(navigation.navigate).toHaveBeenLastCalledWith('Empleo', { id: 1, titulo: 'Cajero(a)' });

  await act(async () => boton(raiz, '¿Buscas personal?').props.onPress());
  expect(navigation.navigate).toHaveBeenLastCalledWith('MisEmpleos');
  await act(async () => boton(raiz, 'Mis postulaciones').props.onPress());
  expect(navigation.navigate).toHaveBeenLastCalledWith('MisPostulaciones');
  act(() => raiz.unmount());
});

async function abrirDetalle(e: Empleo) {
  (getEmpleo as jest.Mock).mockResolvedValue(e);
  const navigation = { navigate: jest.fn(), setOptions: jest.fn(), goBack: jest.fn() };
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(<EmpleoScreen navigation={navigation as any} route={{ key: 'e', name: 'Empleo', params: { id: e.id } } as any} />);
  });
  await espera();
  return { raiz, navigation };
}

test('«Me postulo» pide el celular y un mensaje, y luego deja retirarse', async () => {
  const { raiz } = await abrirDetalle(empleo(5, { requisitos: 'Bachiller.' }));
  expect(textos(raiz)).toContain('$1.600.000 al mes');
  expect(textos(raiz)).toContain('Bachiller.');

  await act(async () => boton(raiz, 'Me postulo').props.onPress());
  const [celular, mensaje] = raiz.root.findAllByType(TextInput);
  // Trae el celular de la cuenta.
  expect(celular.props.value).toBe('3001112233');
  await act(async () => celular.props.onChangeText('12'));
  await act(async () => boton(raiz, 'Enviar postulación').props.onPress());
  expect(postularmeEmpleo).not.toHaveBeenCalled();
  expect(textos(raiz)).toContain('El celular debe tener 10 números y empezar por 3.');

  (postularmeEmpleo as jest.Mock).mockResolvedValueOnce(
    empleo(5, { me_postule: true, mi_postulacion: { telefono: '3109876543', mensaje: 'Tengo experiencia', fecha: new Date().toISOString() } }),
  );
  await act(async () => celular.props.onChangeText('3109876543'));
  await act(async () => mensaje.props.onChangeText('  Tengo experiencia  '));
  await act(async () => boton(raiz, 'Enviar postulación').props.onPress());
  expect(postularmeEmpleo).toHaveBeenLastCalledWith('t', 5, '3109876543', 'Tengo experiencia');
  expect(mockToast.exito).toHaveBeenCalledWith('¡Te postulaste!', expect.any(String));
  expect(textos(raiz)).toContain('Retirar postulación');

  (retirarPostulacion as jest.Mock).mockResolvedValueOnce(empleo(5));
  await act(async () => boton(raiz, 'Retirar postulación').props.onPress());
  expect(retirarPostulacion).toHaveBeenLastCalledWith('t', 5);
  expect(boton(raiz, 'Me postulo')).toBeTruthy();
  act(() => raiz.unmount());
});

test('una vacante pausada no deja postularse, y quien publica ve a los postulados', async () => {
  const pausada = await abrirDetalle(empleo(6, { activa: false }));
  expect(textos(pausada.raiz)).toContain('Vacante pausada');
  expect(boton(pausada.raiz, 'Me postulo')).toBeUndefined();
  act(() => pausada.raiz.unmount());

  const mia = await abrirDetalle(empleo(7, {
    es_mia: true,
    postulaciones: 1,
    lista_postulaciones: [{ id: 1, nombre: 'Marta Díaz', telefono: '3115550000', mensaje: 'Puedo empezar ya', fecha: null }],
  }));
  expect(textos(mia.raiz)).toContain('Marta Díaz');
  expect(textos(mia.raiz)).toContain('3115550000');
  expect(mia.raiz.root.findAll(n => n.props.accessibilityLabel === 'Escribir por WhatsApp a Marta Díaz').length).toBeGreaterThan(0);
  await act(async () => boton(mia.raiz, 'Editar vacante').props.onPress());
  expect(mia.navigation.navigate).toHaveBeenLastCalledWith('EditarEmpleo', { id: 7 });
  act(() => mia.raiz.unmount());
});

test('sin cuenta, «Me postulo» pide entrar', async () => {
  const sesion = mockSesion.auth;
  mockSesion.auth = null;
  const { raiz } = await abrirDetalle(empleo(8));
  await act(async () => boton(raiz, 'Me postulo').props.onPress());
  expect(mockConfirmar).toHaveBeenCalledWith(expect.objectContaining({ titulo: 'Entra a tu cuenta' }));
  expect(postularmeEmpleo).not.toHaveBeenCalled();
  act(() => raiz.unmount());
  mockSesion.auth = sesion;
});

async function abrirFormulario() {
  const navigation = { navigate: jest.fn(), setOptions: jest.fn(), goBack: jest.fn(), replace: jest.fn(), addListener: jest.fn(() => () => {}) };
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(<EditarEmpleoScreen navigation={navigation as any} route={{ key: 'p', name: 'EditarEmpleo', params: {} } as any} />);
  });
  const barrio = () => raiz.root.findByType(BarrioSelect).props.valor;
  const lugar = () => raiz.root.findAllByType(TextInput).find(t => t.props.placeholder === 'Ej: Calle 12 con carrera 10')!;
  const chip = (texto: string) => raiz.root.findAll(n => n.props.accessibilityRole === 'radio' && n.props.onPress && n.findAllByType(Text).some(t => t.props.children === texto))[0];
  return { raiz, barrio, lugar, chip };
}

function negocio(id: number, nombre: string, cambios: Record<string, unknown> = {}) {
  return { id, nombre, rol: 'propietario', direccion: `Calle ${id} # 10-20`, barrio: 'Centro', lat: 11.38, lng: -72.24, ...cambios };
}

test('«¿Dónde se trabaja?»: sin negocio queda como siempre', async () => {
  mockNegocios.negocios = [];
  const { raiz, chip } = await abrirFormulario();
  expect(textos(raiz)).toContain('¿Dónde se trabaja?');
  expect(textos(raiz)).not.toContain('Otro lugar');
  expect(chip('Otro lugar')).toBeUndefined();
  act(() => raiz.unmount());
});

test('«¿Dónde se trabaja?»: en mi negocio llena el barrio y la dirección, y con varios elijo cuál', async () => {
  const sesion = mockSesion.auth;
  mockSesion.auth = { ...sesion, user: { ...sesion.user, negocios: [{ id: 1, nombre: 'Luna Bar', rol: 'propietario' }, { id: 2, nombre: 'Panadería Sol', rol: 'propietario' }] } };
  mockNegocios.negocios = [
    negocio(1, 'Luna Bar'),
    negocio(2, 'Panadería Sol', { barrio: 'San José', direccion: 'Carrera 7 # 3-15' }),
    // Donde solo trabajo no cuenta como «mi negocio».
    negocio(3, 'Ferretería Ajena', { rol: 'trabajador' }),
  ];
  const { raiz, barrio, lugar, chip } = await abrirFormulario();
  expect(chip('En Ferretería Ajena')).toBeUndefined();
  expect(chip('Otro lugar').props.accessibilityState).toEqual({ selected: true });
  expect(barrio()).toBe('');

  await act(async () => chip('En Luna Bar').props.onPress());
  expect(barrio()).toBe('Centro');
  expect(lugar().props.value).toBe('Calle 1 # 10-20');
  expect(chip('En Luna Bar').props.accessibilityState).toEqual({ selected: true });

  await act(async () => chip('En Panadería Sol').props.onPress());
  expect(barrio()).toBe('San José');
  expect(lugar().props.value).toBe('Carrera 7 # 3-15');
  expect(chip('En Luna Bar').props.accessibilityState).toEqual({ selected: false });

  // Escribir otra dirección a mano lo deja en «Otro lugar».
  await act(async () => lugar().props.onChangeText('Local 4 del centro comercial'));
  expect(chip('Otro lugar').props.accessibilityState).toEqual({ selected: true });
  await act(async () => chip('En Panadería Sol').props.onPress());
  await act(async () => chip('Otro lugar').props.onPress());
  expect(barrio()).toBe('');
  expect(lugar().props.value).toBe('');
  act(() => raiz.unmount());
  mockSesion.auth = sesion;
  mockNegocios.negocios = [];
});
