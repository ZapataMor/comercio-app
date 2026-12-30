/**
 * Empleos (vacantes de trabajo): áreas, jornadas y el pago en palabras. Sin
 * React, para poder probarlo solo.
 */
import { AreaEmpleo, EmpleoResumen, JornadaEmpleo, PeriodoPago } from './api';
import { IconName } from './components/Icon';
import { pesos } from './propiedades';

export const AREAS_EMPLEO: { valor: AreaEmpleo; texto: string; icono: IconName }[] = [
  { valor: 'ventas', texto: 'Ventas', icono: 'tienda' },
  { valor: 'cocina', texto: 'Cocina', icono: 'bolsa' },
  { valor: 'domicilios', texto: 'Domicilios', icono: 'moto' },
  { valor: 'oficios', texto: 'Oficios', icono: 'herramientas' },
  { valor: 'aseo', texto: 'Aseo', icono: 'casa' },
  { valor: 'oficina', texto: 'Oficina', icono: 'maletin' },
  { valor: 'belleza', texto: 'Belleza', icono: 'estrella' },
  { valor: 'otro', texto: 'Otro', icono: 'usuarios' },
];

export function areaEmpleo(area: AreaEmpleo) {
  return AREAS_EMPLEO.find(a => a.valor === area) ?? AREAS_EMPLEO[AREAS_EMPLEO.length - 1];
}

export const JORNADAS: { valor: JornadaEmpleo; texto: string; detalle: string }[] = [
  { valor: 'completo', texto: 'Tiempo completo', detalle: 'Unas 8 horas al día' },
  { valor: 'medio', texto: 'Medio tiempo', detalle: 'Mañana o tarde' },
  { valor: 'dias', texto: 'Por días', detalle: 'Cuando haya trabajo' },
  { valor: 'turnos', texto: 'Por turnos', detalle: 'Noches o fines de semana' },
];

export function jornadaTexto(jornada: JornadaEmpleo): string {
  return JORNADAS.find(j => j.valor === jornada)?.texto ?? '';
}

export const PERIODOS_PAGO: { valor: PeriodoPago; texto: string; corto: string }[] = [
  { valor: 'mes', texto: 'Al mes', corto: 'al mes' },
  { valor: 'quincena', texto: 'A la quincena', corto: 'la quincena' },
  { valor: 'semana', texto: 'A la semana', corto: 'la semana' },
  { valor: 'dia', texto: 'Al día', corto: 'el día' },
  { valor: 'turno', texto: 'Por turno', corto: 'el turno' },
  { valor: 'hora', texto: 'Por hora', corto: 'la hora' },
];

/** '$1.500.000 al mes', '$60.000 el día' o 'Pago a convenir'. */
export function salarioTexto(e: Pick<EmpleoResumen, 'salario' | 'periodo_pago' | 'limitado'>): string {
  // Sin sesión el salario no llega: no es «a convenir».
  if (e.limitado) return '';
  if (!e.salario) return 'Pago a convenir';
  const periodo = PERIODOS_PAGO.find(p => p.valor === e.periodo_pago)?.corto;
  return periodo ? `${pesos(e.salario)} ${periodo}` : pesos(e.salario);
}

/** '1 vacante', '3 vacantes'. */
export function vacantesTexto(n: number): string {
  return n === 1 ? '1 vacante' : `${n} vacantes`;
}

/** 'Publicada hace 2 horas', 'Publicada ayer', 'Publicada hace 5 días'. */
export function publicadaTexto(iso: string | null, ahora = new Date()): string {
  if (!iso) return '';
  const minutos = Math.floor((ahora.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutos < 60) return 'Publicada hace un momento';
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return horas === 1 ? 'Publicada hace 1 hora' : `Publicada hace ${horas} horas`;
  const dias = Math.floor(horas / 24);
  if (dias === 1) return 'Publicada ayer';
  return `Publicada hace ${dias} días`;
}

/** Días que le quedan visible: 'Le queda 1 día', 'Le quedan 12 días' o 'Vencida'. */
export function venceTexto(iso: string | null, ahora = new Date()): string {
  if (!iso) return '';
  const dias = Math.ceil((new Date(iso).getTime() - ahora.getTime()) / 86_400_000);
  if (dias <= 0) return 'Vencida';
  return dias === 1 ? 'Le queda 1 día' : `Le quedan ${dias} días`;
}
