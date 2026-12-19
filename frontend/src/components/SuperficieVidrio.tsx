/**
 * Fondo de vidrio para un botón o una tarjeta que flota sobre algo (el mapa): con el vidrio
 * nativo (Android 13+) se ve a través lo que tiene detrás —la vista con el
 * nativeID `fuente`—; si no, el vidrio esmerilado de siempre (FondoVidrio).
 *
 * Va de primer hijo del botón, que no lleva fondo ni sombra propios: la
 * sombra la dibuja el vidrio. No recibe toques.
 *
 * Con `color` es vidrio teñido (el botón principal o la opción elegida): casi
 * del color entero, para que se lea el texto, con el canto curvado del vidrio.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme';
import FondoVidrio from './FondoVidrio';
import VidrioNativo, { coloresVidrio, DESENFOQUE, MARGEN_SOMBRA, vidrioNativoDisponible } from './VidrioNativo';

/** Cuánto cubre el color del vidrio teñido (alfa en hexadecimal: 85 %). */
const ALFA_TENIDO = 'D9';

export default function SuperficieVidrio({ fuente, radio, color }: { fuente?: string; radio: number; color?: string }) {
  const { c } = useTheme();
  if (!vidrioNativoDisponible || !fuente) {
    return (
      <>
        <FondoVidrio radio={radio} />
        {/* Siempre montado: un fondo agregado después sale sin esquinas en Android. */}
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { borderRadius: radio, backgroundColor: color ?? c.brand, opacity: color ? 1 : 0 }]}
        />
      </>
    );
  }
  return (
    <VidrioNativo
      fuente={fuente}
      colores={coloresVidrio(c, color && color + ALFA_TENIDO)}
      radio={radio}
      margen={MARGEN_SOMBRA}
      desenfoque={DESENFOQUE}
      style={styles.vidrio}
    />
  );
}

/** Tinta de íconos y textos sobre el vidrio: oscura de día, clara de noche (el mapa sigue el modo). */
export function useTintaVidrio(): string {
  const { c, modo } = useTheme();
  return modo === 'noche' ? c.vidrioTintaClara : c.vidrioTinta;
}

const styles = StyleSheet.create({
  vidrio: { position: 'absolute', top: -MARGEN_SOMBRA, right: -MARGEN_SOMBRA, bottom: -MARGEN_SOMBRA, left: -MARGEN_SOMBRA },
});
