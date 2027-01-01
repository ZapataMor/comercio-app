/**
 * Viajes programados con cupos: los textos, buscar por día, apartar y soltar,
 * lo que ve el conductor y publicar uno.
 * @format
 */
import React from 'react';
import { Share, Text, TextInput } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { apartarCupos, avisarmeSalida, calificarSalida, getConductor, getMisSalidas, getSalida, getSalidas, pararSerieSalida, publicarSalida, Salida } from '../src/api';
import { hoyColombia, sumarDias } from '../src/citas';
import { cuandoTexto, cuposTexto, diasParaElegir, horasParaPublicar, repiteTexto, restantesTexto, rutaTexto } from '../src/salidas';
import { parecidas } from '../src/components/CampoQueCrece';
import SalidasProgramadas from '../src/components/SalidasProgramadas';
import PublicarSalidaScreen from '../src/screens/PublicarSalidaScreen';
import SalidaScreen from '../src/screens/SalidaScreen';

const mockSesion: { auth: any } = { auth: null };
const mockConfirmar = jest.fn();
const mockToast = { exito: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (efecto: () => void) => require('react').useEffect(efecto, [efecto]),
}));
jest.mock('@maplibre/maplibre-react-native', () => ({ GeoJSONSource: () => null, Layer: () => null }));
jest.mock('../src/components/Mapa', () => ({ PinEntrega: () => null, PinDomiciliario: () => null }));
const mockCompartir = jest.fn();
jest.mock('../src/ubicacion', () => ({ useCompartirUbicacion: (...a: unknown[]) => mockCompartir(a[2]) }));
jest.mock('../src/AuthContext', () => ({ useAuth: () => mockSesion }));
jest.mock('../src/components/Confirmacion', () => ({ useConfirmar: () => mockConfirmar }));
jest.mock('../src/Toast', () => ({ useToast: () => mockToast }));
jest.mock('../src/usePolling', () => ({ ...jest.requireActual('../src/usePolling'), usePolling: jest.fn() }));
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getSalidas: jest.fn(), getMisSalidas: jest.fn(), getSalida: jest.fn(), getConductor: jest.fn(),
  avisarmeSalida: jest.fn(), pararSerieSalida: jest.fn(), calificarSalida: jest.fn(), apartarCupos: jest.fn(), soltarCupos: jest.fn(), publicarSalida: jest.fn(),
}));

const hoy = hoyColombia();
const conductor = { id: 9, nombre: 'Carlos Pérez', telefono: null, vehiculo: 'carro' as const, marca: 'Spark', color: 'Rojo', placa: 'ABC123', estrellas: 4.8, viajes: 12 };
function salida(cambios: Partial<Salida> = {}): Salida {
  return {
    id: 1, soy_conductor: false, estado: 'programada', abierta: true, vehiculo: 'carro', origen: 'Maicao', destino: 'Riohacha',
    punto_encuentro: 'Terminal', sale_at: `${sumarDias(hoy, 3)}T06:00:00-05:00`, cupos: 4, apartados: 2, restantes: 2, precio_cupo: 25000,
    notas: null, motivo_cancelacion: null, conductor, mi_reserva: null, pasajeros: [], ...cambios,
  };
}

const espera = () => act(async () => { await new Promise<void>(r => setTimeout(() => r(), 20)); });
const textos = (r: ReactTestRenderer.ReactTestRenderer) => r.root.findAllByType(Text).map(t => [t.props.children].flat(3).join('')).join('|');
const boton = (r: ReactTestRenderer.ReactTestRenderer, texto: string) =>
  r.root.findAll(n => n.props.onPress && n.findAllByType(Text).some(t => [t.props.children].flat(3).join('') === texto)).pop()!;
const etiqueta = (r: ReactTestRenderer.ReactTestRenderer, l: string) => r.root.findAll(n => n.props.onPress && n.props.accessibilityLabel === l)[0];
const navigation = { navigate: jest.fn(), replace: jest.fn(), push: jest.fn(), goBack: jest.fn() } as any;

