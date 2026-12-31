/**
 * Transporte (viajes al estilo «propón tu precio»): los textos y cálculos, la
 * portada en Explorar → Más → «Transporte», elegir una oferta en el viaje y
 * los pasos del conductor.
 * @format
 */
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { pick } from '@react-native-documents/picker';
import { Linking, Text, TextInput } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import {
  aceptarOfertaViaje,
  aprobarConductor,
  avanzarViaje,
  documentosConductorRevisados,
  avisarEmergenciaViaje,
  buscarDestinosViaje,
  calcularRuta,
  cotizarViaje,
  getAdminConductores,
  getConductor,
  getDestinosViaje,
  getHistorialViajes,
  getMisSalidas,
  getNegocios,
  getSalidas,
  getAgendadosConductor,
  getGananciasConductor,
  getSolicitudesViaje,
  getViaje,
  getViajeActual,
  getViajesAgendados,
  salirAgendado,
  tomarAgendado,
  guardarConductor,
  ofertarViaje,
  pedirViaje,
  subirPrecioViaje,
  Viaje,
} from '../src/api';
import { hoyColombia, sumarDias } from '../src/citas';
import CalendarioCitas from '../src/components/CalendarioCitas';
import RelojHoras from '../src/components/RelojHoras';
import { avisoDocumentos, isoDesdeTexto, mascaraFecha } from '../src/documentos';
import AdminConductoresScreen from '../src/screens/AdminConductoresScreen';
import { recordatorioTexto } from '../src/salidas';
import { LineaViaje } from '../src/components/PiezasViaje';
import { paletas } from '../src/theme';
import MapaSolicitudes from '../src/components/MapaSolicitudes';
import ConductorScreen from '../src/screens/ConductorScreen';
import ExplorarScreen from '../src/screens/ExplorarScreen';
import GananciasScreen from '../src/screens/GananciasScreen';
import { comparacionTexto, horasPicoTexto, periodoTexto } from '../src/ganancias';
import PedirViajeScreen from '../src/screens/PedirViajeScreen';
import ViajeScreen from '../src/screens/ViajeScreen';
import { miUbicacion, permisoUbicacion, useMiPosicion } from '../src/ubicacion';
import { aumentos, conEmergencia, contraofertas, distanciaTexto, duracionTexto, estadoTexto, estrellasTexto, mensajeCompartir, mensajeParaPersona, redondearPrecio, restanteTexto, vehiculoDescripcion } from '../src/viajes';

const mockSesion: { auth: any } = {
  auth: { token: 't', user: { id: 7, name: 'Ana', apellidos: 'Ruiz', telefono: '3001112233', roles: ['usuario'] } },
  actualizarUsuario: jest.fn(),
} as any;
const mockConfirmar = jest.fn();
const mockToast = { exito: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (efecto: () => void) => require('react').useEffect(efecto, [efecto]),
}));
jest.mock('../src/components/BarraCatalogo', () => ({
  ...jest.requireActual('../src/components/BarraCatalogo'),
  __esModule: true,
  default: () => null,
}));
import { PinEntrega } from '../src/components/Mapa';

jest.mock('../src/components/Mapa', () => ({
  MapaVitrina: ({ children }: any) => children ?? null,
  PinEntrega: () => null,
  PinDomiciliario: () => null,
  PinSolicitud: () => null,
  usePuntoSuave: () => null,
  vistaDe: () => ({}),
  MAICAO: { centro: { lat: 11.3776, lng: -72.2408 } },
  ZOOM: { zona: 13, barrio: 15, puerta: 17 },
}));
jest.mock('@maplibre/maplibre-react-native', () => ({ GeoJSONSource: () => null, Layer: () => null }));
jest.mock('@react-native-documents/picker', () => ({ pick: jest.fn(), types: { images: 'image/*' }, isErrorWithCode: () => false, errorCodes: {} }));
jest.mock('../src/AuthContext', () => ({ useAuth: () => mockSesion }));
jest.mock('../src/components/Confirmacion', () => ({ __esModule: true, default: () => null, useConfirmar: () => mockConfirmar }));
jest.mock('../src/Toast', () => ({ useToast: () => mockToast }));
jest.mock('../src/useSoporte', () => ({ useSoporte: () => ({ disponible: false, horario: '', abrir: jest.fn() }) }));
jest.mock('../src/ubicacion', () => ({
  ...jest.requireActual('../src/ubicacion'),
  permisoUbicacion: jest.fn().mockResolvedValue('denegado'),
  miUbicacion: jest.fn(),
  useCompartirUbicacion: jest.fn(),
  useMiPosicion: jest.fn(() => null),
}));
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getNegocios: jest.fn(),
  getDestinosViaje: jest.fn(),
  buscarDestinosViaje: jest.fn(),
  buscarEnMapa: jest.fn().mockResolvedValue([]),
  cotizarViaje: jest.fn(),
  pedirViaje: jest.fn(),
  ofertarViaje: jest.fn(),
  getViajeActual: jest.fn(),
  getViajesAgendados: jest.fn(),
  getAgendadosConductor: jest.fn(),
  tomarAgendado: jest.fn(),
  getGananciasConductor: jest.fn(),
  salirAgendado: jest.fn(),
  getHistorialViajes: jest.fn(),
  getMisSalidas: jest.fn(),
  getSalidas: jest.fn(),
  getViaje: jest.fn(),
  calcularRuta: jest.fn().mockRejectedValue(new Error('sin ruta')),
  aceptarOfertaViaje: jest.fn(),
  subirPrecioViaje: jest.fn(),
  avanzarViaje: jest.fn(),
  getConductor: jest.fn(),
  getSolicitudesViaje: jest.fn(),
  guardarConductor: jest.fn(),
  getAdminConductores: jest.fn(),
  aprobarConductor: jest.fn(),
  documentosConductorRevisados: jest.fn(),
  avisarEmergenciaViaje: jest.fn(),
}));
jest.mock('../src/usePolling', () => ({
  ...jest.requireActual('../src/usePolling'),
  useEnVivo: jest.fn(),
  usePolling: jest.fn(),
}));

const conductor = {
  id: 9, nombre: 'Carlos Pérez', telefono: null, vehiculo: 'moto' as const, marca: 'AKT 125', color: 'Negra',
  placa: 'ABC12D', estrellas: 4.8, viajes: 120,
};

function viaje(cambios: Partial<Viaje> = {}): Viaje {
  return {
    id: 1, soy: 'pasajero', estado: 'buscando', vehiculo: 'moto',
    origen: { texto: 'Parque principal', lat: 11.38, lng: -72.24 },
    destino: { texto: 'Barrio San José', lat: 11.37, lng: -72.23 },
    distancia_m: 2400, duracion_s: 420, precio_sugerido: 5000, precio_ofrecido: 5000, precio_final: null, precio_maximo: 25000,
    notas: null, expira_at: null, creado_at: null, aceptado_at: null, en_sitio_at: null, inicio_at: null, terminado_at: null,
    cancelado_at: null, cancelado_por: null, motivo_cancelacion: null, ofertas: [], conductor: null, pasajero: null,
    mis_estrellas: null, mi_oferta: null, km_hasta_recogida: null, ...cambios,
  };
}

const espera = () => act(async () => { await new Promise<void>(r => setTimeout(() => r(), 20)); });
const textos = (raiz: ReactTestRenderer.ReactTestRenderer) => raiz.root.findAllByType(Text).map(t => t.props.children).flat(3).join('|');
const boton = (raiz: ReactTestRenderer.ReactTestRenderer, texto: string) =>
  raiz.root.findAll(n => n.props.onPress && n.findAllByType(Text).some(t => [t.props.children].flat(3).join('') === texto))[0];

const hospital = { nombre: 'Hospital', detalle: 'Hospital San José', icono: 'hospital', lat: 11.38151, lng: -72.26625 };

