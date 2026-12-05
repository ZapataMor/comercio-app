import React from 'react';
import { Text } from 'react-native';
import { irAEntrar } from '../RootNavigation';
import { font, makeStyles } from '../theme';
import { PressableScale } from './anim';

/**
 * «Entrar» en la barra de arriba para quien explora sin cuenta. Al entrar
 * vuelve a la tienda o la propiedad que estaba viendo.
 */
export default function BotonEntrar() {
  const styles = useStyles();
  return (
    <PressableScale
      style={styles.boton}
      scaleTo={0.94}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel="Entrar o crear cuenta"
      onPress={irAEntrar}>
      <Text style={styles.texto} maxFontSizeMultiplier={1.2}>Entrar</Text>
    </PressableScale>
  );
}

// Radio = mitad del alto: con radius.pill algunos teléfonos dibujan esquinas rectas.
const ALTO = 36;

const useStyles = makeStyles(c => ({
  boton: {
    height: ALTO,
    paddingHorizontal: 16,
    borderRadius: ALTO / 2,
    backgroundColor: c.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texto: { color: c.onAccent, fontFamily: font.bold, fontSize: 14 },
}));
