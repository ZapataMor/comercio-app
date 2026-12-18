import { useEffect, useState } from 'react';

/** Retrasa únicamente el indicador. El contenido aparece en cuanto está listo. */
export function useCargaDemorada(cargando: boolean) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!cargando) {
      setVisible(false);
      return;
    }
    const id = setTimeout(() => setVisible(true), 250);
    return () => clearTimeout(id);
  }, [cargando]);
  return cargando && visible;
}
