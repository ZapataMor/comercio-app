/**
 * Actividades (trote, bicicleta, baile, carreras…): nombres, cuándo se hacen,
 * precio y cupos, en palabras. Sin React, para poder probarlo solo.
 */
import { ActividadResumen, TipoActividad } from './api';
import { IconName } from './components/Icon';
import { pesos } from './propiedades';

export const TIPOS_ACTIVIDAD: { valor: TipoActividad; texto: string; icono: IconName }[] = [
  { valor: 'trote', texto: 'Trote', icono: 'correr' },
  { valor: 'bicicleta', texto: 'Bicicleta', icono: 'bicicleta' },
  { valor: 'baile', texto: 'Baile', icono: 'fiesta' },
  { valor: 'carreras', texto: 'Carreras', icono: 'bandera' },
  { valor: 'otra', texto: 'Otra', icono: 'usuarios' },
];

export function tipoActividad(tipo: TipoActividad) {
  return TIPOS_ACTIVIDAD.find(t => t.valor === tipo) ?? TIPOS_ACTIVIDAD[TIPOS_ACTIVIDAD.length - 1];
}

/** Días de la semana como los guarda el servidor: 1 = lunes … 7 = domingo. */
export const DIAS_SEMANA = [
  { n: 1, corto: 'L', nombre: 'lunes' },
  { n: 2, corto: 'M', nombre: 'martes' },
  { n: 3, corto: 'X', nombre: 'miércoles' },
  { n: 4, corto: 'J', nombre: 'jueves' },
  { n: 5, corto: 'V', nombre: 'viernes' },
  { n: 6, corto: 'S', nombre: 'sábado' },
  { n: 7, corto: 'D', nombre: 'domingo' },
];

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const nombreDia = (n: number) => DIAS_SEMANA.find(d => d.n === n)?.nombre ?? '';
/** Día de la semana 1–7 (lunes = 1) de una fecha. */
const isoDia = (d: Date) => ((d.getDay() + 6) % 7) + 1;

/** '05:30' → '5:30 a. m.'; '18:00' → '6:00 p. m.'. */
export function horaTexto(hora: string): string {
  const [h, m] = hora.split(':').map(Number);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m || 0).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

/** [2, 4] → 'Martes y jueves'; [1…5] → 'Lunes a viernes'; [7] → 'Cada domingo'. */
export function diasTexto(dias: number[]): string {
  const orden = [...new Set(dias)].sort((a, b) => a - b);
  if (orden.length === 0) return '';
  if (orden.length === 7) return 'Todos los días';
  if (orden.length === 1) return `Cada ${nombreDia(orden[0])}`;
  const seguidos = orden.every((d, i) => i === 0 || d === orden[i - 1] + 1);
  if (seguidos && orden.length >= 3) return mayuscula(`${nombreDia(orden[0])} a ${nombreDia(orden[orden.length - 1])}`);
  const nombres = orden.map(nombreDia);
  return mayuscula(`${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`);
}

/** '2027-01-24' → 'Domingo 24 de enero' (con el año si no es el actual). */
export function fechaTexto(fecha: string, ahora = new Date()): string {
  const [a, m, d] = fecha.split('-').map(Number);
  const dia = new Date(a, m - 1, d);
  const anio = a !== ahora.getFullYear() ? ` de ${a}` : '';
  return `${mayuscula(nombreDia(isoDia(dia)))} ${d} de ${MESES[m - 1]}${anio}`;
}

/** 'Martes y jueves · 5:30 a. m.' o 'Domingo 24 de enero · 5:00 a. m.'. */
export function cuandoTexto(a: Pick<ActividadResumen, 'fecha' | 'dias' | 'hora'>, ahora = new Date()): string {
  const dia = a.dias ? diasTexto(a.dias) : a.fecha ? fechaTexto(a.fecha, ahora) : '';
  return [dia, horaTexto(a.hora)].filter(Boolean).join(' · ');
}

/**
 * La próxima vez, corta: 'Hoy', 'Mañana', 'El sábado' (esta semana) o
 * '24 de enero'. Vacío si no se sabe.
 */
export function proximaTexto(iso: string | null, ahora = new Date()): string {
  if (!iso) return '';
  const p = new Date(iso);
  const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  const ese = new Date(p.getFullYear(), p.getMonth(), p.getDate());
  const dias = Math.round((ese.getTime() - hoy.getTime()) / 86_400_000);
  if (dias <= 0) return 'Hoy';
  if (dias === 1) return 'Mañana';
  if (dias < 7) return `El ${nombreDia(isoDia(p))}`;
  return `${p.getDate()} de ${MESES[p.getMonth()]}`;
}

/** 'Gratis' o '$3.000'. */
export function precioTexto(precio: number | null): string {
  return precio ? pesos(precio) : 'Gratis';
}

export function hayCupo(a: Pick<ActividadResumen, 'cupo' | 'participantes'>): boolean {
  return a.cupo == null || a.participantes < a.cupo;
}

/** '6 van', '1 va · quedan 9 cupos', 'Sin cupos', 'Sé el primero en unirte'. */
export function cuposTexto(a: Pick<ActividadResumen, 'cupo' | 'participantes'>): string {
  if (!hayCupo(a)) return 'Sin cupos';
  const van = a.participantes === 0 ? 'Sé el primero en unirte' : `${a.participantes} ${a.participantes === 1 ? 'va' : 'van'}`;
  if (a.cupo == null) return van;
  const quedan = a.cupo - a.participantes;
  return `${van} · ${quedan === 1 ? 'queda 1 cupo' : `quedan ${quedan} cupos`}`;
}
