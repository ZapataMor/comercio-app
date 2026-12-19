/**
 * Luces suaves detrás de botones de vidrio que van sobre un fondo liso (los
 * servicios de Explorar, «Más servicios»): sin nada detrás, el vidrio no
 * tendría qué dejar ver. Son manchas de color del modo que se apagan hacia los
 * bordes; el vidrio (SuperficieVidrio con `fuente` = `id`) las curva y desenfoca.
 * Va de primera hija de la vista que contiene los botones. No recibe toques.
 * Cada luz debe caber entera en la capa (x ± rx e y ± ry entre 0 y 1), salvo
 * que la capa llegue al borde de la pantalla: si no, se ve cortada en línea recta.
 */
import React, { useId } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../theme';

/** Centro y radios en fracción del ancho y del alto. */
export type Luz = { x: number; y: number; rx: number; ry: number; tono: 'acento' | 'frio' };

export default function LucesVidrio({ id, luces, style }: { id: string; luces: Luz[]; style?: StyleProp<ViewStyle> }) {
  const { c, modo } = useTheme();
  const base = useId().replace(/:/g, '');
  const fuerza = modo === 'noche' ? 0.34 : 0.26;
  return (
    <View nativeID={id} collapsable={false} pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%">
        <Defs>
          {luces.map((l, i) => {
            const color = l.tono === 'acento' ? c.accent : c.info;
            return (
              <RadialGradient key={i} id={`${base}${i}`} cx={pct(l.x)} cy={pct(l.y)} rx={pct(l.rx)} ry={pct(l.ry)}>
                <Stop offset="0" stopColor={color} stopOpacity={fuerza} />
                <Stop offset="0.5" stopColor={color} stopOpacity={fuerza * 0.4} />
                <Stop offset="1" stopColor={color} stopOpacity={0} />
              </RadialGradient>
            );
          })}
        </Defs>
        {luces.map((_, i) => (
          <Rect key={i} x="0" y="0" width="100%" height="100%" fill={`url(#${base}${i})`} />
        ))}
      </Svg>
    </View>
  );
}

const pct = (v: number) => `${v * 100}%`;
