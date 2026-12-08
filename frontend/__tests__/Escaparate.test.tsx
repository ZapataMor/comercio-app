/**
 * Vitrina pública: los anuncios que ve quien abre la app sin cuenta, qué abre
 * cada uno y el botón para entrar.
 * @format
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Escaparate, getEscaparate, ProductoConNegocio } from '../src/api';
import { ANUNCIO_BIENVENIDA, armarAnuncios, escaparateVacio, MAX_ANUNCIOS } from '../src/escaparate';
import EscaparateScreen from '../src/screens/EscaparateScreen';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getEscaparate: jest.fn(),
}));

function producto(id: number, nombre: string, cambios: Partial<ProductoConNegocio> = {}): ProductoConNegocio {
  return {
    id, nombre, descripcion: null, precio: 5000, precio_formateado: '$5.000 c/u', imagen: `/storage/productos/${id}.jpg`,
    disponible: true, categoria: null, negocio: { id: 30 + id, nombre: `Tienda ${id}`, abierto: true }, ...cambios,
  };
}

function vacio(): Escaparate {
  return { destacados: { mas_vendidos: false, vendidos: 0, productos: [] }, comidas: [], negocios: [], servicios: [], propiedades: [], actividades: [], empleos: [] };
}

function lleno(masVendidos = true): Escaparate {
  return {
    // Con ventas, solo el primero es de lo más vendido; el segundo completa al azar.
    destacados: { mas_vendidos: masVendidos, vendidos: masVendidos ? 1 : 0, productos: [producto(1, 'Hamburguesa doble'), producto(2, 'Jugo de mango')] },
    comidas: [producto(1, 'Hamburguesa doble'), producto(3, 'Arepa de huevo')],
    negocios: [{ id: 9, nombre: 'Panadería La Espiga', descripcion: null, categoria: 'Panadería', barrio: 'Centro', imagen: null, productos: 4, servicios: 0, abierto: true, estado_texto: 'Abierto', resenas: { promedio: 4.6, total: 8 } }],
    servicios: [{ id: 5, nombre: 'Corte de cabello', descripcion: null, precio: 15000, duracion_minutos: 30, imagen: null, negocio: { id: 12, nombre: 'Barbería Estilo' } }],
    propiedades: [{ id: 4, tipo: 'alquiler', titulo: 'Apartamento amoblado', precio: 900000, negociable: false, direccion: 'Calle 1', barrio: 'Centro', habitaciones: 2, banos: 1, area_m2: 60, capacidad: null, foto: null, publicada_at: null, lat: 11.38, lng: -72.24 }],
    actividades: [{ id: 6, tipo: 'trote', titulo: 'Trote al amanecer', fecha: null, dias: [6], hora: '05:30', proxima: null, lugar: 'Parque principal', barrio: null, lat: null, lng: null, precio: null, cupo: null, participantes: 3, foto: null, me_uni: false }],
    empleos: [{ id: 8, area: 'ventas', titulo: 'Vendedor de mostrador', empresa: 'Almacén La Esquina', negocio_id: null, logo: null, jornada: 'completo', salario: 1500000, periodo_pago: 'mes', barrio: 'Centro', vacantes: 1, publicada_at: null, me_postule: false }],
  };
}

const espera = () => act(async () => { await new Promise<void>(r => setTimeout(() => r(), 20)); });
const textos = (raiz: ReactTestRenderer.ReactTestRenderer) =>
  raiz.root.findAllByType(Text).map(t => t.props.children).flat(3).filter(x => typeof x === 'string').join('|');
const conTexto = (raiz: ReactTestRenderer.ReactTestRenderer, texto: string) =>
  raiz.root.findAll(n => typeof n.props.onPress === 'function' && n.findAllByType(Text).some(t => t.props.children === texto))[0];
const tocable = (raiz: ReactTestRenderer.ReactTestRenderer, etiqueta: RegExp) =>
  raiz.root.findAll(n => typeof n.props.onPress === 'function' && etiqueta.test(n.props.accessibilityLabel ?? ''))[0];

let raiz: ReactTestRenderer.ReactTestRenderer | undefined;
const navigation = { navigate: jest.fn() };

async function abrir() {
  await act(async () => {
    raiz = ReactTestRenderer.create(<EscaparateScreen navigation={navigation as any} route={{ key: 'e', name: 'Escaparate' } as any} />);
  });
  await espera();
  return raiz!;
}

beforeEach(() => jest.clearAllMocks());
afterEach(async () => {
  await act(async () => raiz?.unmount());
  raiz = undefined;
});

describe('los anuncios del carrusel', () => {
  test('arranca con la bienvenida e intercala un tipo de cada cosa sin repetir', () => {
    const anuncios = armarAnuncios(lleno());
    expect(anuncios[0]).toBe(ANUNCIO_BIENVENIDA);
    expect(anuncios.map(a => a.clave)).toEqual([
      'bienvenida', 'producto-1', 'propiedad-4', 'negocio-9', 'empleo-8', 'actividad-6', 'servicio-5', 'producto-2', 'producto-3',
    ]);
    // El plato que también es de lo más vendido sale una sola vez.
    expect(anuncios.filter(a => a.clave === 'producto-1')).toHaveLength(1);
  });

  test('cada anuncio trae su frase y lleva al detalle que se ve sin cuenta', () => {
    const porClave = Object.fromEntries(armarAnuncios(lleno()).map(a => [a.clave, a]));
    expect(porClave['producto-1']).toMatchObject({ rotulo: 'El más vendido', frase: 'Lo que todos están pidiendo', precio: '$5.000 c/u', destino: { name: 'Negocio', params: { id: 31, nombre: 'Tienda 1', productoId: 1 } } });
    expect(porClave['producto-2']).toMatchObject({ rotulo: 'Recomendado', frase: 'Descubre algo nuevo hoy' });
    expect(porClave['producto-3'].frase).toBe('Encuentra tus comidas favoritas');
    expect(porClave['propiedad-4']).toMatchObject({ rotulo: 'En alquiler', frase: 'Encuentra propiedades en venta o alquiler', precio: '$900 mil/mes', destino: { name: 'Propiedad', params: { id: 4 } } });
    expect(porClave['empleo-8']).toMatchObject({ frase: '¿Estás buscando empleo?', precio: '$1.500.000 al mes', destino: { name: 'Empleo', params: { id: 8 } } });
    expect(porClave['servicio-5'].destino).toEqual({ name: 'Negocio', params: { id: 12, nombre: 'Barbería Estilo', seccion: 'servicios' } });
  });

  test('sin ventas, los productos van como recomendados (no como los más vendidos)', () => {
    const [, primero] = armarAnuncios(lleno(false));
    expect(primero).toMatchObject({ rotulo: 'Recomendado', frase: 'Descubre algo nuevo hoy' });
  });

  test('no pasa del máximo y, sin nada publicado, queda solo la bienvenida', () => {
    const muchos = { ...lleno(), destacados: { mas_vendidos: true, vendidos: 10, productos: Array.from({ length: 10 }, (_, i) => producto(100 + i, `P${i}`)) } };
    expect(armarAnuncios(muchos)).toHaveLength(MAX_ANUNCIOS);
    expect(armarAnuncios(vacio())).toEqual([ANUNCIO_BIENVENIDA]);
    expect(escaparateVacio(vacio())).toBe(true);
    expect(escaparateVacio(lleno())).toBe(false);
  });
});

describe('la pantalla', () => {
  test('muestra las secciones con frases de propaganda', async () => {
    jest.mocked(getEscaparate).mockResolvedValue(lleno());
    const r = await abrir();
    const t = textos(r);
    for (const frase of [
      'Lo que todos están pidiendo', 'Encuentra tus comidas favoritas', 'Conoce las tiendas de tu ciudad',
      'Encuentra propiedades en venta o alquiler', '¿Estás buscando empleo?', 'Planes para compartir', 'Servicios a tu medida', 'Vende en Vitrina',
    ]) {
      expect(t).toContain(frase);
    }
    expect(t).toContain('Hamburguesa doble');
    // Solo lleva puesto lo que de verdad es de lo más vendido.
    expect(t).toContain('#1');
    expect(t).not.toContain('#2');
    expect(t).toContain('Vendedor de mostrador');
  });

  test('sin ventas no muestra puestos ni «lo más vendido»', async () => {
    jest.mocked(getEscaparate).mockResolvedValue(lleno(false));
    const t = textos(await abrir());
    expect(t).toContain('PARA DESCUBRIR');
    expect(t).not.toContain('#1');
  });

  test('tocar algo abre su detalle y el cierre lleva al login o al registro', async () => {
    jest.mocked(getEscaparate).mockResolvedValue(lleno());
    const r = await abrir();

    await act(async () => tocable(r, /^Vendedor de mostrador/).props.onPress());
    expect(navigation.navigate).toHaveBeenLastCalledWith('Empleo', { id: 8, titulo: 'Vendedor de mostrador' });

    await act(async () => tocable(r, /^Número 1 en ventas\. Hamburguesa doble/).props.onPress());
    expect(navigation.navigate).toHaveBeenLastCalledWith('Negocio', { id: 31, nombre: 'Tienda 1', productoId: 1 });

    await act(async () => tocable(r, /^Ver todo: Encuentra propiedades/).props.onPress());
    expect(navigation.navigate).toHaveBeenLastCalledWith('Explorar', { seccion: 'propiedades' });

    await act(async () => conTexto(r, 'Ya tengo cuenta: iniciar sesión').props.onPress());
    expect(navigation.navigate).toHaveBeenLastCalledWith('Login');
    await act(async () => conTexto(r, 'Crear cuenta').props.onPress());
    expect(navigation.navigate).toHaveBeenLastCalledWith('Register');
    // «Iniciar sesión o registrarse» va en la barra de arriba, no flotando en la pantalla.
    expect(tocable(r, /^Iniciar sesión o registrarse$/)).toBeUndefined();
  });

  test('si no carga, lo explica y deja reintentar sin quitar la invitación a entrar', async () => {
    jest.mocked(getEscaparate).mockRejectedValueOnce(new Error('Sin conexión')).mockResolvedValue(lleno());
    const r = await abrir();
    expect(textos(r)).toContain('No pudimos cargar la vitrina');
    expect(conTexto(r, 'Ya tengo cuenta: iniciar sesión')).toBeTruthy();

    const reintentar = r.root.findAll(n => typeof n.props.onPress === 'function' && n.findAllByType(Text).some(x => /intentar/i.test(String(x.props.children))))[0];
    await act(async () => reintentar.props.onPress());
    await espera();
    expect(textos(r)).toContain('Encuentra tus comidas favoritas');
  });
});
