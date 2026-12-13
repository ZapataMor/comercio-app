/**
 * En Explorar: las entradas a «Pregúntale a las droguerías» y «Cotiza tu
 * mercado» y, si tengo una consulta abierta, cuántas ofertas lleva (un toque
 * la abre).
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
              <Text style={styles.titulo} numberOfLines={1}>{s.tipo === 'mercado' ? `🛒 ${s.texto}` : `«${s.texto}»`}</Text>
              <Text style={styles.ver}>
                {n === 0
                  ? `Esperando ofertas de las ${s.tipo === 'mercado' ? 'tiendas' : 'droguerías'}…`
                  : `${n} oferta${n === 1 ? '' : 's'} · compáralas y elige ›`}
              </Text>
            </View>
          </PressableScale>
        );
      })}
      <View style={styles.entradas}>
        <PressableScale
          style={styles.entrada}
          onPress={() => navigation.navigate('ConsultarDrogueria')}
          accessibilityRole="button"
          accessibilityLabel="¿Te sientes mal? Pregúntale a las droguerías cercanas qué tomar">
          <View style={styles.icono}>
            <Icon name="hospital" size={18} color={c.onAccent} />
          </View>
          <Text style={styles.titulo}>¿Te sientes mal?</Text>
          <Text style={styles.detalle}>Las droguerías cerca te ofrecen qué tomar.</Text>
        </PressableScale>
        <PressableScale
          style={styles.entrada}
          onPress={() => navigation.navigate('ConsultarMercado')}
          accessibilityRole="button"
          accessibilityLabel="Cotiza tu mercado: las tiendas cercanas te dicen cuánto te sale tu lista">
          <View style={styles.icono}>
            <Icon name="carrito" size={18} color={c.onAccent} />
          </View>
          <Text style={styles.titulo}>Cotiza tu mercado</Text>
          <Text style={styles.detalle}>Las tiendas cerca te dicen cuánto sale tu lista.</Text>
        </PressableScale>
      </View>
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  grupo: { gap: 10, marginBottom: 16 },
  entradas: { flexDirection: 'row', gap: 10 },
  entrada: {
    flex: 1,
    gap: 6,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: c.surface,
    ...shadow.soft,
  },
  icono: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.accent,
  },
  texto: { flex: 1, gap: 2 },
  titulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  detalle: { color: c.muted, fontFamily: font.regular, fontSize: 12, lineHeight: 17 },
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
