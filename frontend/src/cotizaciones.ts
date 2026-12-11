/**
 * Textos y colores de «Mis cotizaciones» (Pedidos a la medida, lado del
 * cliente). Las reglas están en el backend (App\Gestion\Cotizaciones).
 */
import type { CotizacionCliente } from './api';
import type { Colores } from './theme';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** '2026-12-20' (o una fecha ISO con hora) → '20 dic 2026'. */
export function fechaCorta(fecha?: string | null): string {
  if (!fecha) return '';
  const [a, m, d] = fecha.slice(0, 10).split('-').map(Number);
  return `${d} ${MESES[m - 1]} ${a}`;
}

/** Los pasos del trabajo después de aprobar, en orden. */
export const PASOS_TRABAJO = [
  { clave: 'por_empezar', texto: 'Aprobada' },
  { clave: 'en_produccion', texto: 'En producción' },
  { clave: 'listo', texto: 'Listo' },
  { clave: 'entregado', texto: 'Entregado' },
] as const;

/** Lo que se muestra en el chip: el estado, o cómo va el trabajo si ya se aprobó. */
export function chipCotizacion(c: CotizacionCliente, col: Colores): { texto: string; color: string; fondo: string } {
  if (c.trabajo) {
    const listo = c.trabajo.estado === 'listo' || c.trabajo.estado === 'entregado';
    return { texto: c.trabajo.texto, color: listo ? col.success : col.accent, fondo: listo ? col.successSoft : col.accentSoft };
  }
  switch (c.estado) {
    case 'enviada':
      return { texto: 'Por responder', color: col.warning, fondo: col.warningSoft };
    case 'aprobada':
      return { texto: 'Aprobada', color: col.success, fondo: col.successSoft };
    case 'vencida':
      return { texto: 'Vencida', color: col.muted, fondo: col.surface2 };
    default:
      return { texto: 'No aceptada', color: col.muted, fondo: col.surface2 };
  }
}

/** Una línea debajo del título: qué toca ahora. */
export function siguientePaso(c: CotizacionCliente): string {
  if (c.trabajo?.estado === 'entregado') {
    return c.trabajo.en_garantia ? `Entregado · garantía hasta el ${fechaCorta(c.trabajo.garantia_hasta)}` : `Entregado el ${fechaCorta(c.trabajo.entregado_at)}`;
  }
  if (c.trabajo?.estado === 'listo') return 'Pónganse de acuerdo para la entrega';
  if (c.trabajo) return c.entrega_estimada ? `Entrega estimada: ${fechaCorta(c.entrega_estimada)}` : 'El negocio te avisa cuando esté listo';
  if (c.estado === 'enviada') return c.valida_hasta ? `Responde antes del ${fechaCorta(c.valida_hasta)}` : 'Revísala y respóndele al negocio';
  if (c.estado === 'vencida') return 'Ya venció: pídele al negocio que te la actualice';
  return 'No la aceptaste';
}
