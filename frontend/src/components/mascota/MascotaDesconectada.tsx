/**
 * El muñequito Vitrina con un cable desconectado: junta las dos puntas, saltan
 * chispas, no prende y las muestra. Va en el aviso de algo que no cargó.
 */
import React from 'react';
import { Animated, View } from 'react-native';
import { Path, Rect, Svg } from 'react-native-svg';
import { makeStyles, useTheme } from '../../theme';
import { coloresModo, marca, useModoVitrina } from '../Logo';
import { Cuerpo } from './LanzamientoMascota';
import { ALTO_U, ANCHO_U, FIN_DESCONECTADO, muestrearDesconectado, Punto, QUIETO_DESCONECTADO } from './lanzamiento';
import { useVuelta } from './useVuelta';

/** px por unidad del dibujo. */
const K = 0.5;
/** Espacio a cada lado para el cable que cae al piso (px). */
const LADO = 24;
/** Dibujo de cada punta con su cable (u) y dónde la agarra la mano. */
const ANCHO_PUNTA = 124;
const ALTO_PUNTA = 88;
const AGARRE: Punto = { x: 84, y: 14 };
/** Dónde se tocan las dos puntas (u). */
const CONTACTO: Punto = { x: 104, y: 158 };
const CHISPA = 60;
const RAYOS = 'M22 5 V13 M8 9 L14 15 M36 9 L30 15 M8 35 L14 29 M36 35 L30 29 M22 39 V31';

const plan = { k: K, dir: 1 as const, origen: { x: LADO, y: 0 } };
const muestras = muestrearDesconectado();

export default function MascotaDesconectada() {
  const { c } = useTheme();
  const styles = useStyles();
  const { trazoV } = coloresModo(useModoVitrina());
  const reloj = useVuelta(FIN_DESCONECTADO, QUIETO_DESCONECTADO);
  const serie = (valores: number[]) => reloj.interpolate({ inputRange: muestras.tiempos, outputRange: valores });

  /** Una punta en la mano: el enchufe (izquierda) o la toma (derecha, al revés). */
  const punta = (mano: 'manoI' | 'manoD') => {
    const izquierda = mano === 'manoI';
    const agarreX = izquierda ? AGARRE.x : ANCHO_PUNTA - AGARRE.x;
    return (
      <Animated.View
        style={[styles.punta, {
          transform: [
            { translateX: serie(muestras.pose.map(p => LADO + (p[mano].x - agarreX) * K)) },
            { translateY: serie(muestras.pose.map(p => (p[mano].y - AGARRE.y) * K)) },
            { scaleX: izquierda ? 1 : -1 },
          ],
        }]}>
        <Svg width={ANCHO_PUNTA * K} height={ALTO_PUNTA * K} viewBox={`0 0 ${ANCHO_PUNTA} ${ALTO_PUNTA}`}>
          <Path d="M80 14 C52 14 58 80 30 80 L5 80" fill="none" stroke={c.muted} strokeWidth={6} strokeLinecap="round" />
          {izquierda && <Path d="M106 8 L120 8 M106 20 L120 20" stroke={trazoV} strokeWidth={5} strokeLinecap="round" />}
          <Rect x={82} y={1} width={izquierda ? 24 : 30} height={26} rx={7} fill={marca.terracota} />
          {!izquierda && <Path d="M107 9 L107 9.1 M107 19 L107 19.1" stroke={c.surface} strokeWidth={5} strokeLinecap="round" />}
        </Svg>
      </Animated.View>
    );
  };

  return (
    <View style={styles.marco} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.sombra} />
      <Cuerpo tiro={{ plan, muestras, reloj }} />
      {punta('manoI')}
      {punta('manoD')}
      <Animated.View
        style={[styles.chispa, {
          opacity: serie(muestras.chispa),
          transform: [{ scale: serie(muestras.chispa.map(v => 0.5 + 0.6 * v)) }],
        }]}>
        <Svg width={CHISPA} height={CHISPA} viewBox="0 0 44 44">
          {/* El borde la separa del cuerpo, que de noche es claro. */}
          <Path d={RAYOS} stroke={c.surface} strokeWidth={8} strokeLinecap="round" />
          <Path d={RAYOS} stroke={marca.sol} strokeWidth={4} strokeLinecap="round" />
        </Svg>
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  marco: { width: ANCHO_U * K + LADO * 2, height: ALTO_U * K + 4, alignSelf: 'center' },
  sombra: { position: 'absolute', left: LADO + 14, right: LADO + 14, bottom: 0, height: 6, borderRadius: 3, backgroundColor: c.border },
  punta: { position: 'absolute', left: 0, top: 0 },
  chispa: { position: 'absolute', left: LADO + CONTACTO.x * K - CHISPA / 2, top: CONTACTO.y * K - CHISPA / 2 },
}));
