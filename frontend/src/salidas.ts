/**
 * Transporte: viajes programados con cupos. Fechas, horas y textos en palabras
 * sencillas. Sin React, para poder probarlo solo.
 *
 * El servidor manda la hora de salida con la hora de Colombia ya puesta
 * («2027-01-05T06:00:00-05:00»): se lee tal cual, sin pasar por la zona del celular.
 */
import { Salida } from './api';
import { hoyColombia, sumarDias } from './citas';
import { pesos } from './propiedades';

const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export const diaDe = (iso: string) => iso.slice(0, 10);

/** '06:00' → '6:00 a. m.' */
export function horaTexto(hora: string): string {
  const [h, m] = hora.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

/** 'Hoy', 'Mañana' o 'mar 5 ene'. */
export function diaTexto(dia: string, hoy = hoyColombia()): string {
  if (dia === hoy) return 'Hoy';
  if (dia === sumarDias(hoy, 1)) return 'Mañana';
  const d = new Date(`${dia}T12:00:00Z`);
  return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}`;
}

export const cuandoTexto = (iso: string, hoy?: string) => `${diaTexto(diaDe(iso), hoy)}, ${horaTexto(iso.slice(11, 16))}`;

const DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/**
 * Para que al conductor no se le pase su próximo viaje: «Recuerda que tienes un
 * viaje a Riohacha mañana a las 6:00 a. m.». Dice hoy, mañana, pasado mañana,
 * el día de la semana o, si falta una semana o más, también la fecha.
 */
export function recordatorioTexto(s: Pick<Salida, 'origen' | 'destino' | 'sale_at' | 'estado'>, hoy = hoyColombia()): string {
  const dentro = s.origen === s.destino;
  if (s.estado === 'en_camino') return dentro ? `Vas en camino, dentro de ${s.origen}` : `Vas en camino a ${s.destino}`;
  const dia = diaDe(s.sale_at);
  const d = new Date(`${dia}T12:00:00Z`);
  const semana = `el ${DIAS_LARGOS[d.getUTCDay()]}`;
  const cuando =
    dia <= hoy ? 'hoy'
    : dia === sumarDias(hoy, 1) ? 'mañana'
    : dia === sumarDias(hoy, 2) ? 'pasado mañana'
    : dia < sumarDias(hoy, 7) ? semana
    : `${semana} ${d.getUTCDate()} de ${MESES_LARGOS[d.getUTCMonth()]}`;
  const hora = horaTexto(s.sale_at.slice(11, 16));
  return `Recuerda que tienes un viaje ${dentro ? `dentro de ${s.origen}` : `a ${s.destino}`} ${cuando} a ${hora.startsWith('1:') ? 'la' : 'las'} ${hora}`;
}

/** [1, 3, 5] → 'todos los lunes, miércoles y viernes'; los siete → 'todos los días'. */
export function repiteTexto(dias: number[]): string {
  if (dias.length === 7) return 'todos los días';
  const nombres = [...dias].sort((a, b) => a - b).map(d => {
    const n = DIAS_LARGOS[d % 7];
    return n.endsWith('s') ? n : `${n}s`;
  });
  return `todos los ${nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}` : nombres[0]}`;
}

export const esCarga = (s: Pick<Salida, 'vehiculo'>) => s.vehiculo === 'carga';

/** '1 cupo', '3 cupos'; en un camión, '2 espacios'. */
export function cuposTexto(n: number, carga: boolean): string {
  return `${n} ${carga ? (n === 1 ? 'espacio' : 'espacios') : n === 1 ? 'cupo' : 'cupos'}`;
}

/** 'Quedan 2 de 4 cupos', 'Queda 1 de 4 cupos' o 'Lleno'. */
export function restantesTexto(s: Pick<Salida, 'vehiculo' | 'cupos' | 'restantes'>): string {
  if (s.restantes <= 0) return 'Lleno';
  return `${s.restantes === 1 ? 'Queda' : 'Quedan'} ${s.restantes} de ${cuposTexto(s.cupos, esCarga(s))}`;
}

export const rutaTexto = (s: Pick<Salida, 'origen' | 'destino'>) => (s.origen === s.destino ? `Dentro de ${s.origen}` : `${s.origen} → ${s.destino}`);

/** La ruta que alguien espera: «A Riohacha» si le sirve desde cualquier parte. */
export const esperaTexto = (e: { origen: string | null; destino: string | null }) =>
  e.origen && e.destino ? rutaTexto({ origen: e.origen, destino: e.destino }) : e.destino ? `A ${e.destino}` : `Desde ${e.origen}`;

export const totalTexto = (s: Pick<Salida, 'precio_cupo'>, cupos: number) => pesos(s.precio_cupo * cupos);

/** Los días para filtrar: las próximas dos semanas y, más adelante, solo los que tienen viajes. */
export function diasParaElegir(conViajes: Record<string, number>, hoy = hoyColombia()): string[] {
  const cerca = Array.from({ length: 14 }, (_, i) => sumarDias(hoy, i));
  const lejos = Object.keys(conViajes).filter(d => d > cerca[13]).sort();
  return [...cerca, ...lejos];
}

/** Horas de 15 en 15 que se pueden elegir ese día (hoy, desde dentro de media hora o de `antes` minutos). */
export function horasParaPublicar(dia: string, ahora = new Date(), antes = 31): string[] {
  const todas = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`);
  return todas.filter(h => Date.parse(`${dia}T${h}:00-05:00`) >= ahora.getTime() + antes * 60_000);
}

export const estadoSalida: Record<Salida['estado'], string> = {
  programada: 'Programado',
  en_camino: 'En camino',
  terminada: 'Terminado',
  cancelada: 'Cancelado',
};
