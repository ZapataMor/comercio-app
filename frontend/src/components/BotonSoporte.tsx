/**
 * Enlace «Escribir a soporte» para el pie de una pantalla (detalle de un
 * pedido). Sin número de soporte configurado no se muestra.
 */
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { font, makeStyles, useTheme } from '../theme';
import { useSoporte } from '../useSoporte';
import Icon from './Icon';

export default function BotonSoporte({ mensaje }: { mensaje?: string }) {
  const { c } = useTheme();
  const styles = useStyles();
  const { disponible, horario, abrir } = useSoporte();
  if (!disponible) return null;

  return (
    <TouchableOpacity
      style={styles.boton}
      onPress={() => abrir(mensaje)}
      accessibilityRole="button"
      accessibilityLabel="Escribir a soporte de Vitrina por WhatsApp"
      accessibilityHint={horario}>
      <Icon name="whatsapp" size={18} color={c.goldText} />
      <View style={styles.textos}>
        <Text style={styles.titulo}>Escribir a soporte de Vitrina</Text>
        {!!horario && <Text style={styles.horario}>{horario}</Text>}
      </View>
    </TouchableOpacity>
  );
}

const useStyles = makeStyles(c => ({
  boton: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  textos: { flex: 1 },
  titulo: { color: c.goldText, fontFamily: font.semibold, fontSize: 14 },
  horario: { color: c.muted, fontFamily: font.regular, fontSize: 12, marginTop: 1 },
}));
