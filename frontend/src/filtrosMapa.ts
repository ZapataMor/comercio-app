/** Filtros del mapa del cliente: tipos de negocio y abiertos/cerrados. */
import { NegocioMapa } from './api';
import { IconName } from './components/Icon';

export type Estado = 'todos' | 'abiertos' | 'cerrados';
export const ESTADOS: { valor: Estado; texto: string; icono: IconName }[] = [
  { valor: 'todos', texto: 'Todos', icono: 'negocios' },
  { valor: 'abiertos', texto: 'Abiertos', icono: 'tienda' },
  { valor: 'cerrados', texto: 'Cerrados', icono: 'reloj' },
];

/** Tipos del negocio; si el backend aún no manda `tipos`, su categoría. */
export function tiposDe(n: NegocioMapa): string[] {
  return n.tipos ?? (n.categoria ? [n.categoria] : []);
}

/**
 * Negocios que pasan los dos filtros: alguno de los tipos marcados (sin
 * ninguno marcado, todos) y su estado.
 */
export function filtrarNegocios(negocios: NegocioMapa[], tipos: string[], estado: Estado): NegocioMapa[] {
  return negocios.filter(
    n =>
      (tipos.length === 0 || tiposDe(n).some(t => tipos.includes(t))) &&
      (estado === 'todos' || (estado === 'abiertos' ? n.abierto : !n.abierto)),
  );
}

/** ¿Trae lo mismo? Campo por campo (los tipos, elemento por elemento). */
export function mismoNegocio(a: NegocioMapa, b: NegocioMapa): boolean {
  const claves = Object.keys(a) as (keyof NegocioMapa)[];
  if (claves.length !== Object.keys(b).length) return false;
  return claves.every(k => {
    const x = a[k];
    const y = b[k];
    if (Array.isArray(x) && Array.isArray(y)) return x.length === y.length && x.every((v, i) => v === y[i]);
    return x === y;
  });
}

/**
 * La lista nueva del mapa, pero con los mismos objetos de antes donde nada
 * cambió (y la misma lista si no cambió ninguno). El mapa se vuelve a pedir
 * cada poco: así un refresco sin cambios no vuelve a dibujar los pines.
 */
export function conservarIguales(antes: NegocioMapa[], nuevos: NegocioMapa[]): NegocioMapa[] {
  const porId = new Map(antes.map(n => [n.id, n]));
  let cambio = antes.length !== nuevos.length;
  const lista = nuevos.map((n, i) => {
    const viejo = porId.get(n.id);
    if (viejo && mismoNegocio(viejo, n)) {
      if (antes[i] !== viejo) cambio = true;
      return viejo;
    }
    cambio = true;
    return n;
  });
  return cambio ? lista : antes;
}
