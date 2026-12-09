/**
 * Los documentos del conductor de Transporte (licencia, SOAT y técnico-mecánica):
 * cómo se escribe la fecha en que vencen y qué avisarle cuando se acerca.
 */
import { DocumentoConductor } from './api';

/** '2027-01-24' → '24/01/2027'. */
export function fechaCorta(iso: string | null | undefined): string {
  if (!iso) return '';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

/** Mientras escribe solo números: '24012027' → '24/01/2027'. */
export function mascaraFecha(texto: string): string {
  const n = texto.replace(/\D/g, '').slice(0, 8);
  return [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join('/');
}

/** '24/01/2027' → '2027-01-24', o null si la fecha no existe. */
export function isoDesdeTexto(texto: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim());
  if (!m) return null;
  const [d, mes, a] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const f = new Date(a, mes - 1, d);
  if (f.getFullYear() !== a || f.getMonth() !== mes - 1 || f.getDate() !== d) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/** 'hoy', 'mañana', 'en 7 días'. */
export function cuandoVence(dias: number): string {
  return dias <= 0 ? 'hoy' : dias === 1 ? 'mañana' : `en ${dias} días`;
}

/**
 * Lo más urgente de sus documentos, para el aviso de arriba: uno vencido o sin
 * subir (no puede trabajar) o uno que vence pronto. Null si todo está al día.
 */
export function avisoDocumentos(docs: DocumentoConductor[] | undefined): { urgente: boolean; titulo: string; texto: string } | null {
  const lista = docs ?? [];
  const vencido = lista.find(d => d.estado === 'vencido');
  if (vencido) {
    return { urgente: true, titulo: `Tu ${vencido.nombre} venció`, texto: 'No puedes llevar pasajeros hasta que subas el nuevo.' };
  }
  const falta = lista.find(d => d.estado === 'falta');
  if (falta) {
    return { urgente: true, titulo: 'Faltan tus documentos', texto: `Sube la foto de tu ${falta.nombre} y hasta cuándo vale para poder trabajar.` };
  }
  const pronto = lista.filter(d => d.estado === 'por_vencer').sort((a, b) => (a.dias ?? 0) - (b.dias ?? 0))[0];
  if (pronto) {
    return {
      urgente: false,
      titulo: `Tu ${pronto.nombre} vence ${cuandoVence(pronto.dias ?? 0)}`,
      texto: `Vale hasta el ${fechaCorta(pronto.vence)}. Renuévalo y sube la foto nueva para no quedarte sin trabajar.`,
    };
  }
  return null;
}
