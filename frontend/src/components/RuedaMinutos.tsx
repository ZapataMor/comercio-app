import React, { useMemo, useRef, useState } from 'react';
import {
  Animated, NativeModules, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, Text, View,
} from 'react-native';
import { font, makeStyles } from '../theme';

const PASO = 24;

export function masCercano(valores: number[], minutos: number): number {
  return valores.reduce((mejor, v) => (Math.abs(v - minutos) < Math.abs(mejor - minutos) ? v : mejor), valores[0]);
}

export function rango(desde: number, hasta: number): number[] {
  return Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i);
}

type Props = {
  valores: number[];
  inicial: number;
  onCambio: (minutos: number) => void;
  etiqueta: string;
  deshabilitada?: boolean;
};

export default function RuedaMinutos({ valores, inicial, onCambio, etiqueta, deshabilitada }: Props) {
  const styles = useStyles();
  const lista = useRef<ScrollView>(null);
  const indiceInicial = useRef(Math.max(0, valores.indexOf(inicial))).current;
  const indiceActual = useRef(indiceInicial);
  const [indice, setIndice] = useState(indiceInicial);
  const [ancho, setAncho] = useState(0);
  const x = useRef(new Animated.Value(indiceInicial * PASO)).current;
  const posicionInicial = useMemo(() => ({ x: indiceInicial * PASO, y: 0 }), [indiceInicial]);

  const onScroll = useMemo(
    () => Animated.event([{ nativeEvent: { contentOffset: { x } } }], {
      useNativeDriver: true,
      listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        const siguiente = Math.max(0, Math.min(valores.length - 1, Math.round(e.nativeEvent.contentOffset.x / PASO)));
        if (deshabilitada || siguiente === indiceActual.current) return;
        const pasos = Math.abs(siguiente - indiceActual.current);
        indiceActual.current = siguiente;
        setIndice(siguiente);
        onCambio(valores[siguiente]);
        NativeModules.FeedbackMinutos?.tic(pasos);
      },
    }),
    [deshabilitada, onCambio, valores, x],
  );

  const irA = (i: number) => {
    if (!deshabilitada && i >= 0 && i < valores.length) {
      lista.current?.scrollTo({ x: i * PASO, animated: true });
    }
  };

  return (
    <View
      style={styles.rueda}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: deshabilitada }}
      accessibilityValue={{
        min: valores[0],
        max: valores[valores.length - 1],
        now: valores[indice],
        text: `${valores[indice]} minutos`,
      }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={e => {
        const accion = e.nativeEvent.actionName;
        if (accion === 'increment' || accion === 'decrement') {
          irA(indiceActual.current + (accion === 'increment' ? 1 : -1));
        }
      }}>
      <Text style={styles.minutos}>{valores[indice]} min</Text>
      <View style={styles.regla} onLayout={e => setAncho(e.nativeEvent.layout.width)}>
        {ancho > 0 && (
          <Animated.ScrollView
            ref={lista}
            horizontal
            bounces={false}
            overScrollMode="never"
            showsHorizontalScrollIndicator={false}
            snapToInterval={PASO}
            decelerationRate="fast"
            disableIntervalMomentum
            scrollEnabled={!deshabilitada}
            scrollEventThrottle={16}
            onScroll={onScroll}
            contentOffset={posicionInicial}
            onLayout={() => lista.current?.scrollTo({ x: indiceActual.current * PASO, animated: false })}
            contentContainerStyle={{ paddingHorizontal: (ancho - PASO) / 2 }}>
            {valores.map((minuto, i) => {
              const posicion = i * PASO;
              const opacity = x.interpolate({
                inputRange: [posicion - ancho / 2, posicion, posicion + ancho / 2],
                outputRange: [0.12, 0.8, 0.12],
                extrapolate: 'clamp',
              });
              return (
                <Pressable key={minuto} accessible={false} disabled={deshabilitada} style={styles.item} onPress={() => irA(i)}>
                  <Animated.View style={[styles.marca, minuto % 5 === 0 && styles.marcaMayor, { opacity }]} />
                </Pressable>
              );
            })}
          </Animated.ScrollView>
        )}
        <View pointerEvents="none" style={styles.indicador} />
      </View>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  rueda: { marginTop: 18, marginBottom: 12 },
  minutos: {
    textAlign: 'center', fontSize: 38, fontFamily: font.display, color: c.textStrong,
    fontVariant: ['tabular-nums'],
  },
  regla: { height: 48, justifyContent: 'center' },
  item: { width: PASO, height: 48, alignItems: 'center', justifyContent: 'center' },
  marca: { width: 2, height: 12, borderRadius: 1, backgroundColor: c.textStrong },
  marcaMayor: { height: 19 },
  indicador: {
    position: 'absolute', alignSelf: 'center', width: 4, height: 30,
    borderRadius: 2, backgroundColor: c.accent,
  },
}));