let raiz: ReactTestRenderer.ReactTestRenderer;
async function abrir(pantalla: React.ReactElement) {
  await act(async () => { raiz = ReactTestRenderer.create(pantalla); });
  await espera();
  return raiz;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSesion.auth = { token: 't', user: { id: 7, name: 'Ana', roles: ['usuario'] } };
  (getMisSalidas as jest.Mock).mockResolvedValue({ publicadas: [], apartadas: [], municipios: ['Maicao', 'Riohacha'], cupos_maximos: { taxi: 4, carro: 7, carga: 10 } });
});
afterEach(() => act(() => raiz?.unmount()));

test('fechas, horas y cupos en palabras', () => {
  expect(cuandoTexto('2027-01-05T18:30:00-05:00', '2027-01-01')).toBe('mar 5 ene, 6:30 p. m.');
  expect(cuandoTexto('2027-01-02T00:15:00-05:00', '2027-01-01')).toBe('Mañana, 12:15 a. m.');
  expect(cuposTexto(1, false)).toBe('1 cupo');
  expect(cuposTexto(2, true)).toBe('2 espacios');
  expect(restantesTexto(salida())).toBe('Quedan 2 de 4 cupos');
  expect(restantesTexto(salida({ restantes: 1 }))).toBe('Queda 1 de 4 cupos');
  expect(restantesTexto(salida({ restantes: 0 }))).toBe('Lleno');
  expect(repiteTexto([5, 1, 3])).toBe('todos los lunes, miércoles y viernes');
  expect(repiteTexto([7])).toBe('todos los domingos');
  expect(repiteTexto([1, 2, 3, 4, 5, 6, 7])).toBe('todos los días');
  expect(rutaTexto({ origen: 'Maicao', destino: 'Maicao' })).toBe('Dentro de Maicao');
  // Dos semanas seguidas y, más lejos, solo los días con viajes.
  expect(diasParaElegir({ '2027-02-20': 1, '2027-01-03': 2 }, '2027-01-01')).toHaveLength(15);
  // Hoy, solo desde dentro de media hora.
  expect(horasParaPublicar('2027-01-01', new Date('2027-01-01T22:50:00-05:00'))).toEqual(['23:30', '23:45']);
  expect(horasParaPublicar('2027-01-02', new Date('2027-01-01T22:50:00-05:00'))).toHaveLength(96);
});

test('la lista dice cuántos cupos quedan y filtra por día y por camiones', async () => {
  const dia = sumarDias(hoy, 3);
  (getSalidas as jest.Mock).mockResolvedValue({ salidas: [salida()], dias: { [dia]: 1 }, municipios: ['Maicao', 'Riohacha'] });
  const r = await abrir(<SalidasProgramadas navigation={navigation} mias={[]} />);
  expect(textos(r)).toContain('Quedan 2 de 4 cupos');
  await act(async () => { r.root.findAll(n => n.props.onPress && String(n.props.accessibilityLabel).endsWith(', 1 viaje'))[0].props.onPress(); });
  await espera();
  expect(getSalidas).toHaveBeenLastCalledWith('t', expect.objectContaining({ tipo: 'personas', fecha: dia }));
  expect(boton(r, 'Publicar un viaje')).toBeUndefined();
});

test('al tocar otro día, los viajes de antes siguen a la vista hasta que llegan los nuevos', async () => {
  const dia = sumarDias(hoy, 3);
  (getSalidas as jest.Mock).mockResolvedValue({ salidas: [salida()], dias: { [dia]: 1 }, municipios: [] });
  const r = await abrir(<SalidasProgramadas navigation={navigation} mias={[]} />);
  let llegar!: (x: unknown) => void;
  (getSalidas as jest.Mock).mockReturnValue(new Promise(ok => { llegar = ok; }));
  await act(async () => { r.root.findAll(n => n.props.onPress && String(n.props.accessibilityLabel).endsWith(', 1 viaje'))[0].props.onPress(); });
  expect(textos(r)).toContain('Quedan 2 de 4 cupos');
  expect(textos(r)).not.toContain('Buscando viajes');
  await act(async () => { llegar({ salidas: [], dias: { [dia]: 1 }, municipios: [] }); });
  // Se cruzan: el aviso entra mientras el viaje de antes se va.
  expect(textos(r)).toContain('No hay viajes con esos datos');
  expect(textos(r)).toContain('Quedan 2 de 4 cupos');
  await act(async () => { await new Promise<void>(ok => setTimeout(() => ok(), 600)); });
  expect(textos(r)).not.toContain('Quedan 2 de 4 cupos');
});

