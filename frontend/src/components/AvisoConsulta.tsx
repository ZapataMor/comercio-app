/**
 * En Explorar: la entrada a «Pregúntale a las droguerías» y, si tengo una
 * consulta abierta, cuántas ofertas lleva (un toque la abre).
 */
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { Consulta, getConsultas } from '../api';
import { useAuth } from '../AuthContext';
import { font, makeStyles, radius, useTheme } from '../theme';
import { usePolling } from '../usePolling';
import { PressableScale } from './anim';
import Icon from './Icon';

export default function AvisoConsulta() {
  const { c } = useTheme();
  const styles = useStyles();
  const navigation = useNavigation<any>();
  const { auth } = useAuth();
  const token = auth?.token;
  const [abiertas, setAbiertas] = useState<Consulta[]>([]);

  const cargar = useCallback(() => {
    if (!token) return;
    getConsultas(token)
      .then(l => setAbiertas(l.filter(x => x.estado === 'abierta')))
      // Sin red se deja lo que había: es un atajo, no la lista.
      .catch(() => {});
  }, [token]);

  useFocusEffect(cargar);
  usePolling(cargar, 60000, ['solicitudes']);

  if (!token) return null;

  return (
    <View style={styles.grupo}>
      {abiertas.map(s => {
        const n = s.ofertas.filter(o => o.estado === 'pendiente').length;
        return (
          <PressableScale
            key={s.id}
            style={styles.abierta}
            onPress={() => navigation.navigate('Consulta', { id: s.id })}
            accessibilityRole="button"
            accessibilityLabel={`Tu consulta: ${s.texto}. ${n} ofertas`}>
            <View style={styles.contador}>
              <Text style={styles.contadorTxt}>{n}</Text>
            </View>
            <View style={styles.texto}>
              <Text style={styles.titulo} numberOfLines={1}>«{s.texto}»</Text>
              <Text style={styles.ver}>{n === 0 ? 'Esperando ofertas de las droguerías…' : `${n} oferta${n === 1 ? '' : 's'} · compáralas y elige ›`}</Text>
            </View>
          </PressableScale>
        );
      })}
      <PressableScale
        style={styles.entrada}
        onPress={() => navigation.navigate('ConsultarDrogueria')}
        accessibilityRole="button"
        accessibilityLabel="Pregúntale a las droguerías cercanas qué tomar">
        <View style={styles.icono}>
          <Icon name="hospital" size={20} color={c.onAccent} />
        </View>
        <View style={styles.texto}>
          <Text style={styles.titulo}>¿Te sientes mal?</Text>
          <Text style={styles.detalle}>Cuéntalo y las droguerías cercanas te ofrecen qué tomar. Tú eliges.</Text>
        </View>
        <Icon name="atras" size={16} color={c.chevron} style={styles.flecha} />
      </PressableScale>
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  grupo: { gap: 10, marginBottom: 16 },
  entrada: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: c.surface,
    ...shadow.soft,
  },
  icono: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.accent,
  },
  texto: { flex: 1, gap: 2 },
  titulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  detalle: { color: c.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
  flecha: { transform: [{ rotate: '180deg' }] },
  abierta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: c.accent,
    backgroundColor: c.surface,
  },
  contador: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.accentSoft,
  },
  contadorTxt: { color: c.goldText, fontFamily: font.display, fontSize: 18 },
  ver: { color: c.goldText, fontFamily: font.semibold, fontSize: 13 },
}));
