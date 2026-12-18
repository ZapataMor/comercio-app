import React, { useEffect, useRef } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Circle, Ellipse, G, Path, Rect, Svg } from 'react-native-svg';
import { font, makeStyles, useTheme } from '../../theme';
import { coloresModo, marca, ToldoGlifo, useModoVitrina } from '../Logo';

export default function EnviandoPedido({ esperaLarga }: { esperaLarga: boolean }) {
  const { c } = useTheme();
  const styles = useStyles();
  const modo = useModoVitrina();
  const { trazoV, crema, punto } = coloresModo(modo);
  const cara = modo === 'noche' ? c.surface : marca.arena;
  const reloj = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const ciclo = Animated.loop(Animated.timing(reloj, {
      toValue: 1, duration: 2000, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }));
    ciclo.start();
    return () => ciclo.stop();
  }, [reloj]);

  const mover = (inputRange: number[], outputRange: number[]) => reloj.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
  const teclear = (inicio: number) => mover(
    [inicio, inicio + 0.08, inicio + 0.16, inicio + 0.32, inicio + 0.4, inicio + 0.48],
    [0, 10, 0, 0, 10, 0],
  );

  return (
    <ScrollView style={styles.fondo} contentContainerStyle={styles.centro}>
      <View style={styles.marco}>
        <View style={styles.escena} accessible={false}>
          <Svg width={260} height={220} style={StyleSheet.absoluteFill}>
            <Ellipse cx={130} cy={208} rx={126} ry={10} fill={c.border} />
            <Path d="M36 145 Q25 111 44 116 L90 180 L136 116 Q155 111 144 145"
              fill="none" stroke={trazoV} strokeWidth={14} strokeLinejoin="round" />
            <Path d="M44 116 L90 180 L136 116" stroke={trazoV} strokeWidth={26}
              strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Circle cx={90} cy={121} r={10} fill={punto} />
          </Svg>
          <Animated.View style={[StyleSheet.absoluteFill, { transform: [
            { translateY: mover([0, 0.1, 0.26, 0.42, 0.58, 0.78, 1], [0, 4, 1, 5, 2, -2, 0]) },
            { rotate: reloj.interpolate({ inputRange: [0, 0.55, 0.76, 1], outputRange: ['0deg', '0deg', '4deg', '0deg'] }) },
          ] }]}>
            <Svg width={180} height={110}>
              <Rect x={30} y={5} width={120} height={100} rx={30} fill={cara} stroke={c.borderStrong} strokeWidth={3} />
              <G transform="translate(90,11) scale(0.86) translate(-100,-30)">
                <ToldoGlifo crema={crema} />
              </G>
              {[74, 110].map(x => (
                <G key={x}>
                  <Ellipse cx={x} cy={78} rx={8} ry={10.5} fill={trazoV} />
                  <Circle cx={x + 3} cy={74} r={3} fill={cara} />
                </G>
              ))}
            </Svg>
          </Animated.View>

          {/* El papel avanza con cada tecla y sale por encima de la caja. */}
          <View style={styles.ranura}>
            <Animated.View style={{
              opacity: mover([0, 0.85, 1], [1, 1, 0]),
              transform: [{ translateY: mover([0, 0.1, 0.16, 0.26, 0.32, 0.42, 0.48, 0.58, 0.8, 1],
                [92, 76, 76, 60, 60, 44, 44, 26, 26, -14]) }],
            }}>
              <Svg width={62} height={114}>
                <Path d="M2 113 V8 L8 2 L14 8 L20 2 L26 8 L32 2 L38 8 L44 2 L50 8 L56 2 L60 8 V113"
                  fill={marca.arena} stroke={c.borderStrong} strokeWidth={2} />
                <Path d="M12 22 H35 M12 34 H29 M43 34 H50 M12 45 H25 M43 45 H50 M12 56 H32 M43 56 H50"
                  stroke={marca.tinta} strokeWidth={4} strokeLinecap="round" />
                <Path d="M12 70 H50" stroke={marca.terracota} strokeWidth={5} strokeLinecap="round" />
              </Svg>
            </Animated.View>
          </View>
          <Svg width={260} height={68} style={styles.caja}>
            <Rect x={158} y={6} width={80} height={40} rx={9} fill={marca.tinta} />
            <Rect x={18} y={18} width={224} height={48} rx={12} fill={marca.terracota} />
            <Rect x={34} y={32} width={112} height={21} rx={6} fill={marca.indigo} />
            <Path d="M48 42 H132" stroke={marca.cremaDia} strokeDasharray="8 7" strokeWidth={6} />
            <Circle cx={208} cy={42} r={7} fill={marca.arena} />
          </Svg>
          {[36, 144].map((x, i) => (
            <Animated.View key={x} style={[styles.mano, {
              left: x - 13, backgroundColor: trazoV, transform: [{ translateY: teclear(i * 0.16) }],
            }]} />
          ))}
        </View>
      </View>
      <Text accessibilityRole="progressbar" accessibilityLiveRegion="polite" style={styles.titulo}>Enviando pedido</Text>
      <View style={styles.nota}>
        {esperaLarga && <Text style={styles.ayuda}>Tu pedido quedó guardado. Si se perdió la conexión, lo enviaremos cuando vuelva, aunque cierres la app.</Text>}
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles(c => ({
  fondo: { flex: 1, backgroundColor: c.bg },
  centro: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 24 },
  marco: { width: 112, height: 95, alignItems: 'center', justifyContent: 'center' },
  escena: { width: 260, height: 220, transform: [{ scale: 0.43 }] },
  ranura: { position: 'absolute', left: 167, top: 38, height: 110, overflow: 'hidden' },
  caja: { position: 'absolute', left: 0, top: 142 },
  mano: { position: 'absolute', top: 126, width: 26, height: 26, borderRadius: 13 },
  titulo: { marginTop: 12, fontFamily: font.semibold, fontSize: 16, textAlign: 'center', color: c.textStrong },
  nota: { minHeight: 84, marginTop: 12, paddingHorizontal: 24, maxWidth: 370 },
  ayuda: { fontFamily: font.regular, fontSize: 13, lineHeight: 19, textAlign: 'center', color: c.muted },
}));