test('municipios parecidos a lo escrito: sin tildes, a medias o con una letra mal', () => {
  const opciones = ['', 'Maicao', 'Riohacha', 'San Juan del Cesar', 'Paraguachón', 'Manaure'].map(m => ({ value: m, label: m || 'Cualquiera' }));
  const nombres = (t: string) => parecidas(opciones, t).map(o => o.label);
  expect(nombres('')).toHaveLength(6);
  expect(nombres('ma')).toEqual(['Maicao', 'Manaure']);
  expect(nombres('paraguachon')).toEqual(['Paraguachón']);
  expect(nombres('cesar')).toEqual(['San Juan del Cesar']);
  expect(nombres('rioacha')).toEqual(['Riohacha']);
  expect(nombres('bogota')).toEqual([]);
});

test('«Va para» crece, se escribe el municipio y al tocarlo filtra los viajes', async () => {
  (getSalidas as jest.Mock).mockResolvedValue({ salidas: [salida()], dias: {}, municipios: ['Maicao', 'Riohacha', 'Uribia'] });
  const r = await abrir(<SalidasProgramadas navigation={navigation} mias={[]} />);
  const campo = etiqueta(r, 'Va para: Cualquiera');
  const vista = r.root.findAll(n => n.instance?.measureInWindow && n.findAll(x => x === campo).length > 0).pop()!;
  (vista.instance as any).measureInWindow = (cb: (...n: number[]) => void) => cb(200, 380, 180, 52);
  await act(async () => { campo.props.onPress(); });
  await act(async () => { r.root.findAll(n => typeof n.props.onShow === 'function' && n.props.visible)[0].props.onShow(); });
  act(() => r.root.findAllByType(TextInput).find(n => n.props.placeholder === '¿Para dónde va?')!.props.onChangeText('rio'));
  expect(etiqueta(r, 'Uribia')).toBeUndefined();
  await act(async () => { etiqueta(r, 'Riohacha').props.onPress(); });
  await act(async () => { await new Promise<void>(ok => setTimeout(() => ok(), 450)); });
  expect(getSalidas).toHaveBeenLastCalledWith('t', expect.objectContaining({ origen: '', destino: 'Riohacha' }));
  expect(etiqueta(r, 'Va para: Riohacha')).toBeDefined();
  expect(r.root.findAllByType(TextInput)).toHaveLength(0);
});

test('si nadie sale en esa ruta, deja el aviso', async () => {
  const municipios = ['Maicao', 'Riohacha'];
  (getSalidas as jest.Mock).mockResolvedValue({ salidas: [salida({ restantes: 0 })], dias: {}, municipios, avisos: [] });
  (avisarmeSalida as jest.Mock).mockResolvedValue({ avisos: [{ id: 3, tipo: 'personas', origen: null, destino: 'Riohacha', fecha: null }] });
  const r = await abrir(<SalidasProgramadas navigation={navigation} mias={[]} />);
  // Sin elegir la ruta no hay qué avisar.
  expect(boton(r, 'Avísame si sale uno')).toBeUndefined();
  const campo = etiqueta(r, 'Va para: Cualquiera');
  const vista = r.root.findAll(n => n.instance?.measureInWindow && n.findAll(x => x === campo).length > 0).pop()!;
  (vista.instance as any).measureInWindow = (cb: (...n: number[]) => void) => cb(200, 380, 180, 52);
  await act(async () => { campo.props.onPress(); });
  await act(async () => { r.root.findAll(n => typeof n.props.onShow === 'function' && n.props.visible)[0].props.onShow(); });
  await act(async () => { etiqueta(r, 'Riohacha').props.onPress(); });
  await act(async () => { await new Promise<void>(ok => setTimeout(() => ok(), 450)); });
  await act(async () => { boton(r, 'Avísame si sale uno').props.onPress(); });
  expect(avisarmeSalida).toHaveBeenCalledWith('t', { tipo: 'personas', origen: '', destino: 'Riohacha', fecha: null });
  expect(boton(r, 'Avísame si sale uno')).toBeUndefined();
  expect(textos(r)).toContain('A Riohacha');
});

