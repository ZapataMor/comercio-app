/**
 * Tarjeta de vidrio líquido de las pantallas de acceso (login, registro,
 * registro con Google y «¿Olvidaste tu clave?»): desenfoca lo que hay detrás,
 * con un tinte muy leve, un filo de luz que corre por el borde (brillante
 * arriba a la izquierda y abajo a la derecha) y un reflejo en la esquina de
 * arriba a la derecha. Ver VidrioLiquido.
 *
 * Profundidad: sombra exterior suave hacia abajo y, por dentro, luz que cae
 * desde arriba y sombra que sube desde abajo (boxShadow inset).
 *
 * El contenido va DENTRO del desenfoque (VidrioLiquido lo pone en una sola
 * vista hija con collapsable={false}): si Fabric la aplana, sus hijos cuelgan
 * directo del FrameLayout nativo y este los reacomoda (los íconos de los
 * campos salían gigantes o en la esquina de la tarjeta).
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ColoresLogin } from '../../theme';
import VidrioLiquido from '../VidrioLiquido';

const RADIO = 28;
const DESENFOQUE = 12;

type Props = { ancho?: number; c: ColoresLogin; children: React.ReactNode };

export default function TarjetaVidrio({ ancho, c, children }: Props) {
  return (
    <VidrioLiquido
      radio={RADIO}
      desenfoque={DESENFOQUE}
      tono={{ relleno: c.tarjetaRelleno, luz: c.tarjetaFilo, reflejo: c.tarjetaReflejo, sombra: c.tarjetaSombra }}
      sombra={`0px 30px 60px 0px ${c.tarjetaSombra}`}
      style={ancho ? { width: ancho } : styles.anchoCompleto}
      estiloInterior={styles.interior}>
      {/* luz desde arriba y sombra desde abajo, recortadas al radio */}
      <View
        pointerEvents="none"
        style={[
          styles.relieve,
          {
            boxShadow: `inset 0px 16px 36px -14px ${c.tarjetaLuz}, inset 0px -16px 40px -14px ${c.tarjetaSombraInterior}`,
          },
        ]}
      />
      {children}
    </VidrioLiquido>
  );
}

const styles = StyleSheet.create({
  anchoCompleto: { alignSelf: 'stretch' },
  interior: {
    paddingTop: 24,
    paddingHorizontal: 22,
    paddingBottom: 14,
  },
  relieve: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: RADIO,
  },
});
