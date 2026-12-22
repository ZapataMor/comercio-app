/**
 * El muñequito Vitrina (el mismo que lanza los productos al carrito) celebrando
 * que llegó el pedido. Con `celebrar` aparece y salta entre confeti, una sola
 * vez; sin él queda quieto con los brazos arriba.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import { makeStyles, useTheme } from '../../theme';
import { useReducirMovimiento } from '../escaparate/movimiento';
import { coloresModo, marca, useModoVitrina } from '../Logo';
import { Cuerpo } from './LanzamientoMascota';
import { ALTO_U, ANCHO_U, FIN_CELEBRACION, muestrearCelebracion } from './lanzamiento';

/** px por unidad del dibujo: como cuando lanza un producto. */
const K = 0.42;
/** Aire arriba para que salte sin tapar el texto (px). */
const AIRE = 26;
const plan = { k: K, dir: 1 as const, origen: { x: 0, y: AIRE } };
const muestras = muestrearCelebracion();

/** Cada papelito sale en abanico hacia arriba y cae. */
const PAPELES = 14;
const confeti = Array.from({ length: PAPELES }, (_, i) => {
  const angulo = Math.PI * (0.08 + (0.84 * i) / (PAPELES - 1));
  const fuerza = 70 + ((i * 37) % 45);
  return {
    x: Math.cos(angulo) * fuerza * 1.35,
    y: -Math.sin(angulo) * fuerza * 0.6,
    giro: `${(i % 2 ? 1 : -1) * (180 + ((i * 53) % 220))}deg`,
    redondo: i % 3 === 0,
  };
});

export default function MascotaFeliz({ celebrar }: { celebrar: boolean }) {
  const { c } = useTheme();
  const styles = useStyles();
  const { trazoV } = coloresModo(useModoVitrina());
  const reducido = useReducirMovimiento();
  const conFiesta = celebrar && !reducido;
  const reloj = useRef(new Animated.Value(conFiesta ? 0 : FIN_CELEBRACION)).current;
  const papel = useRef(new Animated.Value(0)).current;
  const colores = [marca.terracota, marca.sol, trazoV, c.success];

  useEffect(() => {
    if (!conFiesta) {
      reloj.setValue(FIN_CELEBRACION);
      return;
    }
    const fiesta = Animated.parallel([
      Animated.timing(reloj, { toValue: FIN_CELEBRACION, duration: FIN_CELEBRACION, easing: Easing.linear, useNativeDriver: true }),
      // El confeti sale con el primer salto.
      Animated.timing(papel, { toValue: 1, delay: 500, duration: 1700, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]);
    fiesta.start();
    return () => fiesta.stop();
  }, [conFiesta, reloj, papel]);

  return (
    <View style={styles.marco} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {confeti.map((p, i) => (
        <Animated.View
          key={i}
          style={[styles.papel, p.redondo && styles.papelRedondo, {
            backgroundColor: colores[i % colores.length],
            opacity: papel.interpolate({ inputRange: [0, 0.06, 0.65, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateX: papel.interpolate({ inputRange: [0, 1], outputRange: [0, p.x] }) },
              { translateY: papel.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, p.y, p.y + 52] }) },
              { rotate: papel.interpolate({ inputRange: [0, 1], outputRange: ['0deg', p.giro] }) },
            ],
          }]}
        />
      ))}
      <Cuerpo tiro={{ plan, muestras, reloj }} />
    </View>
  );
}

const useStyles = makeStyles(() => ({
  marco: { width: ANCHO_U * K, height: ALTO_U * K + AIRE, alignSelf: 'center', marginTop: 4 },
  papel: { position: 'absolute', top: AIRE + ALTO_U * K * 0.45, left: '50%', width: 7, height: 10, borderRadius: 2 },
  papelRedondo: { height: 7, borderRadius: 3.5 },
}));
