import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme';
import VidrioLiquido, { tonoVidrioApp } from './VidrioLiquido';

/** Fondo decorativo para botones y paneles, sin desenfoque nativo por cada elemento. */
export default function FondoVidrio({ radio, sinSombra = false }: { radio: number; sinSombra?: boolean }) {
  const { c } = useTheme();
  // Atenuar juntos el bisel, los reflejos y el filo, sin perder el tinte
  // que da contraste al texto sobre la pantalla desenfocada.
  const tono = tonoVidrioApp(c);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radio, backgroundColor: tono.relleno }]}>
      <VidrioLiquido
        radio={radio}
        tono={{ ...tono, relleno: 'transparent' }}
        desenfoque={0}
        sombra={sinSombra ? 'none' : undefined}
        style={[StyleSheet.absoluteFill, { opacity: 0.26 }]}
      />
    </View>
  );
}
