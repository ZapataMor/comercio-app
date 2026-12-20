import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme';
import VidrioLiquido, { tonoVidrioApp } from './VidrioLiquido';

/**
 * Fondo decorativo para botones y paneles, sin desenfoque nativo por cada elemento.
 *
 * `ligero`: el mismo tinte con solo el brillo de arriba y un filo parejo, en
 * dos vistas (sin capas de reflejo, bisel ni el SVG del filo, que además
 * espera a medirse). Para listas de muchos recuadros que se montan de golpe,
 * como los renglones de un menú: con el vidrio completo el menú de Mi perfil
 * tardaba ~0,5 s en aparecer.
 */
export default function FondoVidrio({ radio, sinSombra = false, ligero = false }: { radio: number; sinSombra?: boolean; ligero?: boolean }) {
  const { c } = useTheme();
  // Atenuar juntos el bisel, los reflejos y el filo, sin perder el tinte
  // que da contraste al texto sobre la pantalla desenfocada.
  const tono = tonoVidrioApp(c);
  if (ligero) {
    return (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radio, backgroundColor: tono.relleno }]}>
        <View
          style={[
            styles.filoLigero,
            {
              borderRadius: radio,
              borderColor: tono.luz,
              experimental_backgroundImage: `linear-gradient(180deg, ${tono.reflejo} 0%, rgba(255,255,255,0) 48%)`,
            },
          ]}
        />
      </View>
    );
  }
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

const styles = StyleSheet.create({
  // Filo y brillo atenuados como el vidrio completo (opacity 0,26).
  filoLigero: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderWidth: 1, opacity: 0.26 },
});
