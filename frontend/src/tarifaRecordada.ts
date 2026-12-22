/**
 * La última tarifa de domicilio que mandó el servidor. Con ella la tienda sale
 * completa desde el primer momento, mientras se consulta la de ahora.
 */
let tarifa: number | null = null;

export const tarifaRecordada = () => tarifa;

export function recordarTarifa(valor: number | null) {
  tarifa = valor;
}
