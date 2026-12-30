/**
 * Una tienda con varias sucursales en la misma ciudad («Tiendas Ara» en Maicao):
 * salen todas en la lista, se pueden ver juntas en el mapa y a la elegida se le
 * agrega la dirección, que es lo que las distingue.
 */
import { DestinoViaje } from './api';
import { nombreConCiudad } from './otraCiudad';

/** Todas las que se llaman igual que `lugar` en su ciudad, con él; vacía si es una sola. */
export function sucursalesDe(lugar: DestinoViaje, resultados: DestinoViaje[]): DestinoViaje[] {
  if (lugar.direccion || lugar.municipio) return [];
  const iguales = resultados.filter(r => r.nombre.toLowerCase() === lugar.nombre.toLowerCase() && r.ciudad === lugar.ciudad);
  return iguales.length > 1 ? iguales : [];
}

/** «Ver las 5 en el mapa» va encima del resultado `i` si con él empiezan las sucursales; 0 si no. */
export function cuantasDesde(resultados: DestinoViaje[], i: number): number {
  const todas = sucursalesDe(resultados[i], resultados);
  return todas[0] === resultados[i] ? todas.length : 0;
}

/** Cómo queda escrito lo elegido; así también lo lee el conductor. */
export function nombreElegido(d: DestinoViaje, sucursales: DestinoViaje[]): string {
  return sucursales.length && d.detalle ? `${d.nombre}, ${d.detalle}` : nombreConCiudad(d);
}
