/**
 * En el detalle de un pedido mío con domiciliario: bloquearlo. Bloqueado, no
 * vuelve a llevarme pedidos (ni le llega el aviso) y deja de ver los que me
 * llevó. El pedido que lleve en este momento sigue hasta entregarlo. Se
 * desbloquea en «Mi información».
 */
import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { bloquearDomiciliario } from '../api';
import { useAuth } from '../AuthContext';
import { messageFromError } from '../formErrors';
import { font, makeStyles } from '../theme';
import { useToast } from '../Toast';
import { useConfirmar } from './Confirmacion';

type Props = { pedidoId: number; domiciliario: string; bloqueado: boolean; onBloqueado: () => void };

export default function BloquearDomiciliario({ pedidoId, domiciliario, bloqueado, onBloqueado }: Props) {
  const styles = useStyles();
  const { auth } = useAuth();
  const toast = useToast();
  const confirmar = useConfirmar();

  if (bloqueado) {
    return <Text style={styles.nota}>Bloqueaste a {domiciliario}. Puedes desbloquearlo en Mi información.</Text>;
  }

  function preguntar() {
    confirmar({
      icono: 'escudo',
      titulo: `¿Bloquear a ${domiciliario}?`,
      texto: 'No volverá a llevarte pedidos ni le llegarán los tuyos.',
      puntos: [
        { icono: 'moto', texto: 'Deja de ver los pedidos que te llevó.' },
        { icono: 'reloj', texto: 'Si lleva un pedido tuyo ahora, ese sigue hasta entregarlo.' },
        { icono: 'usuario', texto: 'No le avisamos que lo bloqueaste. Puedes desbloquearlo cuando quieras.' },
      ],
      textoBoton: 'Bloquear',
      peligro: true,
      accion: async () => {
        try {
          toast.exito('Domiciliario bloqueado', await bloquearDomiciliario(auth!.token, pedidoId));
          onBloqueado();
        } catch (e) {
          toast.error('No se pudo bloquear', messageFromError(e));
        }
      },
    });
  }

  return (
    <TouchableOpacity onPress={preguntar} accessibilityRole="button" hitSlop={8}>
      <Text style={styles.enlace}>Bloquear a este domiciliario</Text>
    </TouchableOpacity>
  );
}

const useStyles = makeStyles(c => ({
  enlace: { color: c.danger, fontFamily: font.semibold, fontSize: 14, paddingVertical: 8 },
  nota: { color: c.muted, fontFamily: font.regular, fontSize: 13, paddingVertical: 8 },
}));
