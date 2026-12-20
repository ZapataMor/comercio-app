import { NavigationContext } from '@react-navigation/native';
import { useContext, useEffect, useRef } from 'react';

/** Actualiza lo ya cargado sin lanzar una ráfaga de una petición por página. */
export async function leerPaginas<T>(cantidad: number, pedir: (pagina: number) => Promise<T>, vigente: () => boolean) {
  const respuestas: T[] = [];
  for (let primera = 1; primera <= cantidad; primera += 2) {
    if (!vigente()) return null;
    const lote = [pedir(primera)];
    if (primera < cantidad) lote.push(pedir(primera + 1));
    // Si falla una, esperar también la otra antes de admitir otro lote.
    for (const resultado of await Promise.allSettled(lote)) {
      if (resultado.status === 'rejected') return null;
      respuestas.push(resultado.value);
    }
  }
  return vigente() ? respuestas : null;
}

/** Una actualización a la vez. Si llegan más avisos se agrupan en una sola al terminar. */
export function useRefrescarPaginas() {
  const navegacion = useContext(NavigationContext);
  const montada = useRef(true);
  const actualizando = useRef(false);
  const pendiente = useRef<(() => void) | null>(null);
  useEffect(() => {
    montada.current = true;
    return () => { montada.current = false; };
  }, []);

  return function refrescar<T>(
    cantidad: number,
    pedir: (pagina: number) => Promise<T>,
    vigente: () => boolean,
    aplicar: (paginas: T[]) => void,
  ) {
    const visible = () => montada.current && vigente() && (navegacion?.isFocused() ?? true);
    if (!visible()) return;
    if (actualizando.current) {
      pendiente.current = () => refrescar(cantidad, pedir, vigente, aplicar);
      return;
    }
    actualizando.current = true;
    leerPaginas(cantidad, pedir, visible)
      .then(paginas => { if (paginas && visible()) aplicar(paginas); })
      .catch(() => {}) // Un fallo de respaldo no borra la lista visible.
      .finally(() => {
        actualizando.current = false;
        const siguiente = pendiente.current;
        pendiente.current = null;
        siguiente?.();
      });
  };
}
