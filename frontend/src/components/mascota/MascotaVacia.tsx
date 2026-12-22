/**
 * El muñequito Vitrina cuando no hay nada que mostrar. Con `objeto` se agacha a
 * mirar dentro (el carrito, la caja…) y se encoge de hombros; sin él busca a los
 * lados y se encoge igual. Va encima del texto que dice qué falta.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import { makeStyles, useTheme } from '../../theme';
import { useReducirMovimiento } from '../escaparate/movimiento';
import Icon, { IconName } from '../Icon';
import { Cuerpo } from './LanzamientoMascota';
import { ALTO_U, ANCHO_U, FIN_VACIO, muestrearVacio, QUIETO_VACIO } from './lanzamiento';

/** px por unidad del dibujo. */
const K = 0.5;
/** Lado del objeto que mira (px) y cuánto se le acerca. */
const LADO = 50;
const PEGADO = 10;

const plan = { k: K, dir: 1 as const, origen: { x: 0, y: 0 } };
const conObjeto = muestrearVacio(true);
const sinObjeto = muestrearVacio(false);

export default function MascotaVacia({ objeto }: { objeto?: IconName }) {
  const { c } = useTheme();
  const styles = useStyles();
  const reducido = useReducirMovimiento();
  const reloj = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reducido) {
      reloj.setValue(QUIETO_VACIO);
      return;
    }
    reloj.setValue(0);
    const ciclo = Animated.loop(Animated.timing(reloj, {
      toValue: FIN_VACIO, duration: FIN_VACIO, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }));
    ciclo.start();
    return () => ciclo.stop();
  }, [reducido, reloj]);

  return (
    <View
      style={[styles.marco, !!objeto && styles.conObjeto]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <View style={styles.sombra} />
      {!!objeto && (
        <View style={styles.objeto}>
          <Icon name={objeto} size={LADO} color={c.accent} strokeWidth={1.8} />
        </View>
      )}
      <Cuerpo tiro={{ plan, muestras: objeto ? conObjeto : sinObjeto, reloj }} />
    </View>
  );
}

const useStyles = makeStyles(c => ({
  marco: { width: ANCHO_U * K, height: ALTO_U * K + 4, alignSelf: 'center' },
  conObjeto: { width: ANCHO_U * K + LADO - PEGADO },
  sombra: { position: 'absolute', left: 14, right: 6, bottom: 0, height: 6, borderRadius: 3, backgroundColor: c.border },
  objeto: { position: 'absolute', right: 0, bottom: 3 },
}));