beforeEach(() => {
  jest.clearAllMocks();
  (getDestinosViaje as jest.Mock).mockResolvedValue({ casa: null, recientes: [], lugares: [hospital] });
  (getViajesAgendados as jest.Mock).mockResolvedValue([]);
  (getAgendadosConductor as jest.Mock).mockResolvedValue({ libres: [], mios: [] });
  (getMisSalidas as jest.Mock).mockResolvedValue({ publicadas: [], apartadas: [], municipios: [], cupos_maximos: {} });
  (getSalidas as jest.Mock).mockResolvedValue({ salidas: [], dias: {}, municipios: [] });
});

test('distancias, tiempos, estrellas y precios en palabras', () => {
  expect(distanciaTexto(850)).toBe('850 m');
  expect(distanciaTexto(2350)).toBe('2,4 km');
  expect(distanciaTexto(23000)).toBe('23 km');
  expect(duracionTexto(420)).toBe('7 min');
  expect(duracionTexto(4200)).toBe('1 h 10 min');
  expect(estrellasTexto(4.83)).toBe('4,8');
  expect(estrellasTexto(null)).toBe('Nuevo');
  expect(redondearPrecio(5260)).toBe(5500);
  expect(redondearPrecio(5240)).toBe(5000);
  expect(vehiculoDescripcion({ marca: 'AKT 125', color: 'Negra', placa: 'ABC12D' })).toBe('AKT 125 negra · ABC12D');
  expect(restanteTexto(new Date(10_000 + 95_000).toISOString(), 10_000)).toBe('1:35');
});

test('cada momento del viaje se cuenta distinto al pasajero y al conductor', () => {
  expect(estadoTexto({ estado: 'aceptado', soy: 'pasajero', cancelado_por: null, conductor }).titulo).toBe('Carlos va por ti');
  expect(estadoTexto({ estado: 'en_sitio', soy: 'pasajero', cancelado_por: null, conductor }).titulo).toBe('Carlos llegó');
  expect(estadoTexto({ estado: 'aceptado', soy: 'conductor', cancelado_por: null, pasajero: { nombre: 'Laura Gómez' } }).titulo).toBe('Ve por Laura');
  expect(estadoTexto({ estado: 'cancelado', soy: 'pasajero', cancelado_por: 'sistema' }).texto).toContain('Ningún conductor');
});

test('Transporte en Explorar invita a pedir, muestra el viaje andando y lleva al modo conductor', async () => {
  (getViajeActual as jest.Mock).mockResolvedValue(viaje({ ofertas: [{ id: 3, precio: 5000, minutos: 4, conductor, creada_at: null }] }));
  (getHistorialViajes as jest.Mock).mockResolvedValue([]);
  const navigation = { navigate: jest.fn(), setParams: jest.fn() };
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(
      <ExplorarScreen navigation={navigation as any} route={{ key: 'e', name: 'Explorar', params: { seccion: 'transporte' } } as any} />,
    );
  });
  await espera();

  expect(getNegocios).not.toHaveBeenCalled();
  expect(textos(raiz)).toContain('¿A dónde vas?');
  expect(textos(raiz)).toContain('1 oferta esperando · toca para elegir');

  // Con un viaje buscando, «¿A dónde vas?» lleva a ese viaje en vez de pedir otro.
  const pedir = raiz.root.findAll(n => n.props.accessibilityLabel === 'Pedir un viaje: ¿A dónde vas?' && n.props.onPress)[0];
  await act(async () => pedir.props.onPress());
  expect(navigation.navigate).toHaveBeenLastCalledWith('Viaje', { id: 1 });

  await act(async () => boton(raiz, '¿Tienes moto, motocarro, taxi o camión?').props.onPress());
  expect(navigation.navigate).toHaveBeenLastCalledWith('Conductor', undefined, { pop: true });
  act(() => raiz.unmount());

  // Sin viaje, el vehículo elegido abre el pedido con ese ya puesto.
  (getViajeActual as jest.Mock).mockResolvedValue(null);
  await act(async () => {
    raiz = ReactTestRenderer.create(
      <ExplorarScreen navigation={navigation as any} route={{ key: 'e', name: 'Explorar', params: { seccion: 'transporte' } } as any} />,
    );
  });
  await espera();
  const carro = raiz.root.findAll(n => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Pedir Carro') && n.props.onPress)[0];
  await act(async () => carro.props.onPress());
  expect(navigation.navigate).toHaveBeenLastCalledWith('PedirViaje', { vehiculo: 'carro' });

  // Los sitios de un toque no se repiten aquí: salen al abrir el buscador.
  expect(textos(raiz)).not.toContain('Hospital');
  await act(async () => raiz.root.findAll(n => n.props.accessibilityLabel === 'Pedir un viaje: ¿A dónde vas?' && n.props.onPress)[0].props.onPress());
  expect(navigation.navigate).toHaveBeenLastCalledWith('PedirViaje', { abrir: 'buscar' });
  act(() => raiz.unmount());
});

test('Transporte: el próximo viaje apartado sale arriba y «Programados» abre la lista con cupos', async () => {
  (getViajeActual as jest.Mock).mockResolvedValue(null);
  (getHistorialViajes as jest.Mock).mockResolvedValue([viaje({ estado: 'terminado', soy: 'pasajero' })]);
  const mia = {
    id: 8, soy_conductor: false, estado: 'programada', abierta: true, vehiculo: 'carro', origen: 'Maicao', destino: 'Riohacha', punto_encuentro: 'Terminal',
    sale_at: '2030-01-05T06:00:00-05:00', cupos: 4, apartados: 2, restantes: 2, precio_cupo: 25000, notas: null, motivo_cancelacion: null, conductor,
    mi_reserva: { cupos: 2, notas: null, estado: 'confirmada' }, pasajeros: [],
  };
  (getMisSalidas as jest.Mock).mockResolvedValue({ publicadas: [], apartadas: [mia], municipios: [], cupos_maximos: {} });
  // Uno para más tarde, pero después: no sale hasta tocar «Tienes 1 viaje más».
  (getViajesAgendados as jest.Mock).mockResolvedValueOnce([viaje({ id: 31, estado: 'agendado', soy: 'pasajero', programado_para: '2030-01-06T06:00:00-05:00', conductor: null })]);
  const navigation = { navigate: jest.fn(), setParams: jest.fn() };
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(
      <ExplorarScreen navigation={navigation as any} route={{ key: 'e', name: 'Explorar', params: { seccion: 'transporte' } } as any} />,
    );
  });
  await espera();
  // Quien ya ha viajado no necesita la explicación.
  expect(textos(raiz)).not.toContain('Así de fácil');
  const proximo = raiz.root.findAll(n => n.props.onPress && String(n.props.accessibilityLabel).includes('Maicao → Riohacha'))[0];
  act(() => proximo.props.onPress());
  expect(navigation.navigate).toHaveBeenLastCalledWith('Salida', { id: 8 });
  expect(textos(raiz)).not.toContain('buscando conductor');
  act(() => boton(raiz, 'Tienes 1 viaje más').props.onPress());
  expect(textos(raiz)).toContain('buscando conductor');

  await act(async () => boton(raiz, 'Programados').props.onPress());
  await espera();
  expect(textos(raiz)).toContain('Tus viajes apartados');
  expect(textos(raiz)).not.toContain('¿A dónde vas?');
  act(() => raiz.unmount());
});

test('sin cuenta, pedir un viaje pide entrar', async () => {
  const sesion = mockSesion.auth;
  mockSesion.auth = null;
  const navigation = { navigate: jest.fn(), setParams: jest.fn() };
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(
      <ExplorarScreen navigation={navigation as any} route={{ key: 'e', name: 'Explorar', params: { seccion: 'transporte' } } as any} />,
    );
  });
  const pedir = raiz.root.findAll(n => n.props.accessibilityLabel === 'Pedir un viaje: ¿A dónde vas?' && n.props.onPress)[0];
  await act(async () => pedir.props.onPress());
  expect(mockConfirmar).toHaveBeenCalledWith(expect.objectContaining({ titulo: 'Entra a tu cuenta' }));
  expect(navigation.navigate).not.toHaveBeenCalled();
  expect(getViajeActual).not.toHaveBeenCalled();
  act(() => raiz.unmount());
  mockSesion.auth = sesion;
});

