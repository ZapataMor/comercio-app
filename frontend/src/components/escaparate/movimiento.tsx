/**
 * Piezas de movimiento de la vitrina pública: aparecer al llegar con el
 * desplazamiento, un desfile que corre solo (como un letrero), un vaivén
 * suave y el degradado que oscurece la foto bajo el texto.
 *
 * Ojo (RN 0.86 en Android): un transform u opacity animado no se quita nunca
 * de una vista viva, o la app se cierra. Aquí siempre van puestos.
 */
import React, { useEffect, useId, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, LayoutChangeEvent, ScrollView, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

let reducidoConocido = false;

/** «Reducir movimiento» del sistema: sin carruseles que avanzan solos ni desfiles. */
export function useReducirMovimiento(): boolean {
  const [reducido, setReducido] = useState(reducidoConocido);
  useEffect(() => {
    let vivo = true;
    const poner = (r: boolean) => {
      reducidoConocido = r;
      if (vivo) setReducido(r);
    };
    AccessibilityInfo.isReduceMotionEnabled().then(poner).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', poner);
    return () => {
      vivo = false;
      sub.remove();
    };
  }, []);
  return reducido;
}

type RevelarProps = {
  /** Se anima la primera vez que pasa a true (ya está a la vista). */
  visible: boolean;
  /** Retardo en ms (con el índice, para entradas en cascada). */
  delay?: number;
  /** De dónde llega: de abajo (por defecto) o de la derecha. */
  desde?: 'abajo' | 'derecha';
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
};

/** Aparece con fundido y deslizamiento cuando su sección llega a la pantalla. */
export function Revelar({ visible, delay = 0, desde = 'abajo', style, children }: RevelarProps) {
  const reducido = useReducirMovimiento();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!visible) return;
    if (reducido) {
      v.setValue(1);
      return;
    }
    const anim = Animated.timing(v, { toValue: 1, duration: 620, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [visible, reducido, delay, v]);
  const distancia = v.interpolate({ inputRange: [0, 1], outputRange: [desde === 'derecha' ? 48 : 28, 0] });
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v,
          transform: desde === 'derecha' ? [{ translateX: distancia }] : [{ translateY: distancia }],
        },
      ]}>
      {children}
    </Animated.View>
  );
}

type DesfileProps = {
  /** Píxeles por segundo. */
  velocidad?: number;
  /** Hacia la izquierda (por defecto) o hacia la derecha. */
  inverso?: boolean;
  /** Espacio entre los elementos (y entre las dos copias). */
  separacion?: number;
  /** Margen a los lados cuando no se mueve (reducir movimiento). */
  margen?: number;
  children: React.ReactNode;
};

/**
 * Fila que corre sola sin fin, como un letrero de tienda: el contenido va dos
 * veces seguido y, al pasar una copia entera, vuelve al inicio sin que se note.
 * Con «reducir movimiento» es una fila normal que se desliza con el dedo.
 */
export function Desfile({ velocidad = 32, inverso = false, separacion = 12, margen = 16, children }: DesfileProps) {
  const reducido = useReducirMovimiento();
  const [ancho, setAncho] = useState(0);
  const x = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reducido || ancho <= 0) return;
    const paso = ancho + separacion;
    x.setValue(inverso ? -paso : 0);
    const loop = Animated.loop(
      Animated.timing(x, {
        toValue: inverso ? 0 : -paso,
        duration: (paso / velocidad) * 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [reducido, ancho, separacion, velocidad, inverso, x]);

  const fila = <View style={[estilos.fila, { gap: separacion }]}>{children}</View>;

  if (reducido) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: margen }}>
        {fila}
      </ScrollView>
    );
  }
  return (
    <View style={estilos.recorte}>
      <Animated.View style={[estilos.fila, { gap: separacion, transform: [{ translateX: x }] }]}>
        <View onLayout={(e: LayoutChangeEvent) => setAncho(e.nativeEvent.layout.width)}>{fila}</View>
        {/* La segunda copia solo llena el hueco: los lectores de pantalla la saltan. */}
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {fila}
        </View>
      </Animated.View>
    </View>
  );
}

/** Sube y baja despacio, sin parar (para etiquetas de precio y figuras). */
export function Flotar({ altura = 5, duracion = 1800, style, children }: { altura?: number; duracion?: number; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const reducido = useReducirMovimiento();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reducido) {
      v.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: duracion, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: duracion, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reducido, duracion, v]);
  const y = v.interpolate({ inputRange: [0, 1], outputRange: [0, -altura] });
  return <Animated.View style={[style, { transform: [{ translateY: y }] }]}>{children}</Animated.View>;
}

/**
 * Degradado vertical que ocupa todo su contenedor: de `arriba` a `abajo`
 * (colores con su opacidad), pasando por transparente en `medio` (0 a 1).
 */
export function Degradado({ arriba, abajo, medio = 0.45, style }: { arriba: string; abajo: string; medio?: number; style?: StyleProp<ViewStyle> }) {
  // Cada degradado necesita su propio id: varios conviven en la pantalla.
  const id = `deg${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={arriba} />
            <Stop offset={String(medio)} stopColor={abajo} stopOpacity={0} />
            <Stop offset="1" stopColor={abajo} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const estilos = StyleSheet.create({
  recorte: { overflow: 'hidden' },
  fila: { flexDirection: 'row', alignItems: 'stretch', alignSelf: 'flex-start' },
});
