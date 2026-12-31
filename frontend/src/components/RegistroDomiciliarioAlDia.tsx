/**
 * Quien pidió ser domiciliario puede estar en cualquier pantalla cuando lo
 * aprueban o le piden corregir algo. Trae su cuenta al día con el aviso en vivo
 * (y al volver a la app), para que el menú no siga diciendo «Estamos revisando
 * tus datos». Se monta solo mientras la solicitud esté abierta.
 */
import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';
import { getRegistroDomiciliario } from '../api';
import { useAuth } from '../AuthContext';
import { useAvisosEnVivo } from '../usePolling';

export default function RegistroDomiciliarioAlDia() {
  const { auth, actualizarUsuario } = useAuth();
  const token = auth!.token;

  const revisar = useCallback(() => {
    getRegistroDomiciliario(token)
      .then(r => actualizarUsuario(r.user))
      .catch(() => {});
  }, [token, actualizarUsuario]);

  useEffect(() => {
    revisar();
    const sub = AppState.addEventListener('change', e => e === 'active' && revisar());
    return () => sub.remove();
  }, [revisar]);

  useAvisosEnVivo(['perfil'], revisar);

  return null;
}
