/**
 * «Domiciliarios bloqueados» en Mi información: los que bloqueé desde un
 * pedido, para desbloquearlos. Sin ninguno no se muestra.
 */
import React, { useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { BloqueoDomiciliario, desbloquearDomiciliario, getBloqueosDomiciliario } from '../api';
import { useAuth } from '../AuthContext';
import { messageFromError } from '../formErrors';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { useLectura } from '../useLectura';
import Icon from './Icon';

export default function DomiciliariosBloqueados() {
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const toast = useToast();
  const [bloqueos, setBloqueos] = useState<BloqueoDomiciliario[]>([]);
  const [quitando, setQuitando] = useState<number | null>(null);
  const token = auth?.token ?? '';

  useLectura(() => {
    if (!token) return;
    getBloqueosDomiciliario(token).then(setBloqueos).catch(() => {});
  }, [token]);

  if (bloqueos.length === 0) return null;

  async function desbloquear(b: BloqueoDomiciliario) {
    setQuitando(b.id);
    try {
      toast.exito('Desbloqueado', await desbloquearDomiciliario(token, b.id));
      setBloqueos(lista => lista.filter(x => x.id !== b.id));
    } catch (e) {
      toast.error('No se pudo desbloquear', messageFromError(e));
    } finally {
      setQuitando(null);
    }
  }

  return (
    <View style={styles.caja}>
      <Text style={styles.titulo}>Domiciliarios bloqueados</Text>
      <Text style={styles.ayuda}>No te llevan pedidos ni ven los que te llevaron.</Text>
      {bloqueos.map(b => (
        <View key={b.id} style={styles.fila}>
          <Icon name="moto" size={18} color={c.muted} />
          <View style={styles.textos}>
            <Text style={styles.nombre}>{b.nombre}</Text>
            {!!b.desde && <Text style={styles.desde}>Desde el {b.desde}</Text>}
          </View>
          <TouchableOpacity onPress={() => desbloquear(b)} disabled={quitando !== null} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Desbloquear a ${b.nombre}`}>
            {quitando === b.id ? <ActivityIndicator color={c.accent} /> : <Text style={styles.quitar}>Desbloquear</Text>}
          </TouchableOpacity>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  caja: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 16, marginTop: 16, ...shadow.low },
  titulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 13, marginTop: 2, marginBottom: 8 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.border },
  textos: { flex: 1 },
  nombre: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14 },
  desde: { color: c.muted, fontFamily: font.regular, fontSize: 12 },
  quitar: { color: c.goldText, fontFamily: font.bold, fontSize: 14 },
}));
