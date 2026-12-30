/**
 * Lo que se busca en el mapa puede quedar en otra ciudad («El Corral» solo hay
 * en Riohacha): hay que decirlo antes de elegirlo y después. El servidor manda
 * esos de últimos y con `fuera`.
 */
import { DestinoViaje } from './api';

const simple = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** El título que va encima del resultado `i`, si con él empiezan los de otra ciudad. */
export function tituloFuera(resultados: DestinoViaje[], i: number, consulta: string): string | null {
  const r = resultados[i];
  if (!r.fuera || resultados[i - 1]?.fuera) return null;
  // Si escribió la ciudad, ya sabe que no es aquí.
  const laEscribio = !!r.ciudad && simple(consulta).includes(simple(r.ciudad));
  return i === 0 && !laEscribio ? 'En tu ciudad no aparece. En otras:' : 'En otra ciudad';
}

/** «El Corral, Riohacha» si queda por fuera; así también lo lee el conductor. */
export function nombreConCiudad(d: DestinoViaje): string {
  return d.fuera && d.ciudad && !simple(d.nombre).includes(simple(d.ciudad)) ? `${d.nombre}, ${d.ciudad}` : d.nombre;
}
