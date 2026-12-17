/**
 * Borde con destello: una luz que recorre el contorno de una píldora o un
 * círculo (núcleo claro y una cola que se apaga), con los colores del modo.
 *
 * Cómo funciona: la caja recorta (overflow hidden) a su radio y pinta el borde
 * normal de fondo. Detrás del contenido gira un abanico (cuñas de SVG, como un
 * degradado cónico) y el contenido tapa todo menos un anillo de `grosor` px:
 * por ese anillo se ve pasar la luz. El giro va con el driver nativo y el SVG
 * se dibuja una sola vez.
 *
 * Ojo (RN 0.86 en Android): el transform animado del abanico nunca se quita y
 * el fondo del contenido va siempre puesto (ver CLAUDE.md §5).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, LayoutChangeEvent, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import { useReducirMovimiento } from './escaparate/movimiento';
import { ModoVitrina } from './Logo';
import { Colores, useTheme } from '../theme';

type Props = {
  /** Radio de las esquinas (la mitad del alto para una píldora o un círculo). */
  radio: number;
  /** Ancho del anillo por donde pasa la luz. */
  grosor?: number;
  /** Milisegundos por vuelta. */
  duracion?: number;
  /** Dónde arranca la luz, en fracción de vuelta (0 = arriba, 0,5 = abajo). */
  desfase?: number;
  /** Caja de afuera: tamaño y márgenes. */
  style?: StyleProp<ViewStyle>;
  /** El contenido: alineación y relleno (el fondo ya viene puesto). */
  contenidoStyle?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
};

// Grados que abarca la luz detrás (cola) y delante (borde de avance) del punto
// más brillante, y cuántos grados mide cada cuña.
const COLA = 80;
const FRENTE = 14;
const PASO = 3;

/** Colores de la luz por modo: de la cola al núcleo. */
function coloresLuz(c: Colores, modo: ModoVitrina): string[] {
  // De noche: terracota que se aclara hasta la arena del logo (como el blanco
  // del destello sobre índigo). De día: ámbar que se oscurece hacia el dorado,
  // que es lo que se lee sobre el blanco.
  return modo === 'noche' ? [c.accent, c.goldText, c.brand] : [c.accent, c.accentStrong, c.goldText];
}

function hexARgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const seis = h.length === 3 ? h.replace(/./g, x => x + x) : h.slice(0, 6);
  return [0, 2, 4].map(i => parseInt(seis.slice(i, i + 2), 16)) as [number, number, number];
}

/** Color a lo largo de la paleta (t de 0 a 1) con su opacidad. */
function colorEn(paleta: string[], t: number, opacidad: number): string {
  const tramo = Math.min(paleta.length - 2, Math.floor(t * (paleta.length - 1)));
  const local = t * (paleta.length - 1) - tramo;
  const a = hexARgb(paleta[tramo]);
  const b = hexARgb(paleta[tramo + 1]);
  const m = a.map((v, i) => Math.round(v + (b[i] - v) * local));
  return `rgba(${m[0]},${m[1]},${m[2]},${opacidad.toFixed(3)})`;
}

type Cuna = { puntos: string; color: string };

/** Abanico de cuñas desde el centro de un cuadrado de lado `lado`, apuntando arriba. */
function abanico(lado: number, paleta: string[]): Cuna[] {
  const r = lado / 2;
  const punto = (grados: number) => {
    const rad = (grados * Math.PI) / 180;
    return `${(r + r * Math.sin(rad)).toFixed(2)},${(r - r * Math.cos(rad)).toFixed(2)}`;
  };
  const cunas: Cuna[] = [];
  for (let g = -COLA; g < FRENTE; g += PASO) {
    const medio = g + PASO / 2;
    // Cola: sube despacio hasta el núcleo. Frente: se corta rápido.
    const t = medio <= 0 ? 1 + medio / COLA : 1 - medio / FRENTE;
    const intensidad = Math.max(0, t) ** 1.6;
    // Las cuñas se pisan medio grado para que no se vean rayas entre ellas.
    cunas.push({
      puntos: `${r},${r} ${punto(g - 0.5)} ${punto(g + PASO + 0.5)}`,
      color: colorEn(paleta, intensidad, Math.min(1, 0.15 + intensidad)),
    });
  }
  return cunas;
}

export function BordeDestello({
  radio,
  grosor = 1.5,
  duracion = 4800,
  desfase = 0,
  style,
  contenidoStyle,
  children,
}: Props) {
  const { c, modo } = useTheme();
  const reducido = useReducirMovimiento();
  const [caja, setCaja] = useState<{ w: number; h: number } | null>(null);
  const giro = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reducido) {
      giro.setValue(0);
      return;
    }
    const vuelta = Animated.loop(
      Animated.timing(giro, { toValue: 1, duration: duracion, easing: Easing.linear, useNativeDriver: true }),
    );
    vuelta.start();
    return () => vuelta.stop();
  }, [reducido, duracion, giro]);

  // El cuadrado que gira cubre la caja entera en cualquier ángulo: su lado es
  // la diagonal de la caja.
  const lado = caja ? Math.ceil(Math.hypot(caja.w, caja.h)) + 2 : 0;
  const cunas = useMemo(() => (lado ? abanico(lado, coloresLuz(c, modo)) : []), [lado, c, modo]);
  const rotate = giro.interpolate({
    inputRange: [0, 1],
    outputRange: [`${desfase * 360}deg`, `${desfase * 360 + 360}deg`],
  });

  function medir(e: LayoutChangeEvent) {
    const { width, height } = e.nativeEvent.layout;
    if (!caja || Math.abs(caja.w - width) > 0.5 || Math.abs(caja.h - height) > 0.5) {
      setCaja({ w: width, h: height });
    }
  }

  return (
    <View
      style={[styles.caja, { borderRadius: radio, backgroundColor: c.border }, style]}
      onLayout={medir}>
      {caja && (
        <Animated.View
          pointerEvents="none"
          renderToHardwareTextureAndroid
          style={[
            styles.abanico,
            {
              width: lado,
              height: lado,
              left: (caja.w - lado) / 2,
              top: (caja.h - lado) / 2,
              transform: [{ rotate }],
            },
          ]}>
          <Svg width={lado} height={lado}>
            {cunas.map((cuna, i) => (
              <Polygon key={i} points={cuna.puntos} fill={cuna.color} />
            ))}
          </Svg>
        </Animated.View>
      )}
      <View
        style={[
          styles.contenido,
          { margin: grosor, borderRadius: Math.max(0, radio - grosor), backgroundColor: c.surface },
          contenidoStyle,
        ]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { overflow: 'hidden' },
  abanico: { position: 'absolute' },
  contenido: { flex: 1 },
});
