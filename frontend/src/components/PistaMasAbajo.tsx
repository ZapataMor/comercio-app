/**
 * Pista de que hay más abajo en el modal de un producto. La primera vista del
 * modal (foto, precio y ficha) se ve completa y nadie pensaba en desplazarla:
 * se perdían los ingredientes que se pueden quitar, los extras y las reseñas.
 *
 * Abajo del contenido, un degradado que lo desvanece (se nota que sigue) y una
 * pastilla que rebota y dice qué hay: al tocarla lleva hasta allí. Al desplazar
 * se apaga sola. Solo se monta si de verdad hay más que ver.
 */
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Animated, Easing, LayoutChangeEvent, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { font, makeStyles, useTheme } from '../theme';
import { PressableScale } from './anim';
import Icon from './Icon';

/** Cuánto hay que desplazar para que la pista se apague del todo. */
const APAGADO = 60;

/**
 * Lo que la pista necesita saber del ScrollView: si el contenido es más alto
 * que lo que se ve, y si ya se desplazó (entonces se desmonta y deja de tapar).
 * `alDesplazar` va como `listener` del Animated.event del desplazamiento.
 */
export function useMasAbajo() {
  const ref = useRef<ScrollView>(null);
  const [vista, setVista] = useState(0);
  const [contenido, setContenido] = useState(0);
  const [desplazado, setDesplazado] = useState(false);
  const alDesplazar = useCallback((y: number) => {
    if (y > APAGADO) setDesplazado(true);
  }, []);
  return {
    ref,
    mostrar: !desplazado && vista > 0 && contenido > vista + 40,
    alMedir: (e: LayoutChangeEvent) => setVista(e.nativeEvent.layout.height),
    alCrecer: (_ancho: number, alto: number) => setContenido(alto),
    alDesplazar,
    ir: (y: number) => ref.current?.scrollTo({ y: Math.max(0, y), animated: true }),
  };
}

type Props = {
  /** El desplazamiento del contenido (Animated.event con el driver nativo). */
  desplazamiento: Animated.Value;
  texto: string;
  onPress: () => void;
};

export default function PistaMasAbajo({ desplazamiento, texto, onPress }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const id = `pista${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  // Un rebote suave hacia abajo, con pausa, mientras se vea.
  const rebote = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const paso = (a: number, ms: number) =>
      Animated.timing(rebote, { toValue: a, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const ciclo = Animated.loop(Animated.sequence([paso(1, 380), paso(0, 380), paso(1, 380), paso(0, 380), Animated.delay(1400)]));
    ciclo.start();
    return () => ciclo.stop();
  }, [rebote]);

  const opacidad = desplazamiento.interpolate({ inputRange: [0, APAGADO], outputRange: [1, 0], extrapolate: 'clamp' });
  const translateY = rebote.interpolate({ inputRange: [0, 1], outputRange: [0, 5] });

  return (
    <Animated.View pointerEvents="box-none" style={[styles.capa, { opacity: opacidad }]}>
      <Svg pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={c.surface} stopOpacity={0} />
            <Stop offset="0.7" stopColor={c.surface} stopOpacity={0.92} />
            <Stop offset="1" stopColor={c.surface} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
      <Animated.View style={{ transform: [{ translateY }] }}>
        <PressableScale style={styles.pastilla} hitSlop={8} accessibilityRole="button" accessibilityLabel={texto} onPress={onPress}>
          <Text style={styles.texto} numberOfLines={1}>
            {texto}
          </Text>
          <View style={styles.flecha}>
            <View style={styles.flechaFondo} />
            <Icon name="chevron" size={14} color={c.onBrand} strokeWidth={2.6} />
          </View>
        </PressableScale>
      </Animated.View>
    </Animated.View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  capa: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 84,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 12,
  },
  pastilla: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 36,
    paddingLeft: 14,
    paddingRight: 6,
    borderRadius: 18,
    backgroundColor: c.brand,
    ...shadow.soft,
  },
  texto: { color: c.onBrand, fontFamily: font.semibold, fontSize: 13 },
  // El chevron mira a la derecha: girado, apunta hacia abajo.
  flecha: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '90deg' }],
  },
  flechaFondo: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 12, backgroundColor: c.onBrand, opacity: 0.16 },
}));
