/**
 * El muñequito Vitrina cuando no hay nada que mostrar. Con `objeto` se agacha a
 * mirar dentro (el carrito, la caja…) y se encoge de hombros; sin él busca a los
 * lados y se encoge igual. Va encima del texto que dice qué falta.
 */
import React from 'react';
import { View } from 'react-native';
import { makeStyles, useTheme } from '../../theme';
import Icon, { IconName } from '../Icon';
import { Cuerpo } from './LanzamientoMascota';
import { ALTO_U, ANCHO_U, FIN_VACIO, muestrearVacio, QUIETO_VACIO } from './lanzamiento';
import { useVuelta } from './useVuelta';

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
  const reloj = useVuelta(FIN_VACIO, QUIETO_VACIO);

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
