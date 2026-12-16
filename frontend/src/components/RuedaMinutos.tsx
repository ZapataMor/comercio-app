/**
 * Rueda vertical de minutos: la lista de números de arriba hacia abajo; al
 * deslizarla cada número encaja en el cuadro del centro, y el que queda dentro
 * del cuadro es el elegido. Tocar un número también lo lleva al cuadro.
 *
 * La usan el domiciliario (en cuántos minutos recoge) y el comerciante (en
 * cuántos lo tiene listo y cuántos más necesita si se atrasa).
 */
import React, { useMemo, useRef, useState } from 'react';
import { Animated, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, Text, View } from 'react-native';
import { font, makeStyles, radius } from '../theme';

/** Alto de cada número y cuántos se ven a la vez (el del centro es el elegido). */
const ALTO_ITEM = 52;
const VISIBLES = 5;
const RELLENO = ALTO_ITEM * Math.floor(VISIBLES / 2);

/** El valor de la lista más cercano a `minutos` (para abrir en una sugerencia). */
export function masCercano(valores: number[], minutos: number): number {
  return valores.reduce((mejor, v) => (Math.abs(v - minutos) < Math.abs(mejor - minutos) ? v : mejor), valores[0]);
}

/** De `desde` a `hasta` de `paso` en `paso`. */
export function rango(desde: number, hasta: number, paso = 1): number[] {
  return Array.from({ length: Math.floor((hasta - desde) / paso) + 1 }, (_, i) => desde + i * paso);
}

type Props = {
  /** Los minutos que se pueden elegir, de menor a mayor. */
  valores: number[];
  /** Con cuál abre (debe estar en `valores`). Para volver a abrir en otro, cambiar la `key`. */
  inicial: number;
  onCambio: (minutos: number) => void;
  /** Para lectores de pantalla: «Minutos para recoger el pedido». */
  etiqueta: string;
};

export default function RuedaMinutos({ valores, inicial, onCambio, etiqueta }: Props) {
  const styles = useStyles();
  const lista = useRef<ScrollView>(null);
  const indiceInicial = Math.max(0, valores.indexOf(inicial));
  const y = useRef(new Animated.Value(indiceInicial * ALTO_ITEM)).current;
  const indiceRef = useRef(indiceInicial);
  const [indice, setIndice] = useState(indiceInicial);

  // El número elegido se decide en vivo con la posición: el que está en el centro.
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y } } }], {
        useNativeDriver: true,
        listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
          const i = Math.max(0, Math.min(valores.length - 1, Math.round(e.nativeEvent.contentOffset.y / ALTO_ITEM)));
          if (i !== indiceRef.current) {
            indiceRef.current = i;
            setIndice(i);
            onCambio(valores[i]);
          }
        },
      }),
    [y, onCambio, valores],
  );

  const irA = (i: number, animado = true) => lista.current?.scrollTo({ y: i * ALTO_ITEM, animated: animado });

  return (
    <View
      style={styles.rueda}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={etiqueta}
      accessibilityValue={{
        min: valores[0],
        max: valores[valores.length - 1],
        now: valores[indice],
        text: `${valores[indice]} minutos`,
      }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={e => {
        const i = indiceRef.current + (e.nativeEvent.actionName === 'increment' ? 1 : -1);
        if (i >= 0 && i < valores.length) irA(i);
      }}>
      {/* Cuadro del centro: el número que queda aquí es el elegido. */}
      <View pointerEvents="none" style={styles.cuadro}>
        <Text style={styles.cuadroUnidad}>min</Text>
      </View>

      <Animated.ScrollView
        ref={lista}
        showsVerticalScrollIndicator={false}
        snapToInterval={ALTO_ITEM}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onScroll={onScroll}
        contentOffset={{ x: 0, y: indiceInicial * ALTO_ITEM }}
        onLayout={() => irA(indiceInicial, false)}
        contentContainerStyle={{ paddingVertical: RELLENO }}>
        {valores.map((m, i) => {
          // Cuanto más lejos del centro, más pequeño y tenue.
          const cerca = [-2, -1, 0, 1, 2].map(d => (i + d) * ALTO_ITEM);
          const opacity = y.interpolate({
            inputRange: cerca,
            outputRange: [0.2, 0.5, 1, 0.5, 0.2],
            extrapolate: 'clamp',
          });
          const scale = y.interpolate({
            inputRange: cerca,
            outputRange: [0.75, 0.88, 1.15, 0.88, 0.75],
            extrapolate: 'clamp',
          });
          return (
            <Pressable key={m} style={styles.item} onPress={() => irA(i)}>
              <Animated.Text
                style={[styles.numero, i === indice && styles.numeroElegido, { opacity, transform: [{ scale }] }]}>
                {m}
              </Animated.Text>
            </Pressable>
          );
        })}
      </Animated.ScrollView>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  rueda: { height: ALTO_ITEM * VISIBLES, marginTop: 12, marginBottom: 4 },
  cuadro: {
    position: 'absolute', top: RELLENO, left: 36, right: 36, height: ALTO_ITEM,
    borderRadius: radius.md, borderWidth: 2, borderColor: c.accent, backgroundColor: c.accentSoft,
    justifyContent: 'center', alignItems: 'flex-end', paddingRight: 14,
  },
  cuadroUnidad: { fontSize: 13, fontFamily: font.semibold, color: c.goldText },
  item: { height: ALTO_ITEM, alignItems: 'center', justifyContent: 'center' },
  numero: { fontSize: 24, fontFamily: font.display, color: c.textStrong },
  numeroElegido: { color: c.goldText },
}));
