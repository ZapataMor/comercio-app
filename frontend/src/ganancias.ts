/** Textos del resumen de ganancias del conductor. Sin React, para poder probarlo solo. */
import { pesos } from './propiedades';
import { horaTexto } from './salidas';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** 'Esta semana', 'La semana pasada', 'Del 28 de diciembre al 3 de enero', 'Diciembre de 2026'. */
export function periodoTexto(desde: string, hasta: string, periodo: 'semana' | 'mes', atras: number): string {
  if (atras === 0) return periodo === 'mes' ? 'Este mes' : 'Esta semana';
  const [ano, mes, dia] = desde.split('-').map(Number);
  if (periodo === 'mes') return `${MESES[mes - 1][0].toUpperCase()}${MESES[mes - 1].slice(1)} de ${ano}`;
  if (atras === 1) return 'La semana pasada';
  const [, mes2, dia2] = hasta.split('-').map(Number);
  return `Del ${dia}${mes === mes2 ? '' : ` de ${MESES[mes - 1]}`} al ${dia2} de ${MESES[mes2 - 1]}`;
}

/** Contra el periodo anterior (el de ahora, a la misma altura). null: no hay con qué comparar. */
export function comparacionTexto(ganado: number, antes: number, periodo: 'semana' | 'mes', atras: number): string | null {
  if (!antes) return null;
  const que = atras === 0 ? (periodo === 'mes' ? 'el mes pasado a esta altura' : 'la semana pasada a esta altura') : periodo === 'mes' ? 'el mes anterior' : 'la semana anterior';
  const diferencia = ganado - antes;
  if (!diferencia) return `Lo mismo que ${que}`;
  return `${pesos(Math.abs(diferencia))} ${diferencia > 0 ? 'más' : 'menos'} que ${que}`;
}

/** Con menos pedidos que estos, la hora «más movida» sería casualidad. */
const MINIMO_PEDIDOS = 20;

/** Las dos horas seguidas con más pedidos: «Entre 6:00 a. m. y 8:00 a. m. …». null: hay muy pocos. */
export function horasPicoTexto(horas: number[]): string | null {
  if (horas.reduce((a, b) => a + b, 0) < MINIMO_PEDIDOS) return null;
  const parejas = horas.map((n, i) => n + horas[(i + 1) % 24]);
  const i = parejas.indexOf(Math.max(...parejas));
  return `Entre ${horaTexto(`${i}:00`)} y ${horaTexto(`${(i + 2) % 24}:00`)} es cuando más viajes piden. Conéctate a esa hora.`;
}
