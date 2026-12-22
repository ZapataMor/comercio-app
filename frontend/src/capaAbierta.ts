/**
 * Las fichas (producto, servicio, vista previa) no son un <Modal> nativo sino una
 * capa sobre la pantalla, y los avisos salen por encima. Mientras haya una
 * abierta, «¿No sabes cómo hacer algo?» no sale: le tapaba la X de cerrar.
 */
import { useEffect, useSyncExternalStore } from 'react';

let abiertas = 0;
const oyentes = new Set<() => void>();

function sumar(n: number) {
  abiertas += n;
  oyentes.forEach(o => o());
}

/** La usa la ficha: cuenta como abierta mientras esté montada. */
export function useCapaAbierta() {
  useEffect(() => {
    sumar(1);
    return () => sumar(-1);
  }, []);
}

const suscribir = (oyente: () => void) => {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
};

export const useHayCapaAbierta = () => useSyncExternalStore(suscribir, () => abiertas > 0);
