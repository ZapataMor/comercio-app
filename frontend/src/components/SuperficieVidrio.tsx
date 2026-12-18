/**
 * Fondo de vidrio para un botón que flota sobre algo (el mapa): con el vidrio
 * nativo (Android 13+) se ve a través lo que tiene detrás —la vista con el
 * nativeID `fuente`—; si no, el vidrio esmerilado de siempre (FondoVidrio).
 *
 * Va de primer hijo del botón, que no lleva fondo ni sombra propios: la
 * sombra la dibuja el vidrio. No recibe toques.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import { useTheme } from '../theme';
import FondoVidrio from './FondoVidrio';
import VidrioNativo, { coloresVidrio, DESENFOQUE, MARGEN_SOMBRA, vidrioNativoDisponible } from './VidrioNativo';

export default function SuperficieVidrio({ fuente, radio }: { fuente?: string; radio: number }) {
  const { c } = useTheme();
  if (!vidrioNativoDisponible || !fuente) return <FondoVidrio radio={radio} />;
  return (
    <VidrioNativo
      fuente={fuente}
      colores={coloresVidrio(c)}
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
