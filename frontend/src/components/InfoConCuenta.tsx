import React from 'react';
import { StyleProp, Text, View, ViewStyle } from 'react-native';
import { irAEntrar } from '../RootNavigation';
import { font, makeStyles, radius, useTheme } from '../theme';
import { PressableScale } from './anim';
import Icon from './Icon';

/**
 * Lo que falta por ver sin cuenta («Inicia sesión para ver los precios…»): va
 * donde irían esos datos. El servidor no los manda sin sesión (`limitado`). Al
 * tocarlo se entra y se vuelve a lo que se estaba viendo.
 */
export default function InfoConCuenta({ que, style }: {
  /** Lo que se ve al entrar: «los precios, el horario y la ubicación». */
  que: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <PressableScale style={[styles.caja, style]} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`Inicia sesión para ver ${que}`} onPress={irAEntrar}>
      <View style={styles.icono}>
        <Icon name="candado" size={17} color={c.goldText} strokeWidth={2} />
      </View>
      <Text style={styles.texto}>
        <Text style={styles.accion}>Inicia sesión</Text> para ver {que}
      </Text>
      <Icon name="chevron" size={16} color={c.chevron} strokeWidth={2.2} />
    </PressableScale>
  );
}

const useStyles = makeStyles(c => ({
  caja: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
  },
  icono: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accentSoft },
  texto: { flex: 1, color: c.text, fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
  accion: { color: c.goldText, fontFamily: font.bold },
}));
