/**
 * El muñequito Vitrina escondido detrás de la tarjeta del total: cada vez que
 * el valor sube se asoma, da un brinco con los brazos arriba y se vuelve a
 * esconder. Si el cliente suma otra vez mientras brinca, da uno más al caer
 * (los toques seguidos no se acumulan).
 *
 * Quien lo usa pone la `base`: a qué altura está el borde de la tarjeta.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useReducirMovimiento } from '../escaparate/movimiento';
import { Cuerpo } from './LanzamientoMascota';
import { ALTO_U, ANCHO_U, FIN_BRINCO, muestrearBrinco } from './lanzamiento';

/** px por unidad del dibujo. */
const K = 0.34;
/** Aire arriba para el brinco (px). */
const AIRE = 18;
/** Cuánto del cuerpo se asoma (px): hasta la punta de la V, sin las piernas. */
const ASOMA = 58;
/** La hoja de personalizar tapa la tarjeta mientras baja: se espera a que salga (ms). */
const ESPERA_HOJA = 280;
/** Lo que se queda asomado después del brinco (ms). */
const SE_QUEDA = 420;

const plan = { k: K, dir: 1 as const, origen: { x: 0, y: 0 } };
const muestras = muestrearBrinco();

type Props = {
  valor: number;
  /** Distancia desde abajo hasta el borde de arriba de la tarjeta (px). */
  base: number;
  /** Hay una hoja abierta encima. */
  tapada?: boolean;
};

export default function MascotaAsomada({ valor, base, tapada = false }: Props) {
  const reducido = useReducirMovimiento();
  const altura = useRef(new Animated.Value(0)).current;
  const reloj = useRef(new Animated.Value(0)).current;
  const previo = useRef({ valor, tapada });
  const estado = useRef({ brincando: false, otro: false, arriba: false });
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const { valor: antes, tapada: estabaTapada } = previo.current;
    previo.current = { valor, tapada };
    if (valor <= antes || reducido) return;
    const e = estado.current;
    if (e.brincando) {
      e.otro = true;
      return;
    }

    const mover = (hasta: number, duration: number, easing: (n: number) => number) =>
      Animated.timing(altura, { toValue: hasta, duration, easing, useNativeDriver: true }).start();
    const brincar = (delay: number) => {
      reloj.setValue(0);
      Animated.timing(reloj, { toValue: FIN_BRINCO, delay, duration: FIN_BRINCO, easing: Easing.linear, useNativeDriver: true }).start(({ finished }) => {
        if (!finished) return;
        if (e.otro) {
          e.otro = false;
          brincar(0);
          return;
        }
        e.brincando = false;
        espera.current = setTimeout(() => {
          e.arriba = false;
          mover(0, 240, Easing.in(Easing.cubic));
        }, SE_QUEDA);
      });
    };

    e.brincando = true;
    if (espera.current) clearTimeout(espera.current);
    espera.current = setTimeout(() => {
      mover(1, 220, Easing.out(Easing.back(1.4)));
      brincar(e.arriba ? 0 : 130);
      e.arriba = true;
    }, estabaTapada ? ESPERA_HOJA : 0);
  }, [valor, tapada, reducido, altura, reloj]);

  useEffect(() => () => {
    if (espera.current) clearTimeout(espera.current);
    altura.stopAnimation();
    reloj.stopAnimation();
  }, [altura, reloj]);

  return (
    <View
      style={[styles.ventana, { bottom: base }]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Animated.View
        style={[
          styles.cuerpo,
          { transform: [{ translateY: altura.interpolate({ inputRange: [0, 1], outputRange: [ASOMA + 4, 0] }) }] },
        ]}>
        <Cuerpo tiro={{ plan, muestras, reloj }} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Recorta lo que queda por debajo del borde: parece que está detrás de la tarjeta.
  ventana: { position: 'absolute', left: '50%', width: ANCHO_U * K, height: AIRE + ASOMA, overflow: 'hidden' },
  cuerpo: { position: 'absolute', top: AIRE, left: 0, width: ANCHO_U * K, height: ALTO_U * K },
});
