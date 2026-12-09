/**
 * «¿Qué hay cerca?» del mapa de propiedades: cuadras, categorías y filtros
 * de los lugares alrededor de una casa. Sin React, para poder probarlo solo.
 *
 * Una cuadra se cuenta como 100 m en línea recta (lo dice el servidor en
 * `metrosCuadra`), y se puede mirar de 1 a 5.
 */
import { CategoriaCercano, Coordenadas, LugarCercano } from './api';
import { IconName } from './components/Icon';

export const CUADRAS = [1, 2, 3, 4, 5] as const;

/** Dibujo de cada categoría (el nombre llega del servidor en `categoria_texto`). */
const ICONOS: Record<CategoriaCercano, IconName> = {
  supermercado: 'carrito',
  tienda: 'tienda',
  salud: 'hospital',
  gasolinera: 'carro',
  llanteria: 'herramientas',
  peluqueria: 'usuario',
  comida: 'bolsa',
  ferreteria: 'caja',
  banco: 'banco',
  colegio: 'maletin',
  transporte: 'bus',
  parque: 'correr',
  iglesia: 'bandera',
  otro: 'ubicacion',
};

export function iconoCercano(categoria: CategoriaCercano): IconName {
  return ICONOS[categoria] ?? 'ubicacion';
}

/** "Hasta 1 cuadra" / "Hasta 3 cuadras". */
export function textoCuadras(n: number): string {
  return `Hasta ${n} ${n === 1 ? 'cuadra' : 'cuadras'}`;
}

/** "A 1 cuadra" / "A 3 cuadras" (≈ distancia redondeada hacia arriba), "Al lado" si está a menos de 30 m. */
export function aCuantasCuadras(distanciaM: number, metrosCuadra = 100): string {
  if (distanciaM < 30) return 'Al lado';
  const n = Math.max(1, Math.ceil(distanciaM / metrosCuadra));
  return `A ${n} ${n === 1 ? 'cuadra' : 'cuadras'} · ${distanciaM} m`;
}

export type FiltroCercanos = {
  cuadras: number;
  categoria: CategoriaCercano | null;
  /** Los negocios de Vitrina se pueden ocultar: quedan solo los del administrador. */
  conNegocios: boolean;
};

export function filtrarCercanos(lugares: LugarCercano[], f: FiltroCercanos, metrosCuadra = 100): LugarCercano[] {
  const max = f.cuadras * metrosCuadra;
  return lugares.filter(
    l => l.distancia_m <= max && (f.categoria == null || l.categoria === f.categoria) && (f.conNegocios || l.origen !== 'negocio'),
  );
}

/**
 * Categorías que hay dentro del radio (sin mirar la categoría elegida), con
 * cuántos lugares tiene cada una: las opciones del filtro, de la que más tiene
 * a la que menos.
 */
export function categoriasCercanas(
  lugares: LugarCercano[],
  f: Omit<FiltroCercanos, 'categoria'>,
  metrosCuadra = 100,
): { categoria: CategoriaCercano; texto: string; cuantos: number }[] {
  const cuenta = new Map<CategoriaCercano, { texto: string; cuantos: number }>();
  for (const l of filtrarCercanos(lugares, { ...f, categoria: null }, metrosCuadra)) {
    const c = cuenta.get(l.categoria);
    cuenta.set(l.categoria, { texto: l.categoria_texto, cuantos: (c?.cuantos ?? 0) + 1 });
  }
  return [...cuenta.entries()]
    .map(([categoria, v]) => ({ categoria, ...v }))
    .sort((a, b) => b.cuantos - a.cuantos || a.texto.localeCompare(b.texto, 'es'));
}

/** "Nada", "1 lugar", "12 lugares". */
export function cuantosLugares(n: number): string {
  return n === 0 ? 'Nada cerca' : n === 1 ? '1 lugar' : `${n} lugares`;
}

/** Contorno del círculo de `radioM` metros alrededor de `centro` ([lng, lat], cerrado). */
export function circulo(centro: Coordenadas, radioM: number, lados = 64): [number, number][] {
  const dLat = radioM / 111320;
  const dLng = radioM / (111320 * Math.cos((centro.lat * Math.PI) / 180));
  const puntos: [number, number][] = [];
  for (let i = 0; i <= lados; i++) {
    const a = (i / lados) * 2 * Math.PI;
    puntos.push([centro.lng + dLng * Math.cos(a), centro.lat + dLat * Math.sin(a)]);
  }
  return puntos;
}

/** Los cuatro extremos del círculo: para encuadrarlo en la cámara. */
export function extremosCirculo(centro: Coordenadas, radioM: number): Coordenadas[] {
  const dLat = radioM / 111320;
  const dLng = radioM / (111320 * Math.cos((centro.lat * Math.PI) / 180));
  return [
    { lat: centro.lat + dLat, lng: centro.lng },
    { lat: centro.lat - dLat, lng: centro.lng },
    { lat: centro.lat, lng: centro.lng + dLng },
    { lat: centro.lat, lng: centro.lng - dLng },
  ];
}
