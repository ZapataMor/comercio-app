/**
 * Los dos tiempos de un servicio, guardados en minutos: lo que dura la cita
 * (ocupa la agenda) y lo que demora la entrega del trabajo, que puede ser de
 * días o meses. Un mes cuenta como 30 días. Los mismos textos están en el
 * servidor (App\Support\TiempoServicio).
 */
import { fechaCita } from './citas';

export type UnidadTiempo = 'minutos' | 'horas' | 'dias' | 'semanas' | 'meses';

export const UNIDADES_TIEMPO: { valor: UnidadTiempo; singular: string; plural: string; minutos: number }[] = [
  { valor: 'minutos', singular: 'minuto', plural: 'minutos', minutos: 1 },
  { valor: 'horas', singular: 'hora', plural: 'horas', minutos: 60 },
  { valor: 'dias', singular: 'día', plural: 'días', minutos: 1440 },
  { valor: 'semanas', singular: 'semana', plural: 'semanas', minutos: 10080 },
  { valor: 'meses', singular: 'mes', plural: 'meses', minutos: 43200 },
];

export const DURACION_MINIMA = 5;
/** Una cita dura menos de un día: lo que tome más es tiempo de entrega. */
export const DURACION_MAXIMA = 1439;

/** En qué unidades se escribe cada tiempo. */
export const UNIDADES_CITA: UnidadTiempo[] = ['minutos', 'horas'];
export const UNIDADES_ENTREGA: UnidadTiempo[] = ['horas', 'dias', 'semanas', 'meses'];

const unidad = (valor: UnidadTiempo) => UNIDADES_TIEMPO.find(u => u.valor === valor)!;

export function aMinutos(cantidad: number, valor: UnidadTiempo): number {
  return Math.round(cantidad * unidad(valor).minutos);
}

/** La unidad más grande que divide exacto los minutos: 120 → 2 horas, 90 → 90 minutos. */
export function separarDuracion(minutos: number): { cantidad: number; unidad: UnidadTiempo } {
  const u = [...UNIDADES_TIEMPO].reverse().find(x => minutos > 0 && minutos % x.minutos === 0) ?? UNIDADES_TIEMPO[0];
  return { cantidad: minutos / u.minutos, unidad: u.valor };
}

export function nombreUnidad(valor: UnidadTiempo, cantidad: number): string {
  const u = unidad(valor);
  return cantidad === 1 ? u.singular : u.plural;
}

/** «45 min», «2 horas», «1 día», «3 semanas». */
export function textoDuracion(minutos: number | null | undefined): string {
  const { cantidad, unidad: u } = separarDuracion(minutos ?? 30);
  return u === 'minutos' ? `${cantidad} min` : `${cantidad} ${nombreUnidad(u, cantidad)}`;
}

/** «Listo en 1 semana», «Listo en unos 3 días»; null si termina en la misma cita. */
export function textoEntrega(minutos: number | null | undefined): string | null {
  if (!minutos) return null;
  const { cantidad, unidad: u } = separarDuracion(minutos);
  const unos = cantidad === 1 ? '' : u === 'horas' || u === 'semanas' ? 'unas ' : 'unos ';
  return `Listo en ${unos}${cantidad} ${nombreUnidad(u, cantidad)}`;
}

/** Hacia qué día queda listo («sábado, 2 de enero de 2027»), contando desde la cita; null si es el mismo día. */
export function diaEntrega(minutos: number | null | undefined, fecha: string, hora = '00:00'): string | null {
  if (!minutos || minutos < 1440) return null;
  const listo = new Date(new Date(`${fecha}T${hora}:00Z`).getTime() + minutos * 60000);
  return fechaCita(listo.toISOString().slice(0, 10));
}

/** Lo que se dice en una tarjeta: la entrega si es un encargo; si no, lo que dura. */
export function tiempoServicio(servicio: { duracion_minutos?: number | null; entrega_minutos?: number | null }): string {
  return textoEntrega(servicio.entrega_minutos) ?? textoDuracion(servicio.duracion_minutos);
}
