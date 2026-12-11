/**
 * Tarjeta arriba del Inicio y de Explorar cuando un negocio le mandó al
 * cliente una cotización que todavía no responde (Pedidos a la medida). Un
 * toque la abre para aprobarla; con varias, abre «Mis cotizaciones».
 */
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { CotizacionCliente, getMisCotizaciones } from '../api';
import { useAuth } from '../AuthContext';
import { pesos } from '../propiedades';
import { font, makeStyles, radius, useTheme } from '../theme';
import { usePolling } from '../usePolling';
import { PressableScale } from './anim';
import Icon from './Icon';

export default function AvisoCotizacion() {
  const { c } = useTheme();
  const styles = useStyles();
  const navigation = useNavigation<any>();
  const { auth } = useAuth();
  const token = auth?.token;
  const [pendientes, setPendientes] = useState<CotizacionCliente[]>([]);

  const cargar = useCallback(() => {
    if (!token) return;
    getMisCotizaciones(token)
      .then(l => setPendientes(l.filter(x => x.puede_responder)))
      // Sin red se deja lo que había: es un atajo, no la lista.
      .catch(() => {});
  }, [token]);

  useFocusEffect(cargar);
  usePolling(cargar, 60000, ['cotizaciones']);

  if (pendientes.length === 0) return null;
  const cot = pendientes[0];
  const varias = pendientes.length > 1;

  return (
    <PressableScale
      style={styles.tarjeta}
      onPress={() => (varias ? navigation.navigate('MisCotizaciones') : navigation.navigate('Cotizacion', { id: cot.id, titulo: cot.codigo }))}
      accessibilityRole="button"
      accessibilityLabel={varias ? `Tienes ${pendientes.length} cotizaciones por responder` : `${cot.negocio.nombre} te mandó una cotización: ${cot.titulo}`}>
      <View style={styles.icono}>
        <Icon name="lista" size={22} color={c.warning} />
      </View>
      <View style={styles.texto}>
        <Text style={styles.titulo} numberOfLines={2}>
          {varias ? `Tienes ${pendientes.length} cotizaciones por responder` : `${cot.negocio.nombre} te mandó una cotización`}
        </Text>
        {!varias && (
          <Text style={styles.detalle} numberOfLines={1}>
            {pesos(cot.total)} · {cot.titulo}
          </Text>
        )}
        <Text style={styles.ver}>{varias ? 'Ver mis cotizaciones' : 'Revisarla'} ›</Text>
      </View>
    </PressableScale>
  );
}

const useStyles = makeStyles(c => ({
  tarjeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    marginBottom: 16,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: c.warning,
    backgroundColor: c.surface,
  },
  icono: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.warningSoft,
  },
  texto: { flex: 1 },
  titulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 16, lineHeight: 21 },
  detalle: { color: c.text, fontFamily: font.regular, fontSize: 14, marginTop: 2 },
  ver: { color: c.goldText, fontFamily: font.bold, fontSize: 15, marginTop: 6 },
}));
