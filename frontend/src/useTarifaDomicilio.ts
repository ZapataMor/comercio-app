import { useCallback, useState } from 'react';
import { getTarifaDomicilio } from './api';
import { useAuth } from './AuthContext';
import { recordarTarifa, tarifaRecordada } from './tarifaRecordada';
import { useLectura } from './useLectura';
import { useEnVivo } from './usePolling';

/**
 * Lo que cuesta el domicilio hoy (es uno solo para toda la ciudad), para
 * mostrarlo desde la tienda y el carrito y no solo al confirmar. Mientras
 * consulta, la última que se supo; null si no hay ninguna o si no se pudo consultar: entonces no se muestra nada (nunca $0).
 */
export function useTarifaDomicilio(activa = true): number | null {
  const { auth } = useAuth();
  // Sin cuenta también se consulta (vacío = petición sin sesión).
  const token = auth?.token ?? '';
  const [tarifa, setTarifa] = useState<number | null>(tarifaRecordada);
  const cargar = useCallback(() => {
    if (!activa) return;
    getTarifaDomicilio(token)
      .then(valor => {
        recordarTarifa(valor);
        setTarifa(valor);
      })
      .catch(() => {
        recordarTarifa(null);
        setTarifa(null);
      });
  }, [token, activa]);
  useLectura(cargar, [cargar]);
  // El administrador la cambia: se ve al instante.
  useEnVivo(['ajustes'], cargar);
  return activa ? tarifa : null;
}
