/**
 * Duración de un servicio: se guarda en minutos y se elige o se muestra en
 * minutos, horas, días, semanas o meses (un mes cuenta como 30 días).
 */
export type UnidadTiempo = 'minutos' | 'horas' | 'dias' | 'semanas' | 'meses';

export const UNIDADES_TIEMPO: { valor: UnidadTiempo; singular: string; plural: string; minutos: number }[] = [
  { valor: 'minutos', singular: 'minuto', plural: 'minutos', minutos: 1 },
  { valor: 'horas', singular: 'hora', plural: 'horas', minutos: 60 },
  { valor: 'dias', singular: 'día', plural: 'días', minutos: 1440 },
  { valor: 'semanas', singular: 'semana', plural: 'semanas', minutos: 10080 },
  { valor: 'meses', singular: 'mes', plural: 'meses', minutos: 43200 },
];

export const DURACION_MINIMA = 5;
/** 12 meses: el mismo tope que valida el servidor. */
export const DURACION_MAXIMA = 12 * 43200;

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