async function abrirPedir(params?: object) {
  (getViajeActual as jest.Mock).mockResolvedValue(null);
  (cotizarViaje as jest.Mock).mockResolvedValue({
    distancia_m: 2400, duracion_s: 420, linea: null, recargo_noche_pct: 20,
    precios: { moto: 3000, motocarro: 5000, taxi: 8000, carro: 9000, carga: 30000 },
    minimos: { moto: 2000, motocarro: 3000, taxi: 5000, carro: 6000, carga: 20000 },
  });
  (pedirViaje as jest.Mock).mockResolvedValue(viaje({ id: 55 }));
  const navigation = { navigate: jest.fn(), replace: jest.fn() };
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(<PedirViajeScreen navigation={navigation as any} route={{ key: 'p', name: 'PedirViaje', params } as any} />);
  });
  await espera();
  return { raiz, navigation };
}
const AQUI = { lat: 11.3776, lng: -72.2408 };

/** Toca «¿En qué te vas?»: el campo crece con los vehículos. */
async function abrirVehiculos(raiz: ReactTestRenderer.ReactTestRenderer) {
  const campo = raiz.root.findAll(n => n.props.accessibilityLabel?.startsWith?.('¿En qué te vas?:') && n.props.onPress)[0];
  const vista = raiz.root.findAll(n => n.instance?.measureInWindow && n.findAll(x => x === campo).length > 0).pop()!;
  (vista.instance as any).measureInWindow = (cb: (...n: number[]) => void) => cb(28, 560, 336, 52);
  await act(async () => campo.props.onPress());
  await act(async () => raiz.root.findAll(n => typeof n.props.onShow === 'function' && n.props.visible)[0].props.onShow());
}

test('pedir en tres toques: a dónde, en qué y pedir, con el precio ya puesto', async () => {
  (permisoUbicacion as jest.Mock).mockResolvedValueOnce('precisa');
  (miUbicacion as jest.Mock).mockResolvedValueOnce(AQUI);
  const { raiz, navigation } = await abrirPedir();

  await act(async () => boton(raiz, 'Hospital').props.onPress());
  await espera();
  expect(cotizarViaje).toHaveBeenCalledWith('t', AQUI, hospital, { para: null, parada: null });
  expect(textos(raiz)).toContain('Te recogemos donde estás');
  expect(textos(raiz)).toContain('De noche cuesta |20| % más. Ya está incluido.');
  expect(boton(raiz, 'Elige en qué te vas').props.disabled).toBe(true);

  await abrirVehiculos(raiz);
  // Todos con su precio, y sin teclado: son pocos para buscar.
  expect(textos(raiz)).toContain('$30.000');
  expect(raiz.root.findAllByType(TextInput)).toHaveLength(0);
  await act(async () => raiz.root.findAll(n => n.props.accessibilityLabel === 'Moto. Económico · 1 persona. $3.000' && n.props.onPress)[0].props.onPress());
  await act(async () => boton(raiz, 'Pedir moto · $3.000').props.onPress());
  expect(pedirViaje).toHaveBeenCalledWith('t', expect.objectContaining({ vehiculo: 'moto', origen: AQUI, destinoTexto: 'Hospital San José', precio: 3000 }));
  expect(navigation.replace).toHaveBeenLastCalledWith('Viaje', { id: 55 });
  act(() => raiz.unmount());
});

test.each([
  ['aproximada', 10],
  ['precisa', 800],
])('con ubicación %s y margen de %i m se pide marcar la recogida en el mapa', async (permiso, margen) => {
  (permisoUbicacion as jest.Mock).mockResolvedValueOnce(permiso);
  (miUbicacion as jest.Mock).mockResolvedValueOnce({ ...AQUI, margen });
  const { raiz } = await abrirPedir({ destino: hospital, vehiculo: 'moto' });
  expect(textos(raiz)).toContain('¿Dónde te recogemos?');
  expect(cotizarViaje).not.toHaveBeenCalled();

  await act(async () => boton(raiz, 'Recógeme aquí').props.onPress());
  await espera();
  expect(cotizarViaje).toHaveBeenCalledTimes(1);
  expect(boton(raiz, 'Pedir moto · $3.000')).toBeTruthy();
  act(() => raiz.unmount());
});

test('«Mi casa» se guarda una vez y después es un toque', async () => {
  (permisoUbicacion as jest.Mock).mockResolvedValue('precisa');
  (miUbicacion as jest.Mock).mockResolvedValue(AQUI);
  const { raiz } = await abrirPedir();
  await act(async () => raiz.root.findAll(n => n.props.accessibilityLabel === 'Ir a Mi casa' && n.props.onPress)[0].props.onPress());
  await act(async () => boton(raiz, 'Estoy en mi casa ahora').props.onPress());
  await espera();
  expect(textos(raiz)).toContain('Cambiar dónde queda mi casa');

  // Estando en la casa no hay viaje que pedir: se dice, sin cotizar.
  await act(async () => raiz.root.findAll(n => n.props.accessibilityLabel === 'Ir a Mi casa' && n.props.onPress)[0].props.onPress());
  await espera();
  expect(textos(raiz)).toContain('son el mismo sitio');
  expect(cotizarViaje).not.toHaveBeenCalled();
  act(() => raiz.unmount());
  (permisoUbicacion as jest.Mock).mockResolvedValue('denegado');
});

test('escribiendo el nombre aparecen los sitios que se llaman así', async () => {
  (buscarDestinosViaje as jest.Mock).mockResolvedValue([{ nombre: 'Ferretería El Tornillo', detalle: 'Carrera 9', icono: 'tienda', lat: 11.3755, lng: -72.2365 }]);
  const { raiz } = await abrirPedir();
  await act(async () => raiz.root.findByType(TextInput).props.onChangeText('tornillo'));
  await act(async () => { await new Promise<void>(r => setTimeout(() => r(), 400)); });
  expect(buscarDestinosViaje).toHaveBeenCalledWith('t', 'tornillo', undefined);
  expect(textos(raiz)).toContain('Ferretería El Tornillo');
  expect(textos(raiz)).toContain('Otro lugar');
  act(() => raiz.unmount());
});

test('si lo buscado queda en otra ciudad se dice en la lista, en el mapa y al conductor', async () => {
  const sitio = { icono: 'tienda', lat: 11.3769, lng: -72.2353 };
  (buscarDestinosViaje as jest.Mock).mockResolvedValue([
    { ...sitio, nombre: 'El Corralito', detalle: 'Maicao', ciudad: 'Maicao', fuera: false },
    { ...sitio, nombre: 'El Corral', detalle: 'Riohacha · Cl. 15', lat: 11.53625, lng: -72.92209, ciudad: 'Riohacha', fuera: true },
  ]);
  const { raiz } = await abrirPedir();
  await act(async () => raiz.root.findByType(TextInput).props.onChangeText('corral'));
  await act(async () => { await new Promise<void>(r => setTimeout(() => r(), 400)); });
  expect(textos(raiz)).toContain('En otra ciudad');
  await act(async () => raiz.root.findAll(n => n.props.accessibilityLabel === 'Ir a El Corral' && n.props.onPress)[0].props.onPress());
  expect(textos(raiz)).toContain('Voy a Riohacha');
  expect(textos(raiz)).not.toContain('Voy aquí');
  expect(raiz.root.findAll(n => n.type === TextInput && n.props.value === 'El Corral, Riohacha')).toHaveLength(1);
  act(() => raiz.unmount());
});

