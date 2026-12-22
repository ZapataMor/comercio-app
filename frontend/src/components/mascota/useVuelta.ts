import { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import { useReducirMovimiento } from '../escaparate/movimiento';

/**
 * Reloj de una coreografía que se repite sin parar (de 0 a `fin`, en ms). Con
 * «Reducir movimiento» se queda quieto en el momento `quieto`.
 */
export function useVuelta(fin: number, quieto: number) {
  const reducido = useReducirMovimiento();
  const reloj = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reducido) {
      reloj.setValue(quieto);
      return;
    }
    reloj.setValue(0);
    const ciclo = Animated.loop(Animated.timing(reloj, {
      toValue: fin, duration: fin, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }));
    ciclo.start();
    return () => ciclo.stop();
  }, [reducido, reloj, fin, quieto]);
  return reloj;
}
