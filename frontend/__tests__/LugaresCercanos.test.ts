import { LugarCercano } from '../src/api';
import {
  aCuantasCuadras,
  categoriasCercanas,
  circulo,
  cuantosLugares,
  extremosCirculo,
  filtrarCercanos,
  textoCuadras,
} from '../src/lugaresCercanos';

// «¿Qué hay cerca?» del mapa de propiedades: cuadras, categorías y filtros.

const lugar = (clave: string, distancia_m: number, cambios: Partial<LugarCercano> = {}): LugarCercano => ({
  clave,
  origen: 'referencia',
  id: 1,
  nombre: clave,
  categoria: 'supermercado',
  categoria_texto: 'Supermercado',
  detalle: null,
  lat: 11.38,
  lng: -72.24,
  distancia_m,
  ...cambios,
});

const LUGARES = [
  lugar('D1', 90),
  lugar('Barbería', 180, { origen: 'negocio', categoria: 'peluqueria', categoria_texto: 'Peluquería y belleza' }),
  lugar('ARA', 250),
  lugar('Terpel', 480, { categoria: 'gasolinera', categoria_texto: 'Gasolinera' }),
];

test('filtra por cuadras, categoría y negocios de Vitrina', () => {
  const nombres = (f: Parameters<typeof filtrarCercanos>[1]) => filtrarCercanos(LUGARES, f).map(l => l.nombre);
  expect(nombres({ cuadras: 1, categoria: null, conNegocios: true })).toEqual(['D1']);
  expect(nombres({ cuadras: 2, categoria: null, conNegocios: true })).toEqual(['D1', 'Barbería']);
  expect(nombres({ cuadras: 2, categoria: null, conNegocios: false })).toEqual(['D1']);
  expect(nombres({ cuadras: 5, categoria: 'supermercado', conNegocios: true })).toEqual(['D1', 'ARA']);
  expect(nombres({ cuadras: 5, categoria: 'gasolinera', conNegocios: true })).toEqual(['Terpel']);
});

test('las categorías del filtro cuentan solo lo que hay en el radio, de la que más tiene a la que menos', () => {
  expect(categoriasCercanas(LUGARES, { cuadras: 3, conNegocios: true })).toEqual([
    { categoria: 'supermercado', texto: 'Supermercado', cuantos: 2 },
    { categoria: 'peluqueria', texto: 'Peluquería y belleza', cuantos: 1 },
  ]);
  expect(categoriasCercanas(LUGARES, { cuadras: 5, conNegocios: false }).map(c => c.categoria)).toEqual([
    'supermercado',
    'gasolinera',
  ]);
});

test('textos de cuadras y cantidades', () => {
  expect(textoCuadras(1)).toBe('Hasta 1 cuadra');
  expect(textoCuadras(4)).toBe('Hasta 4 cuadras');
  expect(aCuantasCuadras(20)).toBe('Al lado');
  expect(aCuantasCuadras(90)).toBe('A 1 cuadra · 90 m');
  expect(aCuantasCuadras(250)).toBe('A 3 cuadras · 250 m');
  expect(cuantosLugares(0)).toBe('Nada cerca');
  expect(cuantosLugares(1)).toBe('1 lugar');
  expect(cuantosLugares(12)).toBe('12 lugares');
});

test('el círculo se cierra y sus extremos quedan al radio pedido', () => {
  const centro = { lat: 11.3826, lng: -72.2432 };
  const borde = circulo(centro, 300, 32);
  expect(borde).toHaveLength(33);
  expect(borde[0]).toEqual(borde[32]);
  const [norte] = extremosCirculo(centro, 300);
  expect((norte.lat - centro.lat) * 111320).toBeCloseTo(300, 5);
});