test('lo que se busca queda con su pin en el mapa antes de pedir', async () => {
  (buscarDestinosViaje as jest.Mock).mockResolvedValue([{ nombre: 'El Oriental', detalle: 'Cra. 8, Maicao', icono: 'tienda', lat: 11.3769, lng: -72.2353 }]);
  const { raiz } = await abrirPedir();
  await act(async () => raiz.root.findByType(TextInput).props.onChangeText('oriental'));
  await act(async () => { await new Promise<void>(r => setTimeout(() => r(), 400)); });
  await act(async () => raiz.root.findAll(n => /El Oriental/.test(n.props.accessibilityLabel ?? '') && n.props.onPress)[0].props.onPress());
  expect(textos(raiz)).toContain('Voy aquí');
  expect(raiz.root.findAll(n => n.type === TextInput && n.props.value === 'El Oriental')).toHaveLength(1);
  // El pin buscado queda fijo; escribiendo, la tarjeta deja solo el campo.
  const enlace = (texto: string) => raiz.root.findAll(n => n.props.onPress && n.findAll(h => h.props.children === texto).length > 0).pop();
  expect(raiz.root.findAll(n => n.type === PinEntrega)).toHaveLength(1);
  const campo = raiz.root.findAll(n => n.type === TextInput && n.props.value === 'El Oriental')[0];
  await act(async () => campo.props.onChangeText('Donde Rosa'));
  expect(textos(raiz)).not.toContain('Voy aquí');
  await act(async () => { await new Promise<void>(r => setTimeout(() => r(), 400)); });
  await act(async () => enlace('No está: marcarlo en el mapa')!.props.onPress());
  expect(textos(raiz)).toContain('Voy aquí');
  expect(raiz.root.findAll(n => n.type === PinEntrega)).toHaveLength(0);
  act(() => raiz.unmount());
});

async function abrirViaje(v: Viaje) {
  (getViaje as jest.Mock).mockResolvedValue(v);
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), replace: jest.fn() };
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(<ViajeScreen navigation={navigation as any} route={{ key: 'v', name: 'Viaje', params: { id: v.id } } as any} />);
  });
  await espera();
  return { raiz, navigation };
}

test('para otra persona: su nombre y celular, y se recoge donde está ella', async () => {
  // Sin la casa que guardó otra prueba: vale la del servidor.
  await AsyncStorage.clear();
  const casa = { nombre: 'Mi casa', detalle: null, icono: 'inicio', lat: 11.39, lng: -72.25 };
  (getDestinosViaje as jest.Mock).mockResolvedValue({ casa, recientes: [], lugares: [hospital] });
  (permisoUbicacion as jest.Mock).mockResolvedValueOnce('precisa');
  (miUbicacion as jest.Mock).mockResolvedValueOnce({ ...AQUI, margen: 10 });
  const { raiz } = await abrirPedir({ destino: hospital, vehiculo: 'moto' });
  expect(textos(raiz)).toContain('Para mí');
  await act(async () => raiz.root.findAll(n => n.props.accessibilityLabel === 'Para mí. Cambiar para quién es el viaje' && n.props.onPress)[0].props.onPress());
  const campo = (etiqueta: string) => raiz.root.findAllByType(TextInput).find(t => t.props.accessibilityLabel === etiqueta)!;
  await act(async () => campo('Nombre de quien viaja').props.onChangeText('Rosa Pérez'));
  await act(async () => boton(raiz, 'Seguir').props.onPress());
  expect(textos(raiz)).toContain('Escribe su celular');
  // Pegado desde los contactos, con el 57 y espacios.
  await act(async () => campo('Celular de quien viaja').props.onChangeText('+57 300 999 8877'));
  await act(async () => boton(raiz, 'Seguir').props.onPress());
  expect(textos(raiz)).toContain('¿Dónde recogemos a Rosa?');
  await act(async () => boton(raiz, 'Está en mi casa').props.onPress());
  await espera();
  expect(textos(raiz)).toContain('Para Rosa');
  const pedir = raiz.root.findAll(n => n.props.onPress && n.findAllByType(Text).some(t => [t.props.children].flat(3).join('').startsWith('Pedir')));
  await act(async () => pedir[pedir.length - 1].props.onPress());
  expect(pedirViaje).toHaveBeenCalledWith('t', expect.objectContaining({
    persona: { nombre: 'Rosa Pérez', telefono: '3009998877' }, origen: { lat: 11.39, lng: -72.25 },
  }));
  act(() => raiz.unmount());

  const v = viaje({ estado: 'aceptado', conductor: { ...conductor, telefono: '3115550000' }, precio_final: 5000, para: { nombre: 'Rosa Pérez', telefono: '3009998877' } });
  expect(estadoTexto(v).titulo).toBe('Carlos va por Rosa');
  expect(mensajeParaPersona(v)).toContain('ABC12D');
  expect(mensajeCompartir(v)).toContain('Rosa va en un viaje');
});

test('a otro municipio no se ofrecen moto ni motocarro', async () => {
  const riohacha = { nombre: 'Riohacha', detalle: null, icono: 'bus', lat: 11.544938, lng: -72.915052, municipio: true };
  (getDestinosViaje as jest.Mock).mockResolvedValue({ casa: null, recientes: [], lugares: [hospital], municipios: [riohacha] });
  (permisoUbicacion as jest.Mock).mockResolvedValueOnce('precisa');
  (miUbicacion as jest.Mock).mockResolvedValueOnce({ ...AQUI, margen: 10 });
  const { raiz } = await abrirPedir({ vehiculo: 'moto' });
  (cotizarViaje as jest.Mock).mockResolvedValue({
    distancia_m: 79000, duracion_s: 3500, linea: null, recargo_noche_pct: 0, no_disponibles: ['moto', 'motocarro'],
    precios: { moto: 1, motocarro: 1, taxi: 150000, carro: 160000, carga: 300000 }, minimos: { moto: 1, motocarro: 1, taxi: 90000, carro: 90000, carga: 200000 },
  });
  await act(async () => boton(raiz, 'Otro municipio').props.onPress());
  await act(async () => boton(raiz, 'Riohacha').props.onPress());
  await espera();
  await abrirVehiculos(raiz);
  const radios = raiz.root.findAll(n => n.props.accessibilityRole === 'radio' && n.props.onPress).map(n => n.props.accessibilityLabel as string);
  expect(radios.some(r => r.startsWith('Moto'))).toBe(false);
  expect(radios.some(r => r.startsWith('Taxi'))).toBe(true);
  expect(textos(raiz)).toContain('Elige en qué te vas');
  expect(raiz.root.findAllByType(TextInput).some(t => t.props.placeholder === '¿A qué parte de Riohacha? (opcional)')).toBe(true);
  act(() => raiz.unmount());
});

test('el botón de emergencia llama al 123 y avisa a Vitrina, aunque el aviso falle', async () => {
  const abrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  (avisarEmergenciaViaje as jest.Mock).mockRejectedValue(new Error('sin internet'));
  const { raiz } = await abrirViaje(viaje({ estado: 'en_curso', conductor, precio_final: 5000, policia: { nombre: 'Policía de Maicao', telefono: '3203039689' } }));
  await act(async () => boton(raiz, 'Emergencia').props.onPress());
  expect(textos(raiz)).toContain('ABC12D');
  await act(async () => boton(raiz, 'Llamar al 123').props.onPress());
  expect(abrir).toHaveBeenCalledWith('tel:123');
  expect(avisarEmergenciaViaje).toHaveBeenCalledWith('t', 1);
  await act(async () => boton(raiz, 'Llamar a la Policía de Maicao').props.onPress());
  expect(abrir).toHaveBeenLastCalledWith('tel:3203039689');
  act(() => raiz.unmount());
  abrir.mockRestore();

  expect(conEmergencia(viaje())).toBe(false);
  expect(conEmergencia(viaje({ estado: 'terminado', terminado_at: new Date(Date.now() - 600_000).toISOString() }))).toBe(true);
  expect(conEmergencia(viaje({ estado: 'terminado', terminado_at: new Date(Date.now() - 7200_000).toISOString() }))).toBe(false);
});

