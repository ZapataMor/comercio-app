/**
 * Soporte de Vitrina por WhatsApp, en horario de oficina. El número y el
 * horario los da el servidor (/api/ajustes): sin número no hay botón. Fuera
 * del horario se avisa antes de abrir WhatsApp que la respuesta llega al volver.
 */
import { useCallback, useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { getSoporte, Soporte } from './api';
import { useAuth } from './AuthContext';
import { useConfirmar } from './components/Confirmacion';
import { useToast } from './Toast';

// Lo último que llegó: el botón aparece sin esperar al abrir otra pantalla.
let recordado: Soporte | null = null;

export function useSoporte() {
  const { auth } = useAuth();
  const token = auth?.token ?? '';
  const toast = useToast();
  const confirmar = useConfirmar();
  const [soporte, setSoporte] = useState<Soporte | null>(recordado);

  useEffect(() => {
    let vigente = true;
    getSoporte(token)
      .then(s => {
        recordado = s;
        if (vigente) setSoporte(s);
      })
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, [token]);

  /** Abre el chat con un mensaje inicial (p. ej. con el código del pedido). */
  const abrir = useCallback(
    async (mensaje = 'Hola, necesito ayuda con Vitrina.') => {
      // El horario se vuelve a preguntar: el que se leyó pudo quedar viejo.
      const s = await getSoporte(token).catch(() => recordado);
      if (s) recordado = s;
      if (!s?.whatsapp) {
        toast.info('Soporte no disponible', 'Intenta más tarde.');
        return;
      }
      const numero = s.whatsapp;
      const ir = () =>
        Linking.openURL(`https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`).catch(() =>
          toast.error('No se pudo abrir WhatsApp', '¿Lo tienes instalado?'),
        );
      if (s.en_horario) {
        await ir();
        return;
      }
      // «… 6:00 p. m.» ya termina en punto: no se le pone otro.
      const horario = s.horario.replace(/\.$/, '');
      confirmar({
        icono: 'reloj',
        titulo: 'Fuera del horario de atención',
        texto: `Atendemos ${horario.charAt(0).toLowerCase()}${horario.slice(1)}. Puedes escribirnos ahora y te respondemos en cuanto volvamos.`,
        textoBoton: 'Escribir igual',
        accion: ir,
      });
    },
    [token, toast, confirmar],
  );

  return { disponible: !!soporte?.whatsapp, horario: soporte?.horario ?? '', abrir };
}
