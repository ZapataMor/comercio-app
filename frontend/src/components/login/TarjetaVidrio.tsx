/**
 * La tarjeta de acceso usa el mismo vidrio que la barra de Explorar. Solo se
 * refracta el carrusel con su filtro, nunca los campos ni el texto de encima.
 */
import React, { createContext, useContext } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme';
import VidrioLiquido, { tonoVidrioApp } from '../VidrioLiquido';
import VidrioNativo, { coloresVidrio, DESENFOQUE, MARGEN_SOMBRA as MARGEN, vidrioNativoDisponible } from '../VidrioNativo';

const RADIO = 28;

// Los diálogos del acceso comparten la foto de la pantalla que los abrió.
export const FondoAcceso = createContext<string | undefined>(undefined);

type Props = { ancho?: number; fuente?: string; children: React.ReactNode };

export default function TarjetaVidrio({ ancho, fuente, children }: Props) {
  const { c } = useTheme();
  const fondoModal = useContext(FondoAcceso);
  const fondo = fuente ?? fondoModal;
  const tamano = ancho ? { width: ancho } : styles.anchoCompleto;
  if (!vidrioNativoDisponible || !fondo) {
    return (
      <VidrioLiquido radio={RADIO} tono={tonoVidrioApp(c)} style={tamano} estiloInterior={styles.interior}>
        {children}
      </VidrioLiquido>
    );
  }
  return (
    <View style={[tamano, styles.interior]}>
      <VidrioNativo
        fuente={fondo}
        colores={coloresVidrio(c)}
        radio={RADIO}
        margen={MARGEN}
        desenfoque={DESENFOQUE}
        style={styles.vidrio}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  anchoCompleto: { alignSelf: 'stretch' },
  interior: { paddingTop: 24, paddingHorizontal: 22, paddingBottom: 14 },
  vidrio: { position: 'absolute', top: -MARGEN, right: -MARGEN, bottom: -MARGEN, left: -MARGEN },
});