test('el pasajero ve las ofertas, sube su precio y elige un conductor', async () => {
  const { raiz } = await abrirViaje(viaje());
  expect(textos(raiz)).toContain('Buscando conductores…');
  expect(textos(raiz)).toContain('¿Nadie responde?');

  (subirPrecioViaje as jest.Mock).mockResolvedValueOnce(
    viaje({ precio_ofrecido: 6000, ofertas: [{ id: 3, precio: 6000, minutos: 4, conductor, creada_at: null }] }),
  );
  await act(async () => boton(raiz, '+ $1.000').props.onPress());
  expect(subirPrecioViaje).toHaveBeenLastCalledWith('t', 1, 6000);
  expect(textos(raiz)).toContain('1 conductor quiere llevarte');
  expect(textos(raiz)).toContain('Carlos Pérez');
  expect(textos(raiz)).toContain('ABC12D');
  expect(textos(raiz)).toContain('llega en 4 min');

  (aceptarOfertaViaje as jest.Mock).mockResolvedValueOnce(
    viaje({ estado: 'aceptado', precio_final: 6000, conductor: { ...conductor, telefono: '3004445566' } }),
  );
  await act(async () => boton(raiz, 'Aceptar').props.onPress());
  expect(aceptarOfertaViaje).toHaveBeenLastCalledWith('t', 1, 3);
  expect(textos(raiz)).toContain('Carlos va por ti');
  expect(textos(raiz)).toContain('Antes de subir, revisa que la placa sea ABC12D.');
  expect(boton(raiz, 'Compartir mi viaje')).toBeTruthy();
  act(() => raiz.unmount());
});

test('el conductor avanza el viaje: ya llegué, empezar y terminar', async () => {
  const base = { soy: 'conductor' as const, precio_final: 6000, pasajero: { id: 7, nombre: 'Laura Gómez', telefono: '3001112233', estrellas: null, viajes: 0 } };
  const { raiz } = await abrirViaje(viaje({ ...base, estado: 'aceptado' }));
  expect(textos(raiz)).toContain('Ve por Laura');
  expect(boton(raiz, 'Cómo llegar a la recogida')).toBeTruthy();

  (avanzarViaje as jest.Mock).mockResolvedValueOnce(viaje({ ...base, estado: 'en_sitio' }));
  await act(async () => boton(raiz, 'Ya llegué').props.onPress());
  expect(avanzarViaje).toHaveBeenLastCalledWith('t', 1, 'llegue');

  (avanzarViaje as jest.Mock).mockResolvedValueOnce(viaje({ ...base, estado: 'en_curso' }));
  await act(async () => boton(raiz, 'Empezar viaje').props.onPress());
  expect(avanzarViaje).toHaveBeenLastCalledWith('t', 1, 'iniciar');
  expect(boton(raiz, 'Cómo llegar al destino')).toBeTruthy();

  (avanzarViaje as jest.Mock).mockResolvedValueOnce(viaje({ ...base, estado: 'terminado' }));
  await act(async () => boton(raiz, 'Terminar viaje · cobra $6.000').props.onPress());
  expect(avanzarViaje).toHaveBeenLastCalledWith('t', 1, 'terminar');
  expect(textos(raiz)).toContain('Cobra al pasajero');
  expect(textos(raiz)).toContain('Vitrina no cobra comisión');
  act(() => raiz.unmount());
});

test('en un acarreo los precios con un toque suben más que en una carrera corta', () => {
  expect(contraofertas(5000)).toEqual([6000, 7000, 8000]);
  expect(contraofertas(80000)).toEqual([88000, 96000, 104000]);
  expect(aumentos(5000)).toEqual([500, 1000, 2000]);
  expect(aumentos(80000)).toEqual([4000, 8000, 16000]);
});

const miConductor = {
  vehiculo: 'moto' as const, marca: 'AKT 125', color: 'Negra', placa: 'ABC12D', foto_persona: '/a', foto_vehiculo: '/b',
  revision: 'pendiente' as const, motivo: null, en_linea: false, estrellas: null, viajes: 0, hoy: { viajes: 0, ganado: 0 },
};
const abrirConductor = async () => {
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(<ConductorScreen navigation={{ navigate: jest.fn() } as any} route={{ key: 'c', name: 'Conductor' } as any} />);
  });
  await espera();
  return raiz;
};

const ponerFoto = async (raiz: ReactTestRenderer.ReactTestRenderer, campo: string, uri: string) => {
  (pick as jest.Mock).mockResolvedValueOnce([{ uri }]);
  await act(async () => raiz.root.findAll(n => n.props.accessibilityLabel === campo && n.props.onPress)[0].props.onPress());
};

test('registrarse como conductor exige las fotos y los documentos con su fecha, y queda en revisión', async () => {
  (getSolicitudesViaje as jest.Mock).mockRejectedValue({ status: 403 });
  (getConductor as jest.Mock).mockResolvedValue({ conductor: null, viaje_actual: null, compartir_ubicacion: false });
  const raiz = await abrirConductor();
  const [marca, color, placa, licencia, soat] = raiz.root.findAllByType(TextInput);
  await act(async () => {
    marca.props.onChangeText('AKT 125');
    color.props.onChangeText('Negra');
    placa.props.onChangeText('abc12d');
  });

  await act(async () => boton(raiz, 'Enviar mis datos').props.onPress());
  expect(mockToast.error).toHaveBeenLastCalledWith('Faltan las fotos', expect.any(String));
  expect(guardarConductor).not.toHaveBeenCalled();

  await ponerFoto(raiz, 'Tu foto: elegir del celular', 'file://cara.jpg');
  await ponerFoto(raiz, 'Foto del vehículo: elegir del celular', 'file://moto.jpg');
  await act(async () => boton(raiz, 'Enviar mis datos').props.onPress());
  expect(mockToast.error).toHaveBeenLastCalledWith('Faltan documentos', 'Pon la foto de tu licencia.');

  await ponerFoto(raiz, 'Licencia de conducción: elegir del celular', 'file://licencia.jpg');
  await ponerFoto(raiz, 'SOAT: elegir del celular', 'file://soat.jpg');
  await act(async () => {
    licencia.props.onChangeText('31022030'); // no existe
    soat.props.onChangeText('15082027');
  });
  await act(async () => boton(raiz, 'Enviar mis datos').props.onPress());
  expect(mockToast.error).toHaveBeenLastCalledWith('Revisa la fecha', expect.stringContaining('licencia'));
  await act(async () => licencia.props.onChangeText('30/03/2030'));
  // El vehículo es nuevo: no pide la técnico-mecánica.
  await act(async () => raiz.root.findAll(n => n.props.accessibilityLabel === 'Mi vehículo es nuevo: no le toca la técnico-mecánica')[0].props.onValueChange(true));
  const listo = { conductor: miConductor, viaje_actual: null, compartir_ubicacion: false };
  (guardarConductor as jest.Mock).mockResolvedValueOnce(listo);
  (getSolicitudesViaje as jest.Mock).mockResolvedValue({ ...listo, solicitudes: [] });
  await act(async () => boton(raiz, 'Enviar mis datos').props.onPress());
  expect(guardarConductor).toHaveBeenCalledWith(
    't',
    {
      vehiculo: 'moto', marca: 'AKT 125', color: 'Negra', placa: 'ABC12D',
      licencia_vence: '2030-03-30', soat_vence: '2027-08-15', tecnomecanica_vence: null, tecnomecanica_nueva: true,
    },
    { foto_persona: 'file://cara.jpg', foto_vehiculo: 'file://moto.jpg', foto_licencia: 'file://licencia.jpg', foto_soat: 'file://soat.jpg' },
  );
  expect(textos(raiz)).toContain('Estamos revisando tus datos');
  expect(textos(raiz)).not.toContain('Estás fuera de línea');
  act(() => raiz.unmount());
});

test('al conductor rechazado se le dice qué corregir', async () => {
  (getSolicitudesViaje as jest.Mock).mockResolvedValue({
    conductor: { ...miConductor, revision: 'rechazado', motivo: 'No se ve la placa' }, viaje_actual: null, compartir_ubicacion: false, solicitudes: [],
  });
  const raiz = await abrirConductor();
  expect(textos(raiz)).toContain('No se ve la placa');
  await act(async () => boton(raiz, 'Corregir').props.onPress());
  expect(boton(raiz, 'Guardar y enviar')).toBeTruthy();
  act(() => raiz.unmount());
});

