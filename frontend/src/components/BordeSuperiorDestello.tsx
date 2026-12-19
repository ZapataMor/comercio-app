/**
 * Hoja con destello en su borde de arriba: el mismo brillo de la barra de
 * búsqueda (BordeDestello), pero sobre un borde abierto. La luz sube por el
 * lado derecho, dobla la esquina redondeada, cruza arriba hacia la izquierda,
 * baja por la otra esquina y se apaga; descansa un momento y se devuelve por
 * el mismo camino, y así sigue.
 *
 * Cómo funciona: arriba hay un marco de `alto` px que recorta a las esquinas
 * de la hoja, con el borde fino de fondo (se desvanece hacia abajo por los
 * lados). Detrás de la tapa (el fondo de la hoja, con `grosor` px de margen)
 * viaja una estela de resplandores: la tapa los cubre y solo se ven por el
 * anillo del borde. El halo (por fuera, sobre la foto) y el chispazo (encima)
 * siguen a la cabeza. Todo se mueve con un solo reloj y el driver nativo.
 *
 * Ojo (RN 0.86 en Android): los transforms y la opacidad animados nunca se
 * quitan (ver CLAUDE.md §5).
 */
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Animated, Easing, LayoutChangeEvent, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { coloresLuz, Resplandor, useDestelloEnFoco } from './BordeDestello';
import { useReducirMovimiento } from './escaparate/movimiento';
import { useTheme } from '../theme';

type Props = {
  /** Radio de las esquinas de arriba. */
  radio: number;
  /** Alto del marco con borde: por los lados el borde se desvanece hasta aquí. */
  alto?: number;
  /** Ancho del anillo por donde pasa la luz. */
  grosor?: number;
  /** Milisegundos que tarda la luz en cruzar, en cada sentido. */
  duracion?: number;
  /** Milisegundos de descanso en cada extremo antes de devolverse. */
  pausa?: number;
  /** La hoja: márgenes y relleno (el fondo ya viene puesto). */
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
};

// Estela: resplandores que siguen a la cabeza, cada vez más tenues.
const ESTELA = 9;
const SEPARACION = 13;
const DIAMETRO = 38;
const HALO = 46;
const CHISPA = 14;
// Puntos del recorrido por pasada.
const MUESTRAS = 140;

/** Punto a `d` px del comienzo del borde (abajo a la izquierda), por fuera de los extremos sigue derecho hacia abajo. */
function puntoEn(d: number, w: number, alto: number, radio: number, grosor: number) {
  const g = grosor / 2;
  const r = Math.max(0, radio - g);
  const lado = alto - radio;
  const arco = (Math.PI / 2) * r;
  const arriba = w - 2 * radio;
  if (d <= lado) return { x: g, y: alto - d };
  d -= lado;
  if (d <= arco) {
    const a = Math.PI + (d / arco) * (Math.PI / 2);
    return { x: radio + r * Math.cos(a), y: radio + r * Math.sin(a) };
  }
  d -= arco;
  if (d <= arriba) return { x: radio + d, y: g };
  d -= arriba;
  if (d <= arco) {
    const a = -Math.PI / 2 + (d / arco) * (Math.PI / 2);
    return { x: w - radio + r * Math.cos(a), y: radio + r * Math.sin(a) };
  }
  d -= arco;
  return { x: w - g, y: radio + d };
}

