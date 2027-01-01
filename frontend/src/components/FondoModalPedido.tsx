import React from 'react';
import { StyleSheet, View } from 'react-native';
import { radius, useTheme } from '../theme';
import { FONDO_APP } from './Desenfoque';
import SuperficieVidrio from './SuperficieVidrio';
import { vidrioNativoDisponible } from './VidrioNativo';

/** Como en Ruta, con más desenfoque para que no se lean los pedidos de atrás. */
const styles = StyleSheet.create({ velo: { borderRadius: radius.xl, opacity: 0.7 } });

export default function FondoModalPedido() {
  const { c } = useTheme();
  return (
    <>
      {!vidrioNativoDisponible && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius.xl, backgroundColor: c.bg }]} />
      )}
      <SuperficieVidrio fuente={FONDO_APP} radio={radius.xl} desenfoque={12} />
      {/* Un velo: sin él, un botón amarillo de atrás se ve como una franja sobre el texto. */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.velo, { backgroundColor: c.bg }]} />
    </>
  );
}