test('el conductor abre en las solicitudes, con su viaje de mañana avisado; en «Programados» está todo', async () => {
  const yo = { ...conductor, vehiculo: 'carro', revision: 'aprobado', documentos: [], puede_trabajar: true, en_linea: false, hoy: { viajes: 2, ganado: 40000 } };
  (getSolicitudesViaje as jest.Mock).mockResolvedValue({ conductor: yo, viaje_actual: null, compartir_ubicacion: false, solicitudes: [] });
  (getHistorialViajes as jest.Mock).mockResolvedValue([
    viaje({ id: 4, soy: 'conductor', estado: 'terminado', pasajero: { nombre: 'Pedro Ruiz' } as any }),
    viaje({ id: 5, soy: 'pasajero', estado: 'terminado', destino: { texto: 'Viaje como pasajero', lat: 1, lng: 1 } }),
  ]);
  const base = {
    soy_conductor: true, estado: 'programada', abierta: true, vehiculo: 'carro', origen: 'Maicao', destino: 'Riohacha', punto_encuentro: 'Terminal',
    sale_at: '2030-01-05T06:00:00-05:00', cupos: 4, apartados: 2, restantes: 2, precio_cupo: 25000, notas: null, motivo_cancelacion: null, conductor: null, mi_reserva: null,
    pasajeros: [{ id: 3, nombre: 'Laura Gómez', telefono: '3001112233', cupos: 2, notas: 'Una maleta' }],
  };
  (getMisSalidas as jest.Mock).mockResolvedValue({
    publicadas: [{ ...base, id: 1, sale_at: new Date(Date.now() + 3600_000).toISOString() }, { ...base, id: 2, destino: 'Uribia', pasajeros: [] }, { ...base, id: 3, estado: 'cancelada' }], apartadas: [], municipios: [], cupos_maximos: {},
  });
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(<ConductorScreen navigation={{ navigate: jest.fn() } as any} route={{ key: 'c', name: 'Conductor' } as any} />);
  });
  await espera();
  let t = textos(raiz);
  for (const texto of ['Conectarme', 'Hoy $40.000 · 2 viajes', 'Recuerda que tienes un viaje a Riohacha', 'AKT 125', 'Los últimos que hiciste']) expect(t).toContain(texto);
  expect(t).not.toContain('Tu próximo viaje');
  expect(t).not.toContain('Viaje como pasajero');

  await act(async () => boton(raiz, 'Programados').props.onPress());
  t = textos(raiz);
  for (const texto of ['Tu próximo viaje', 'Terminal', 'Laura Gómez', 'Una maleta', 'Después', '$50.000', 'Publicar un viaje']) expect(t).toContain(texto);
  expect(t).not.toContain('Conectarme');
  expect((mockSesion as any).actualizarUsuario).toHaveBeenCalledWith(expect.objectContaining({ conductor_aprobado: true }));
  act(() => raiz.unmount());
});

test('con una parada: se marca en el mapa, cambia el precio y se puede quitar', async () => {
  (permisoUbicacion as jest.Mock).mockResolvedValueOnce('precisa');
  (miUbicacion as jest.Mock).mockResolvedValueOnce(AQUI);
  // El destino es donde ya está: sin parada no hay viaje.
  const { raiz } = await abrirPedir({ destino: { ...hospital, ...AQUI, nombre: 'Mi casa' }, vehiculo: 'moto' });
  await espera();
  expect(cotizarViaje).not.toHaveBeenCalled();
  await act(async () => raiz.root.findAll(n => n.props.accessibilityLabel === 'Parada. Agregar una parada en el camino' && n.props.onPress)[0].props.onPress());
  expect(textos(raiz)).toContain('¿Dónde paramos?');
  await act(async () => raiz.root.findAllByType(TextInput)[0].props.onChangeText('La tienda'));
  await act(async () => raiz.root.findAll(n => typeof n.props.onMover === 'function')[0].props.onMover({ lat: 11.39, lng: -72.23 }));
  await act(async () => raiz.root.findAll(n => typeof n.props.onArrastrar === 'function')[0].props.onArrastrar());
  await act(async () => boton(raiz, 'Parar aquí').props.onPress());
  await espera();
  const parada = { lat: 11.39, lng: -72.23, texto: 'La tienda' };
  expect(cotizarViaje).toHaveBeenLastCalledWith('t', AQUI, expect.anything(), { para: null, parada });
  expect(textos(raiz)).toContain('Para en: La tienda');
  await act(async () => boton(raiz, 'Pedir moto · $3.000').props.onPress());
  expect(pedirViaje).toHaveBeenCalledWith('t', expect.objectContaining({ parada }));
  await act(async () => raiz.root.findAll(n => n.props.accessibilityLabel === 'Para en: La tienda. Cambiar la parada' && n.props.onPress)[0].props.onPress());
  await act(async () => boton(raiz, 'Quitar la parada').props.onPress());
  expect(textos(raiz)).toContain('son el mismo sitio');
  act(() => raiz.unmount());
});

test('para más tarde: se elige día y hora, y el precio es el de esa hora', async () => {
  (permisoUbicacion as jest.Mock).mockResolvedValueOnce('precisa');
  (miUbicacion as jest.Mock).mockResolvedValueOnce(AQUI);
  const { raiz } = await abrirPedir({ destino: hospital, vehiculo: 'moto' });
  await espera();
  await act(async () => raiz.root.findAll(n => n.props.accessibilityLabel === 'Ahora. Pedirlo para más tarde' && n.props.onPress)[0].props.onPress());
  const manana = sumarDias(hoyColombia(), 1);
  await act(async () => raiz.root.findByType(CalendarioCitas).props.onCambiar(manana));
  expect(boton(raiz, 'Elige la hora').props.disabled).toBe(true);
  await act(async () => raiz.root.findByType(RelojHoras).props.onCambiar('05:00'));
  await act(async () => boton(raiz, 'Recógeme mañana, 5:00 a. m.').props.onPress());
  await espera();
  expect(cotizarViaje).toHaveBeenLastCalledWith('t', AQUI, hospital, { para: `${manana} 05:00`, parada: null });
  await act(async () => boton(raiz, 'Agendar moto · $3.000').props.onPress());
  expect(pedirViaje).toHaveBeenCalledWith('t', expect.objectContaining({ para: `${manana} 05:00`, vehiculo: 'moto' }));
  act(() => raiz.unmount());
});

test('el conductor toma uno para más tarde y sale por la persona cuando falta una hora', async () => {
  const manana = `${sumarDias(hoyColombia(), 1)}T05:00:00-05:00`;
  const pasajero = { id: 7, nombre: 'Laura Gómez', telefono: null, estrellas: null, viajes: 0 };
  const libre = viaje({ id: 31, soy: 'conductor', estado: 'agendado', programado_para: manana, pasajero });
  (getSolicitudesViaje as jest.Mock).mockResolvedValue({
    conductor: { ...miConductor, revision: 'aprobado', en_linea: false }, viaje_actual: null, compartir_ubicacion: false, solicitudes: [],
  });
  (getAgendadosConductor as jest.Mock).mockResolvedValueOnce({ libres: [libre], mios: [] }).mockResolvedValue({ libres: [], mios: [libre] });
  (tomarAgendado as jest.Mock).mockResolvedValue(libre);
  const raiz = await abrirConductor();
  expect(textos(raiz)).toContain('Mañana, 5:00 a. m.');
  await act(async () => boton(raiz, 'Tomarlo por $5.000').props.onPress());
  await espera();
  expect(tomarAgendado).toHaveBeenCalledWith('t', 31);
  expect(textos(raiz)).toContain('Te comprometiste a llevar');
  act(() => raiz.unmount());

  const abrirViaje = async (v: Viaje) => {
    (getViaje as jest.Mock).mockResolvedValue(v);
    let r!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      r = ReactTestRenderer.create(<ViajeScreen navigation={{ navigate: jest.fn() } as any} route={{ key: 'v', name: 'Viaje', params: { id: 31 } } as any} />);
    });
    await espera();
    return r;
  };
  const temprano = await abrirViaje(libre);
  expect(boton(temprano, 'Podrás salir una hora antes').props.disabled).toBe(true);
  act(() => temprano.unmount());
  const yaCasi = { ...libre, programado_para: new Date(Date.now() + 50 * 60_000).toISOString() };
  (salirAgendado as jest.Mock).mockResolvedValue({ ...yaCasi, estado: 'aceptado' });
  const r = await abrirViaje(yaCasi);
  await act(async () => boton(r, 'Voy en camino').props.onPress());
  expect(salirAgendado).toHaveBeenCalledWith('t', 31);
  expect(textos(r)).toContain('Ve por Laura');
  act(() => r.unmount());
});

