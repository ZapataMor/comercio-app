/**
 * Conductor de Transporte: su posición se comparte mientras está en línea o
 * lleva a un pasajero (también en un viaje programado), en cualquier pantalla y también con la app cerrada (el
 * mismo rastreo del domiciliario). Pregunta cada tanto al servidor si le toca,
 * y al instante cuando le avisan en vivo de un cambio en sus viajes o su perfil.
 *
 * Al domiciliario no se le monta: su OfertaPedido ya comparte la posición y el
 * servidor tiene en cuenta los viajes al decidir.
 */
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getConductor } from '../api';
import { useAuth } from '../AuthContext';
import { useToast } from '../Toast';
import { useCompartirUbicacion } from '../ubicacion';
import { useAvisosEnVivo } from '../usePolling';

const CADA_MS = 60000;

export default function RastreoConductor() {
  const { auth } = useAuth();
  const token = auth!.token;
  const toast = useToast();
  // null hasta saberlo: al reabrir la app no se apaga el GPS que siguió compartiendo.
  const [compartir, setCompartir] = useState<boolean | null>(null);

  const revisar = useCallback(() => {
    getConductor(token)
      .then(r => setCompartir(r.compartir_ubicacion))
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    revisar();
    const t = setInterval(() => AppState.currentState === 'active' && revisar(), CADA_MS);
    const sub = AppState.addEventListener('change', e => e === 'active' && revisar());
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [revisar]);

  useAvisosEnVivo(['viajes', 'salidas', 'perfil'], revisar);

  useCompartirUbicacion(token, auth!.user.id, compartir, motivo =>
    toast.error(motivo === 'permiso' ? 'Activa tu ubicación' : 'Enciende la ubicación', 'Así te llegan las solicitudes cercanas y el pasajero te ve llegar.'),
  );

  return null;
}
