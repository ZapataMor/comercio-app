/**
 * Fondo de vidrio para un botón o una tarjeta que flota sobre algo (el mapa): con el vidrio
 * nativo (Android 13+) se ve a través lo que tiene detrás —la vista con el
 * nativeID `fuente`—; si no, el vidrio esmerilado de siempre (FondoVidrio).
 *
 * Va de primer hijo del botón, que no lleva fondo ni sombra propios: la
 * sombra la dibuja el vidrio. No recibe toques.
 *
 * Los botones oscuros llevan un relleno sólido sobre el vidrio para cubrir
 * el reflejo interior y conservar la sombra exterior.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme';
import FondoVidrio from './FondoVidrio';
import VidrioNativo, { coloresVidrio, DESENFOQUE, MARGEN_SOMBRA, vidrioNativoDisponible } from './VidrioNativo';

/** Cuánto cubre el color del vidrio teñido (alfa en hexadecimal: 85 %). */
const ALFA_TENIDO = 'D9';

type Props = { fuente?: string; radio: number; color?: string; desenfoque?: number };

export default function SuperficieVidrio({ fuente, radio, color, desenfoque = DESENFOQUE }: Props) {
  const { c, modo } = useTheme();
  const nativo = vidrioNativoDisponible && !!fuente;
  const solido = color && (!nativo || (modo === 'dia' && color === c.brand));
  return (
    <>
      {nativo ? (
        <VidrioNativo
          fuente={fuente}
          colores={coloresVidrio(c, color && color + ALFA_TENIDO)}
          radio={radio}
          margen={MARGEN_SOMBRA}
          desenfoque={desenfoque}
          style={styles.vidrio}
        />
      ) : (
        <FondoVidrio radio={radio} />
      )}
      {/* Mantener montado el relleno redondeado al alternar opciones en Android. */}
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { borderRadius: radio, backgroundColor: color ?? c.brand }, !solido && styles.oculto]}
      />
    </>
  );
}

/** Tinta de íconos y textos sobre el vidrio: oscura de día, clara de noche (el mapa sigue el modo). */
export function useTintaVidrio(): string {
  const { c, modo } = useTheme();
  return modo === 'noche' ? c.vidrioTintaClara : c.vidrioTinta;
}

const styles = StyleSheet.create({
  oculto: { opacity: 0 },
  vidrio: { position: 'absolute', top: -MARGEN_SOMBRA, right: -MARGEN_SOMBRA, bottom: -MARGEN_SOMBRA, left: -MARGEN_SOMBRA },
});