test('las ganancias en palabras: el periodo, la comparación y la hora con más pedidos', () => {
  expect(periodoTexto('2026-12-28', '2027-01-03', 'semana', 0)).toBe('Esta semana');
  expect(periodoTexto('2026-12-28', '2027-01-03', 'semana', 2)).toBe('Del 28 de diciembre al 3 de enero');
  expect(periodoTexto('2027-01-04', '2027-01-10', 'semana', 3)).toBe('Del 4 al 10 de enero');
  expect(periodoTexto('2026-12-01', '2026-12-31', 'mes', 1)).toBe('Diciembre de 2026');
  expect(comparacionTexto(50000, 30000, 'semana', 0)).toBe('$20.000 más que la semana pasada a esta altura');
  expect(comparacionTexto(30000, 50000, 'mes', 1)).toBe('$20.000 menos que el mes anterior');
  expect(comparacionTexto(30000, 0, 'mes', 1)).toBeNull();
  const horas = Array(24).fill(0);
  expect(horasPicoTexto(horas)).toBeNull();
  horas[23] = 15; horas[0] = 9; horas[7] = 16;
  expect(horasPicoTexto(horas)).toContain('Entre 11:00 p. m. y 1:00 a. m.');
});

test('las ganancias: se toca un día para ver cuánto, y se puede mirar atrás o por mes', async () => {
  const dias = Array.from({ length: 7 }, (_, i) => ({ fecha: `2026-12-${14 + i}`, ganado: i === 1 ? 50000 : 0, viajes: i === 1 ? 3 : 0 }));
  (getGananciasConductor as jest.Mock).mockResolvedValue({ desde: '2026-12-14', hasta: '2026-12-20', ganado: 50000, viajes: 3, antes: 30000, dias, horas: Array(24).fill(2) });
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(<GananciasScreen navigation={{} as any} route={{ key: 'g', name: 'Ganancias' } as any} />);
  });
  await espera();
  for (const texto of ['Esta semana', '$50.000', '3 viajes · todo es tuyo', '$20.000 más que la semana pasada']) expect(textos(raiz)).toContain(texto);
  await act(async () => raiz.root.findAll(n => n.props.accessibilityLabel === 'mar 15 dic: $50.000, 3 viajes' && n.props.onPress)[0].props.onPress());
  expect(textos(raiz)).toContain('mar 15 dic: $50.000 · 3 viajes');
  await act(async () => raiz.root.findAll(n => n.props.accessibilityLabel === 'Semana anterior' && n.props.onPress)[0].props.onPress());
  expect(getGananciasConductor).toHaveBeenLastCalledWith('t', 'semana', 1);
  await act(async () => boton(raiz, 'Mes').props.onPress());
  expect(getGananciasConductor).toHaveBeenLastCalledWith('t', 'mes', 0);
  act(() => raiz.unmount());
});

test('el recordatorio del próximo viaje dice cuándo en palabras', () => {
  const con = (sale_at: string, cambios = {}) =>
    recordatorioTexto({ origen: 'Maicao', destino: 'Riohacha', estado: 'programada', sale_at, ...cambios }, '2026-12-28');
  const base = 'Recuerda que tienes un viaje a Riohacha';
  expect(con('2026-12-28T13:00:00-05:00')).toBe(`${base} hoy a la 1:00 p. m.`);
  expect(con('2026-12-29T06:00:00-05:00')).toBe(`${base} mañana a las 6:00 a. m.`);
  expect(con('2026-12-30T10:30:00-05:00')).toBe(`${base} pasado mañana a las 10:30 a. m.`);
  expect(con('2027-01-01T16:00:00-05:00')).toBe(`${base} el viernes a las 4:00 p. m.`);
  expect(con('2027-01-04T16:00:00-05:00')).toBe(`${base} el lunes 4 de enero a las 4:00 p. m.`);
  expect(con('2026-12-29T06:00:00-05:00', { destino: 'Maicao' })).toBe('Recuerda que tienes un viaje dentro de Maicao mañana a las 6:00 a. m.');
  expect(con('2026-12-28T06:00:00-05:00', { estado: 'en_camino' })).toBe('Vas en camino a Riohacha');
});

test('recién conectado vuelve a preguntar hasta saber dónde está', async () => {
  const yo = { ...miConductor, revision: 'aprobado', en_linea: true };
  const r = { conductor: yo, viaje_actual: null, compartir_ubicacion: false, solicitudes: [] };
  (getHistorialViajes as jest.Mock).mockResolvedValue([]);
  (getSolicitudesViaje as jest.Mock).mockResolvedValue({ ...r, sin_ubicacion: true });
  const raiz = await abrirConductor();
  expect(textos(raiz)).toContain('Buscando dónde estás…');
  (getSolicitudesViaje as jest.Mock).mockResolvedValue({ ...r, sin_ubicacion: false });
  await act(async () => { await new Promise<void>(ok => setTimeout(() => ok(), 2100)); });
  expect(textos(raiz)).toContain('Aún no hay solicitudes');
  act(() => raiz.unmount());
});

test('las solicitudes salen en el mapa y en la lista: al tocar un pin se abre su tarjeta', async () => {
  const pide = (id: number, nombre: string, precio: number) =>
    viaje({ id, soy: null as any, precio_ofrecido: precio, km_hasta_recogida: id, pasajero: { id: id + 10, nombre, telefono: null, estrellas: null, viajes: 0 } });
  const yo = { ...miConductor, revision: 'aprobado', en_linea: true };
  (getSolicitudesViaje as jest.Mock).mockResolvedValue({
    conductor: yo, viaje_actual: null, compartir_ubicacion: false, solicitudes: [pide(1, 'Laura Gómez', 5000), pide(2, 'Pedro Ruiz', 8000)],
  });
  (getHistorialViajes as jest.Mock).mockResolvedValue([]);
  const raiz = await abrirConductor();
  // La moto no publica viajes programados: no hay pestañas.
  expect(textos(raiz)).not.toContain('Programados');
  expect(getMisSalidas).not.toHaveBeenCalled();
  expect(textos(raiz)).toContain('2 solicitudes cerca de ti');
  expect(textos(raiz)).not.toContain('¿En cuánto llegas?');

  const mapa = () => raiz.root.findByType(MapaSolicitudes).props;
  expect(mapa().solicitudes).toHaveLength(2);
  const lineas = () => raiz.root.findAllByType(LineaViaje).map(l => l.props);
  expect(lineas()).toHaveLength(0);
  const yoEstoy = { lat: 11.39, lng: -72.25, at: 0 };
  (useMiPosicion as jest.Mock).mockReturnValue(yoEstoy);
  (calcularRuta as jest.Mock).mockImplementation((_t, desde) =>
    Promise.resolve({ distancia_m: desde === yoEstoy ? 1900 : 2400, duracion_s: 300, pasos: [], linea: [[desde.lng, desde.lat], [-72.24, 11.38]] }));
  await act(async () => mapa().onElegir(2));
  await espera();
  // Verde: del pasajero a su destino. Azul: del conductor al pasajero.
  // Las pruebas corren a cualquier hora: vale el color de día o el de noche.
  const tono = (k: 'success' | 'info') => new RegExp(`${paletas.dia[k]}|${paletas.noche[k]}`);
  const [verde, azul] = lineas();
  expect([verde.color, verde.linea[0]]).toEqual([expect.stringMatching(tono('success')), [-72.24, 11.38]]);
  expect([azul.color, azul.linea[0]]).toEqual([expect.stringMatching(tono('info')), [-72.25, 11.39]]);
  expect(textos(raiz)).toContain('Hasta el pasajero|1,9 km · 5 min|Hasta su destino|2,4 km · 7 min');
  (useMiPosicion as jest.Mock).mockReturnValue(null);
  (calcularRuta as jest.Mock).mockRejectedValue(new Error('sin ruta'));
  expect(mapa().elegida.id).toBe(2);
  expect(boton(raiz, 'Llevarlo por $8.000')).toBeTruthy();
  expect(boton(raiz, 'Llevarlo por $5.000')).toBeFalsy();

  // Con un pasajero encima, su viaje ocupa el lugar del mapa.
  (getSolicitudesViaje as jest.Mock).mockResolvedValue({
    conductor: yo, viaje_actual: viaje({ id: 9, soy: 'conductor', estado: 'en_curso' }), compartir_ubicacion: true, solicitudes: [],
  });
  const ocupado = await abrirConductor();
  expect(ocupado.root.findAllByType(MapaSolicitudes)).toHaveLength(0);
  expect(textos(ocupado)).toContain('Toca para ver el viaje');
  act(() => { raiz.unmount(); ocupado.unmount(); });
});