export function BordeSuperiorDestello({
  radio,
  alto = 130,
  grosor = 2.5,
  duracion = 3400,
  pausa = 350,
  style,
  children,
}: Props) {
  const { c, modo } = useTheme();
  const reducido = useReducirMovimiento();
  const enFoco = useDestelloEnFoco();
  const id = `superior${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [ancho, setAncho] = useState(0);
  const avance = useRef(new Animated.Value(0)).current;
  const luz = useMemo(() => coloresLuz(c, modo), [c, modo]);

  // Un reloj de 0 a 2: de 0 a 1 la luz va de derecha a izquierda; de 1 a 2
  // se devuelve. En cada extremo descansa un momento (oculta bajo el marco).
  useEffect(() => {
    if (reducido) {
      avance.setValue(0);
      return;
    }
    if (!enFoco) return;
    const tramo = (hasta: number) =>
      Animated.timing(avance, {
        toValue: hasta,
        duration: duracion,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
        isInteraction: false,
      });
    const vaiven = Animated.loop(
      Animated.sequence([tramo(1), Animated.delay(pausa), tramo(2), Animated.delay(pausa)]),
    );
    avance.setValue(0);
    vaiven.start();
    return () => vaiven.stop();
  }, [reducido, enFoco, duracion, pausa, avance]);

  // El recorrido de cada resplandor, medido en px desde el comienzo del borde
  // (abajo a la izquierda). La cabeza arranca y termina oculta bajo el marco;
  // la estela va siempre detrás de ella, del lado de donde viene.
  const viaje = useMemo(() => {
    if (!ancho) return null;
    const largo = 2 * (alto - radio) + Math.PI * Math.max(0, radio - grosor / 2) + (ancho - 2 * radio);
    const cola = ESTELA * SEPARACION + DIAMETRO;
    const recorrido = largo + cola + 2 * DIAMETRO;
    // Ida (de derecha a izquierda) y vuelta; la vuelta empieza un poco después
    // de 1 para que el rango de entrada siempre crezca.
    const ida = Array.from({ length: MUESTRAS + 1 }, (_, i) => i / MUESTRAS);
    const vuelta = ida.slice(1).map(p => 1 + p);
    const entrada = [...ida, ...vuelta];
    // Cabeza en la ida: del final (+ diámetro) hasta antes del comienzo (- cola).
    const cabezaIda = (p: number) => largo + DIAMETRO - p * recorrido;
    const cabezaVuelta = (p: number) => -DIAMETRO + p * recorrido;
    const mover = (atraso: number, diametro: number) => {
      const puntos = [
        ...ida.map(p => cabezaIda(p) + atraso),
        ...ida.slice(1).map(p => cabezaVuelta(p) - atraso),
      ].map(d => puntoEn(d, ancho, alto, radio, grosor));
      return [
        { translateX: avance.interpolate({ inputRange: entrada, outputRange: puntos.map(q => q.x - diametro / 2) }) },
        { translateY: avance.interpolate({ inputRange: entrada, outputRange: puntos.map(q => q.y - diametro / 2) }) },
      ];
    };
    // Se enciende al subir por un lado y se apaga al bajar por el otro: el
    // borde de los lados se desvanece, la luz también. Igual en ida y vuelta.
    const borde = (alto - radio) * 0.55;
    const a = (DIAMETRO + borde) / recorrido;
    const b = (DIAMETRO + largo - borde) / recorrido;
    const c2 = Math.min(0.999, b + (cola + borde) / recorrido);
    const encendido = avance.interpolate({
      inputRange: [0, a, b, c2, 1, 1 + a, 1 + b, 1 + c2, 2],
      outputRange: [0, 1, 1, 0, 0, 1, 1, 0, 0],
    });
    return {
      estela: Array.from({ length: ESTELA }, (_, k) => mover(k * SEPARACION, DIAMETRO)),
      halo: mover(0, HALO),
      chispa: mover(0, CHISPA),
      encendido,
    };
  }, [ancho, alto, radio, grosor, avance]);

  function medir(e: LayoutChangeEvent) {
    const w = e.nativeEvent.layout.width;
    if (Math.abs(w - ancho) > 0.5) setAncho(w);
  }

  // Del color de la cabeza al de la cola.
  const colorEstela = (k: number) => {
    const t = 1 - k / ESTELA;
    return luz.paleta[Math.min(luz.paleta.length - 1, Math.round(t * (luz.paleta.length - 1)))];
  };

  return (
    <View style={style} onLayout={medir}>
      {viaje && (
        <Animated.View
          pointerEvents="none"
          style={[styles.luz, { width: HALO, height: HALO, opacity: viaje.encendido, transform: viaje.halo }]}>
          <Resplandor id={`${id}h`} diametro={HALO} color={luz.halo} opacidad={modo === 'noche' ? 0.55 : 0.5} />
        </Animated.View>
      )}
      <View
        pointerEvents="none"
        style={[styles.marco, { height: alto, borderTopLeftRadius: radio, borderTopRightRadius: radio }]}>
        {/* El borde fino: se ve arriba y se desvanece por los lados. */}
        <Svg style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.borderStrong} stopOpacity={1} />
              <Stop offset="0.35" stopColor={c.border} stopOpacity={1} />
              <Stop offset="1" stopColor={c.border} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id}b)`} />
        </Svg>
        {viaje && (
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: viaje.encendido }]}>
            {viaje.estela.map((transform, k) => (
              <Animated.View key={k} style={[styles.luz, { width: DIAMETRO, height: DIAMETRO, transform }]}>
                <Resplandor
                  id={`${id}e${k}`}
                  diametro={DIAMETRO}
                  color={colorEstela(k)}
                  opacidad={Math.max(0.08, (1 - k / ESTELA) ** 1.6)}
                />
              </Animated.View>
            ))}
          </Animated.View>
        )}
        <View
          style={[
            styles.tapa,
            {
              top: grosor,
              left: grosor,
              right: grosor,
              borderTopLeftRadius: Math.max(0, radio - grosor),
              borderTopRightRadius: Math.max(0, radio - grosor),
              backgroundColor: c.bg,
            },
          ]}
        />
      </View>
      {/* Bajo el marco, la hoja sigue con su fondo (un px montado para no dejar raya). */}
      <View pointerEvents="none" style={[styles.fondo, { top: alto - 1, backgroundColor: c.bg }]} />
      {children}
      {viaje && (
        <Animated.View
          pointerEvents="none"
          style={[styles.luz, { width: CHISPA, height: CHISPA, opacity: viaje.encendido, transform: viaje.chispa }]}>
          <Resplandor id={`${id}c`} diametro={CHISPA} color={luz.chispa} opacidad={0.9} />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  luz: { position: 'absolute', left: 0, top: 0 },
  marco: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  tapa: { position: 'absolute', bottom: 0 },
  fondo: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
