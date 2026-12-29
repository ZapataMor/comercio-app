/**
 * «¿Dónde atiendes?» de un negocio: en un local, con su dirección y su punto
 * a la vista, o desde la casa, bajo pedido. Desde la casa no sale en el mapa:
 * la dirección solo la ve quien va a recoger un pedido o tiene una cita
 * confirmada (lo cuida el servidor).
 */
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { font, makeStyles, radius, useTheme } from '../theme';
import Icon, { IconName } from './Icon';

const OPCIONES: { desdeCasa: boolean; icono: IconName; titulo: string; detalle: string }[] = [
  { desdeCasa: false, icono: 'tienda', titulo: 'En un local', detalle: 'La gente puede ir. Ven tu dirección y sales en el mapa.' },
  { desdeCasa: true, icono: 'casa', titulo: 'Desde mi casa, bajo pedido', detalle: 'No sales en el mapa. Tu dirección solo la ve quien va a recoger un pedido o tiene una cita confirmada.' },
];

export default function DondeAtiende({ desdeCasa, onCambiar, disabled }: {
  desdeCasa: boolean;
  onCambiar: (desdeCasa: boolean) => void;
  disabled?: boolean;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.lista} accessibilityRole="radiogroup">
      {OPCIONES.map(o => {
        const elegida = o.desdeCasa === desdeCasa;
        return (
          <TouchableOpacity
            key={o.titulo}
            style={[styles.opcion, elegida && styles.opcionElegida]}
            onPress={() => onCambiar(o.desdeCasa)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityLabel={`${o.titulo}. ${o.detalle}`}
            accessibilityState={{ selected: elegida, disabled: !!disabled }}>
            <Icon name={o.icono} size={20} color={elegida ? c.accent : c.muted} />
            <View style={styles.textos}>
              <Text style={styles.titulo}>{o.titulo}</Text>
              <Text style={styles.detalle}>{o.detalle}</Text>
            </View>
            <View style={styles.marca}>
              {elegida && <Icon name="check" size={16} color={c.accent} />}
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(c => ({
  lista: { gap: 8, marginBottom: 14 },
  opcion: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12,
    borderRadius: radius.md, borderWidth: 1.5, borderColor: c.border, backgroundColor: c.surface,
  },
  opcionElegida: { borderColor: c.accent },
  textos: { flex: 1 },
  titulo: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14 },
  detalle: { color: c.muted, fontFamily: font.regular, fontSize: 12, lineHeight: 17, marginTop: 2 },
  marca: { width: 16 },
}));