test('si al aceptar el viaje queda asignado, el conductor va directo a él', async () => {
  const solicitud = viaje({ soy: null as any, automatico: true, km_hasta_recogida: 1, pasajero: { id: 7, nombre: 'Laura Gómez', telefono: null, estrellas: null, viajes: 0 } });
  (getSolicitudesViaje as jest.Mock).mockResolvedValue({
    conductor: { ...miConductor, revision: 'aprobado', en_linea: true }, viaje_actual: null, compartir_ubicacion: false, solicitudes: [solicitud],
  });
  (ofertarViaje as jest.Mock).mockResolvedValue({ ...solicitud, estado: 'aceptado' });
  const navigate = jest.fn();
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(<ConductorScreen navigation={{ navigate } as any} route={{ key: 'c', name: 'Conductor' } as any} />);
  });
  await espera();
  const llevar = raiz.root.findAll(n => n.props.onPress && n.findAllByType(Text).some(t => [t.props.children].flat(3).join('').startsWith('Llevarl'))).pop()!;
  await act(async () => llevar.props.onPress());
  await espera();
  expect(mockToast.exito).toHaveBeenLastCalledWith('¡El viaje es tuyo!', 'Ve por Laura.');
  expect(navigate).toHaveBeenLastCalledWith('Viaje', { id: 1 });
  act(() => raiz.unmount());
});

test('el administrador revisa y aprueba a un conductor', async () => {
  (getAdminConductores as jest.Mock).mockResolvedValue({
    items: [{ ...miConductor, id: 4, nombre: 'Carlos Pérez', telefono: '3004445566' }], pagina: 1, ultima_pagina: 1, por_aprobar: 1,
  });
  (aprobarConductor as jest.Mock).mockResolvedValue('ok');
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(<AdminConductoresScreen navigation={{} as any} route={{ key: 'a', name: 'AdminConductores' } as any} />);
  });
  await espera();
  expect(textos(raiz)).toContain('ABC12D');
  await act(async () => boton(raiz, 'Aprobar').props.onPress());
  await act(async () => mockConfirmar.mock.calls[0][0].accion());
  expect(aprobarConductor).toHaveBeenCalledWith('t', 4);
  act(() => raiz.unmount());
});

const docs = (soat: Partial<{ vence: string; dias: number; estado: string }> = {}) => [
  { clave: 'licencia', nombre: 'Licencia de conducción', vence: '2031-01-01', dias: 1500, estado: 'vigente', foto: '/l' },
  { clave: 'soat', nombre: 'SOAT', vence: '2026-12-16', dias: 7, estado: 'por_vencer', foto: '/s', ...soat },
  { clave: 'tecnomecanica', nombre: 'Revisión técnico-mecánica', vence: '2027-06-01', dias: 170, estado: 'vigente', foto: '/t' },
] as any;

test('las fechas de los documentos se escriben DD/MM/AAAA y se avisa lo más urgente', () => {
  expect(mascaraFecha('2401a2027')).toBe('24/01/2027');
  expect(isoDesdeTexto('24/01/2027')).toBe('2027-01-24');
  expect(isoDesdeTexto('29/02/2027')).toBeNull();
  expect(avisoDocumentos(docs())).toEqual({ urgente: false, titulo: 'Tu SOAT vence en 7 días', texto: expect.stringContaining('16/12/2026') });
  expect(avisoDocumentos(docs({ dias: -1, estado: 'vencido' }))?.titulo).toBe('Tu SOAT venció');
  expect(avisoDocumentos(docs({ dias: 200, estado: 'vigente' }))).toBeNull();
});

test('al conductor con el SOAT por vencer se le avisa, y renovarlo pide la foto nueva', async () => {
  const yo = { ...miConductor, revision: 'aprobado', en_linea: true, documentos: docs(), puede_trabajar: true };
  (getSolicitudesViaje as jest.Mock).mockResolvedValue({ conductor: yo, viaje_actual: null, compartir_ubicacion: false, solicitudes: [] });
  const raiz = await abrirConductor();
  expect(textos(raiz)).toContain('Tu SOAT vence en 7 días');
  await act(async () => boton(raiz, 'Subir el documento nuevo').props.onPress());
  const soat = raiz.root.findAll(n => n.props.accessibilityLabel === 'SOAT: vale hasta (día, mes y año)' && n.props.onChangeText)[0];
  expect(soat.props.value).toBe('16/12/2026');
  await act(async () => soat.props.onChangeText('16122027'));
  await act(async () => boton(raiz, 'Guardar y enviar').props.onPress());
  expect(mockToast.error).toHaveBeenLastCalledWith('Falta la foto nueva', expect.stringContaining('SOAT'));
  expect(guardarConductor).not.toHaveBeenCalled();

  await ponerFoto(raiz, 'SOAT: elegir del celular', 'file://soat2.jpg');
  (guardarConductor as jest.Mock).mockResolvedValueOnce({ conductor: yo, viaje_actual: null, compartir_ubicacion: false });
  await act(async () => boton(raiz, 'Guardar y enviar').props.onPress());
  expect(guardarConductor).toHaveBeenCalledWith(
    't',
    expect.objectContaining({ soat_vence: '2027-12-16', licencia_vence: '2031-01-01', tecnomecanica_vence: '2027-06-01' }),
    { foto_soat: 'file://soat2.jpg' },
  );
  act(() => raiz.unmount());
});

test('el administrador ve los documentos y da por revisados los renovados', async () => {
  (getAdminConductores as jest.Mock).mockResolvedValue({
    items: [{ ...miConductor, id: 4, nombre: 'Carlos Pérez', telefono: '3004445566', revision: 'aprobado', documentos: docs(), documentos_por_revisar: true }],
    pagina: 1, ultima_pagina: 1, por_aprobar: 0, documentos_por_revisar: 1,
  });
  (documentosConductorRevisados as jest.Mock).mockResolvedValue('ok');
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(<AdminConductoresScreen navigation={{} as any} route={{ key: 'a', name: 'AdminConductores' } as any} />);
  });
  await espera();
  expect(textos(raiz)).toContain('Vence 16/12/2026');
  expect(textos(raiz)).toContain('Documentos nuevos|| (1)');
  await act(async () => boton(raiz, 'Documentos bien').props.onPress());
  await act(async () => mockConfirmar.mock.calls[0][0].accion());
  expect(documentosConductorRevisados).toHaveBeenCalledWith('t', 4);
  act(() => raiz.unmount());
});

test('compartir el viaje manda el enlace para seguirlo en vivo', () => {
  const v = viaje({ estado: 'en_curso', seguimiento: 'https://vitrina.co/viaje/abc' });
  expect(mensajeCompartir(v)).toContain('Síguelo en vivo: https://vitrina.co/viaje/abc');
  expect(mensajeCompartir(v)).not.toContain('Ubicación de destino');
  expect(mensajeCompartir({ ...v, seguimiento: null })).toContain('Ubicación de destino');
  expect(mensajeCompartir(v, { lat: 11.38, lng: -72.24 })).toContain('Ubicación en este momento');
});