test('lo que ya aparté sale arriba y no se repite abajo', async () => {
  const mia = salida({ mi_reserva: { cupos: 2, notas: null, estado: 'confirmada' } });
  (getSalidas as jest.Mock).mockResolvedValue({ salidas: [mia], dias: {}, municipios: [] });
  const t = textos(await abrir(<SalidasProgramadas navigation={navigation} mias={[mia]} />));
  expect(t.split('Apartaste 2 cupos')).toHaveLength(2);
  expect(t).toContain('No hay más viajes');
});

test('al terminar, quien viajó califica al conductor y el conductor a cada quien', async () => {
  const mi_reserva = { cupos: 1, notas: null, estado: 'confirmada' as const, mis_estrellas: null };
  const terminada = salida({ estado: 'terminada', abierta: false, mi_reserva });
  (getSalida as jest.Mock).mockResolvedValue(terminada);
  (calificarSalida as jest.Mock).mockResolvedValue({ salida: { ...terminada, mi_reserva: { ...mi_reserva, mis_estrellas: 5 } } });
  const r = await abrir(<SalidaScreen navigation={navigation} route={{ params: { id: 1 } } as any} />);
  expect(textos(r)).toContain('¿Cómo te fue con Carlos?');
  await act(async () => { etiqueta(r, '5 estrellas').props.onPress(); });
  expect(calificarSalida).toHaveBeenCalledWith('t', 1, 5);
  expect(textos(r)).toContain('¡Gracias por calificar!');
  act(() => r.unmount());

  (getSalida as jest.Mock).mockResolvedValue(salida({ estado: 'terminada', abierta: false, soy_conductor: true, pasajeros: [{ id: 33, nombre: 'Laura Díaz', telefono: null, cupos: 2, notas: null }] }));
  const chofer = await abrir(<SalidaScreen navigation={navigation} route={{ params: { id: 1 } } as any} />);
  await act(async () => { etiqueta(chofer, '4 estrellas').props.onPress(); });
  expect(calificarSalida).toHaveBeenLastCalledWith('t', 1, 4, 33);
});

test('el regreso: el conductor lo publica con lo de la ida y quien viaja lo encuentra', async () => {
  (getSalida as jest.Mock).mockResolvedValue(salida({ soy_conductor: true, regreso: null }));
  const r = await abrir(<SalidaScreen navigation={navigation} route={{ params: { id: 1 } } as any} />);
  act(() => boton(r, 'Publicar el regreso').props.onPress());
  expect(navigation.push).toHaveBeenCalledWith('PublicarSalida', { inicial: expect.objectContaining({ origen: 'Riohacha', destino: 'Maicao', fecha: sumarDias(hoy, 3), cupos: 4, precio: 25000 }) });
  act(() => r.unmount());

  (getSalida as jest.Mock).mockResolvedValue(salida({ regreso: { id: 8, sale_at: `${sumarDias(hoy, 3)}T16:00:00-05:00`, cupos: 4, restantes: 3 } }));
  const viajero = await abrir(<SalidaScreen navigation={navigation} route={{ params: { id: 1 } } as any} />);
  act(() => boton(viajero, 'También vuelve a Maicao').props.onPress());
  expect(navigation.push).toHaveBeenLastCalledWith('Salida', { id: 8 });
});

