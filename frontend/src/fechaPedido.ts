/** Cuándo se hizo un pedido, como se dice hablando: «Hoy, 1:47 p. m.». */
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** `texto` viene del servidor como «30/12/2026 13:47»; si no, se deja igual. */
export function fechaPedido(texto: string, ahora = new Date()): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/.exec(texto);
  if (!m) return texto;
  const [dia, mes, ano, h] = m.slice(1).map(Number);
  const hora = `${h % 12 || 12}:${m[5]} ${h < 12 ? 'a. m.' : 'p. m.'}`;
  const medianoche = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const pasados = Math.round((medianoche(ahora) - new Date(ano, mes - 1, dia).getTime()) / 86400000);
  if (pasados === 0) return `Hoy, ${hora}`;
  if (pasados === 1) return `Ayer, ${hora}`;
  return `${dia} ${MESES[mes - 1]}${ano === ahora.getFullYear() ? '' : ` ${ano}`}, ${hora}`;
}
