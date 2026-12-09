/**
 * Transporte (viajes al estilo «propón tu precio»): los textos y cálculos, la
 * portada en Explorar → Más → «Transporte», elegir una oferta en el viaje y
 * los pasos del conductor.
 * @format
 */
import React from 'react';
import { pick } from '@react-native-documents/picker';
import { Text, TextInput } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import {
  aceptarOfertaViaje,
  aprobarConductor,
  avanzarViaje,
  getAdminConductores,
  getConductor,
  getHistorialViajes,
  getNegocios,
  getSolicitudesViaje,
  getViaje,
  getViajeActual,
  guardarConductor,
  subirPrecioViaje,
  Viaje,
} from '../src/api';
import AdminConductoresScreen from '../src/screens/AdminConductoresScreen';
import ConductorScreen from '../src/screens/ConductorScreen';
import ExplorarScreen from '../src/screens/ExplorarScreen';
import ViajeScreen from '../src/screens/ViajeScreen';
import { aumentos, contraofertas, distanciaTexto, duracionTexto, estadoTexto, estrellasTexto, redondearPrecio, restanteTexto, vehiculoDescripcion } from '../src/viajes';

const mockSesion: { auth: any } = {
  auth: { token: 't', user: { id: 7, name: 'Ana', apellidos: 'Ruiz', telefono: '3001112233', roles: ['usuario'] } },
  actualizarUsuario: jest.fn(),
} as any;
const mockConfirmar = jest.fn();
const mockToast = { exito: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../src/components/BarraCatalogo', () => ({
  ...jest.requireActual('../src/components/BarraCatalogo'),
  __esModule: true,
  default: () => null,
}));
jest.mock('../src/components/Mapa', () => ({
  MapaVitrina: () => null,
  PinEntrega: () => null,
  PinDomiciliario: () => null,
  usePuntoSuave: () => null,
  vistaDe: () => ({}),
  ZOOM: { barrio: 15 },
}));
jest.mock('@maplibre/maplibre-react-native', () => ({ GeoJSONSource: () => null, Layer: () => null }));
jest.mock('@react-native-documents/picker', () => ({ pick: jest.fn(), types: { images: 'image/*' }, isErrorWithCode: () => false, errorCodes: {} }));
jest.mock('../src/AuthContext', () => ({ useAuth: () => mockSesion }));
jest.mock('../src/components/Confirmacion', () => ({ useConfirmar: () => mockConfirmar }));
jest.mock('../src/Toast', () => ({ useToast: () => mockToast }));
jest.mock('../src/useSoporte', () => ({ useSoporte: () => ({ disponible: false, horario: '', abrir: jest.fn() }) }));
jest.mock('../src/ubicacion', () => ({
  ...jest.requireActual('../src/ubicacion'),
  permisoUbicacion: jest.fn().mockResolvedValue('denegado'),
  useCompartirUbicacion: jest.fn(),
}));
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getNegocios: jest.fn(),
  getViajeActual: jest.fn(),
  getHistorialViajes: jest.fn(),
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

beforeEach(() => jest.clearAllMocks());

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
  expect(navigation.navigate).toHaveBeenLastCalledWith('Conductor');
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

test('registrarse como conductor exige las dos fotos y queda en revisión', async () => {
  (getSolicitudesViaje as jest.Mock).mockRejectedValue({ status: 403 });
  (getConductor as jest.Mock).mockResolvedValue({ conductor: null, viaje_actual: null, compartir_ubicacion: false });
  const raiz = await abrirConductor();
  const [marca, color, placa] = raiz.root.findAllByType(TextInput);
  await act(async () => {
    marca.props.onChangeText('AKT 125');
    color.props.onChangeText('Negra');
    placa.props.onChangeText('abc12d');
  });

  await act(async () => boton(raiz, 'Enviar mis datos').props.onPress());
  expect(mockToast.error).toHaveBeenLastCalledWith('Faltan las fotos', expect.any(String));
  expect(guardarConductor).not.toHaveBeenCalled();

  for (const [campo, uri] of [['Tu foto: poner foto', 'file://cara.jpg'], ['Foto del vehículo: poner foto', 'file://moto.jpg']]) {
    (pick as jest.Mock).mockResolvedValueOnce([{ uri }]);
    await act(async () => raiz.root.findAll(n => n.props.accessibilityLabel === campo && n.props.onPress)[0].props.onPress());
  }
  const listo = { conductor: miConductor, viaje_actual: null, compartir_ubicacion: false };
  (guardarConductor as jest.Mock).mockResolvedValueOnce(listo);
  (getSolicitudesViaje as jest.Mock).mockResolvedValue({ ...listo, solicitudes: [] });
  await act(async () => boton(raiz, 'Enviar mis datos').props.onPress());
  expect(guardarConductor).toHaveBeenCalledWith(
    't',
    { vehiculo: 'moto', marca: 'AKT 125', color: 'Negra', placa: 'ABC12D' },
    { foto_persona: 'file://cara.jpg', foto_vehiculo: 'file://moto.jpg' },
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