test('el que se repite: se eligen los días al publicar y el conductor lo para', async () => {
  (getConductor as jest.Mock).mockResolvedValue({ conductor: { vehiculo: 'carro', puede_trabajar: true } });
  const r = await abrir(<PublicarSalidaScreen navigation={navigation} route={{ params: { inicial: { origen: 'Maicao', destino: 'Riohacha' } } } as any} />);
  act(() => etiqueta(r, 'Repetir todos los lunes').props.onPress());
  act(() => etiqueta(r, 'Repetir todos los viernes').props.onPress());
  expect(textos(r)).toContain('Sale todos los lunes y viernes desde ese día, hasta que lo pares.');
  act(() => r.unmount());

  (getSalida as jest.Mock).mockResolvedValue(salida({ soy_conductor: true, apartados: 0, serie: { id: 4, dias: [1, 5] } }));
  (pararSerieSalida as jest.Mock).mockResolvedValue({ message: 'Ya no se publican más.' });
  const viaje = await abrir(<SalidaScreen navigation={navigation} route={{ params: { id: 1 } } as any} />);
  expect(textos(viaje)).toContain('Se repite todos los lunes y viernes');
  act(() => boton(viaje, 'Dejar de repetirlo').props.onPress());
  await act(async () => { await mockConfirmar.mock.calls[0][0].accion(); });
  expect(pararSerieSalida).toHaveBeenCalledWith('t', 4);
  expect(navigation.goBack).toHaveBeenCalled();
});

test('sin cuenta no sale un precio en cero: invita a iniciar sesión', async () => {
  mockSesion.auth = null;
  const sinCuenta = salida({ limitado: true, precio_cupo: null as any, punto_encuentro: null as any });
  (getSalidas as jest.Mock).mockResolvedValue({ salidas: [sinCuenta], dias: {}, municipios: [] });
  (getSalida as jest.Mock).mockResolvedValue(sinCuenta);
  const lista = textos(await abrir(<SalidasProgramadas navigation={navigation} mias={[]} />));
  expect(lista).toContain('Quedan 2 de 4 cupos');
  expect(lista).not.toContain('$');
  act(() => raiz.unmount());
  const viaje = textos(await abrir(<SalidaScreen navigation={navigation} route={{ params: { id: 1 } } as any} />));
  expect(viaje).toContain('el precio y el punto de encuentro');
  expect(viaje).not.toContain('$');
});

test('apartar no deja pasar de los que quedan', async () => {
  (getSalida as jest.Mock).mockResolvedValue(salida());
  (apartarCupos as jest.Mock).mockResolvedValue({ salida: salida({ restantes: 0, apartados: 4, mi_reserva: { cupos: 2, notas: null, estado: 'confirmada' } }) });
  const r = await abrir(<SalidaScreen navigation={navigation} route={{ params: { id: 1 } } as any} />);
  act(() => etiqueta(r, 'Agregar uno').props.onPress());
  expect(etiqueta(r, 'Agregar uno').props.disabled).toBe(true);
  await act(async () => { boton(r, 'Apartar 2 cupos').props.onPress(); });
  expect(apartarCupos).toHaveBeenCalledWith('t', 1, 2, null);
  expect(textos(r)).toContain('Apartaste 2 cupos');
  expect(textos(r)).toContain('Ya no voy: soltar mis cupos');
});

test('en un camión primero hay que decir qué se lleva; sin cuenta, hay que entrar', async () => {
  mockSesion.auth = null;
  (getSalida as jest.Mock).mockResolvedValue(salida({ vehiculo: 'carga' }));
  const r = await abrir(<SalidaScreen navigation={navigation} route={{ params: { id: 1 } } as any} />);
  expect(boton(r, 'Apartar 1 espacio').props.disabled).toBe(true);
  act(() => r.root.findByType(TextInput).props.onChangeText('Una nevera'));
  await act(async () => { boton(r, 'Apartar 1 espacio').props.onPress(); });
  expect(mockConfirmar).toHaveBeenCalled();
  expect(apartarCupos).not.toHaveBeenCalled();
});

