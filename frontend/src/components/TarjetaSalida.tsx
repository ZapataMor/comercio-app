/**
 * Un viaje programado en una lista: cuándo sale, de dónde a dónde, en qué,
 * cuánto cuesta cada cupo y, bien visible, cuántos quedan.
 */
import React from 'react';
import { Text, View } from 'react-native';
import { Salida } from '../api';
import { cuandoTexto, cuposTexto, esCarga, estadoSalida, restantesTexto, rutaTexto } from '../salidas';
import { font, makeStyles, radius, useTheme } from '../theme';
import { pesos, primerNombre, vehiculo } from '../viajes';
import { PressableScale } from './anim';
import Icon from './Icon';
import { Estrellas } from './PiezasViaje';

/** Un punto por cupo: los apartados llenos y los libres vacíos. */
export function PuntosCupos({ total, apartados }: { total: number; apartados: number }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.puntos} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[styles.punto, { backgroundColor: i < apartados ? c.chevron : c.success }]} />
      ))}
    </View>
  );
}

export default function TarjetaSalida({ salida: s, onPress }: { salida: Salida; onPress: () => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  const v = vehiculo(s.vehiculo);
  const lleno = s.restantes <= 0;
  const mia = s.mi_reserva?.estado === 'confirmada' ? s.mi_reserva : null;
  const programada = s.estado === 'programada';
  const quedan = programada ? restantesTexto(s) : estadoSalida[s.estado];

  return (
    <PressableScale
      style={styles.tarjeta}
      scaleTo={0.98}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${v.texto}, ${rutaTexto(s)}, ${cuandoTexto(s.sale_at)}${s.limitado ? '' : `, ${pesos(s.precio_cupo)} cada uno`}. ${quedan}`}>
      <View style={styles.fila}>
        <View style={styles.icono}>
          <Icon name={v.icono} size={24} color={c.goldText} />
        </View>
        <View style={styles.lleno}>
          <Text style={styles.cuando}>{cuandoTexto(s.sale_at)}</Text>
          <Text style={styles.ruta} numberOfLines={2}>
            {rutaTexto(s)}
          </Text>
        </View>
        {!s.limitado && (
          <View style={styles.precio}>
            <Text style={styles.monto}>{pesos(s.precio_cupo)}</Text>
            <Text style={styles.cada}>{esCarga(s) ? 'cada espacio' : 'cada cupo'}</Text>
          </View>
        )}
      </View>
      <View style={styles.pie}>
        {s.soy_conductor || !s.conductor ? (
          <Text style={styles.nombre}>{s.soy_conductor ? 'Tu viaje' : ''}</Text>
        ) : (
          <View style={styles.lleno}>
            <Text style={styles.nombre} numberOfLines={1}>
              {primerNombre(s.conductor.nombre)}
              {s.conductor.marca ? ` · ${s.conductor.marca}` : ''}
            </Text>
            <Estrellas estrellas={s.conductor.estrellas} viajes={s.conductor.viajes} />
          </View>
        )}
        <View style={styles.cupos}>
          {programada && <PuntosCupos total={s.cupos} apartados={s.apartados} />}
          <Text style={[styles.quedan, { color: s.estado === 'cancelada' ? c.danger : lleno || !programada ? c.muted : c.success }]}>{quedan}</Text>
        </View>
      </View>
      {!!mia && (
        <View style={styles.mia}>
          <Icon name="check" size={14} color={c.success} strokeWidth={2.4} />
          <Text style={styles.miaTxt}>Apartaste {cuposTexto(mia.cupos, esCarga(s))}</Text>
        </View>
      )}
    </PressableScale>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  lleno: { flex: 1 },
  tarjeta: { marginTop: 12, padding: 16, borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, ...shadow.low },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icono: { width: 46, height: 46, borderRadius: 23, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  cuando: { color: c.goldText, fontFamily: font.bold, fontSize: 14 },
  ruta: { color: c.textStrong, fontFamily: font.bold, fontSize: 16, marginTop: 1 },
  precio: { alignItems: 'flex-end' },
  monto: { color: c.textStrong, fontFamily: font.display, fontSize: 18 },
  cada: { color: c.muted, fontFamily: font.regular, fontSize: 12 },
  pie: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.border },
  nombre: { color: c.text, fontFamily: font.semibold, fontSize: 14 },
  cupos: { alignItems: 'flex-end', gap: 5 },
  quedan: { fontFamily: font.bold, fontSize: 14 },
  puntos: { flexDirection: 'row', gap: 4 },
  punto: { width: 9, height: 9, borderRadius: 4.5 },
  mia: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  miaTxt: { color: c.success, fontFamily: font.semibold, fontSize: 13 },
}));