test('el conductor ve quién va, cuánto le paga y los pasos', async () => {
  (getSalida as jest.Mock).mockResolvedValue(salida({ soy_conductor: true, pasajeros: [{ id: 3, nombre: 'Laura Gómez', telefono: '3001112233', cupos: 2, notas: 'Una maleta' }] }));
  const r = await abrir(<SalidaScreen navigation={navigation} route={{ params: { id: 1 } } as any} />);
  const t = textos(r);
  expect(t).toContain('Laura Gómez');
  expect(t).toContain('Paga $50.000');
  expect(t).not.toContain('¿Cuántos cupos apartas?');
  // Faltan tres días: todavía no puede marcar la salida.
  expect(t).not.toContain('Ya salimos');
  act(() => r.unmount());

  (getSalida as jest.Mock).mockResolvedValue(salida({ soy_conductor: true, sale_at: new Date(Date.now() + 30 * 60_000).toISOString() }));
  expect(textos(await abrir(<SalidaScreen navigation={navigation} route={{ params: { id: 1 } } as any} />))).toContain('Ya salimos');
});

test('publicar avisa lo que falta, y la moto no publica', async () => {
  (getConductor as jest.Mock).mockResolvedValue({ conductor: { vehiculo: 'carro', puede_trabajar: true } });
  const r = await abrir(<PublicarSalidaScreen navigation={navigation} route={{} as any} />);
  await act(async () => { boton(r, 'Publicar viaje').props.onPress(); });
  expect(textos(r)).toContain('Elige a dónde vas.');
  // Sale de Maicao ya puesto; el destino se busca escribiendo.
  expect(etiqueta(r, 'Sales de: Maicao')).toBeDefined();
  expect(etiqueta(r, 'Vas para: Elige')).toBeDefined();
  expect(publicarSalida).not.toHaveBeenCalled();
  act(() => r.unmount());

  (getConductor as jest.Mock).mockResolvedValue({ conductor: { vehiculo: 'moto', puede_trabajar: true } });
  expect(textos(await abrir(<PublicarSalidaScreen navigation={navigation} route={{} as any} />))).toContain('Esto es para carro, taxi o camión');
});

test('en camino, quien va comparte el enlace para que lo sigan en vivo', async () => {
  const compartir = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as any);
  const enCamino = salida({ estado: 'en_camino', abierta: false, seguimiento: 'https://vitrina.co/viaje/abc', mi_reserva: { cupos: 1, notas: null, estado: 'confirmada' } });
  (getSalida as jest.Mock).mockResolvedValue(enCamino);
  await abrir(<SalidaScreen navigation={navigation} route={{ key: 's', name: 'Salida', params: { id: 1 } } as any} />);
  await act(async () => boton(raiz, 'Compartir en vivo').props.onPress());
  const { message } = compartir.mock.calls[0][0] as { message: string };
  expect(message).toContain('Voy en un viaje de Vitrina de Maicao a Riohacha. Me lleva Carlos Pérez');
  expect(message).toContain('Síguelo en vivo: https://vitrina.co/viaje/abc');
  // El GPS que se comparte es el del conductor, nunca el del pasajero.
  expect(mockCompartir).not.toHaveBeenCalledWith(true);
  act(() => raiz.unmount());

  (getSalida as jest.Mock).mockResolvedValue({ ...enCamino, soy_conductor: true, mi_reserva: null });
  await abrir(<SalidaScreen navigation={navigation} route={{ key: 's', name: 'Salida', params: { id: 1 } } as any} />);
  expect(mockCompartir).toHaveBeenLastCalledWith(true);
});

test('antes de salir todavía no se comparte', async () => {
  (getSalida as jest.Mock).mockResolvedValue(salida({ mi_reserva: { cupos: 1, notas: null, estado: 'confirmada' } }));
  await abrir(<SalidaScreen navigation={navigation} route={{ key: 's', name: 'Salida', params: { id: 1 } } as any} />);
  expect(textos(raiz)).not.toContain('Compartir en vivo');
});
