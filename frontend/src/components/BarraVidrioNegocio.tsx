/**
 * Barra de arriba de la tienda sobre la portada (App.tsx). La barra es
 * transparente y la foto sube detrás: no hay franja, solo piezas sueltas de
 * vidrio. A la izquierda, atrás y el logo en una sola píldora (un botón); a la
 * derecha, Mi perfil, que ya es su propio círculo de vidrio. Lo que se ve a
 * través del vidrio es la tienda (FONDO_VIDRIO_NEGOCIO) o la propiedad (`fuente`).
 */
import { useNavigation } from '@react-navigation/native';
import React, { useContext } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { FONDO_VIDRIO_NEGOCIO } from '../fondosVidrio';
import { PressableScale } from './anim';
import { ALTO_CONTENIDO_HEADER } from './HeaderVitrina';
import Icon from './Icon';
import { VitrinaHeaderLogo } from './Logo';
import SuperficieVidrio, { useTintaVidrio } from './SuperficieVidrio';

/** Margen de la barra de estado (sin proveedor, como en Jest, cero). */
const useMargenArriba = () => useContext(SafeAreaInsetsContext)?.top ?? 0;

/** Velo oscuro detrás de la barra de estado: la hora y la batería se leen sobre una foto clara. */
export function VeloBarraEstado() {
  const arriba = useMargenArriba();
  return <View pointerEvents="none" style={[styles.velo, { height: arriba + ALTO_CONTENIDO_HEADER }]} />;
}

const ALTO_PILDORA = 38;

/** Atrás y el logo en una píldora de vidrio: todo el botón vuelve atrás. */
export function AtrasLogoVidrio({ fuente = FONDO_VIDRIO_NEGOCIO }: { fuente?: string }) {
  const navigation = useNavigation();
  const tinta = useTintaVidrio();
  return (
    <PressableScale
      style={styles.pildora}
      scaleTo={0.94}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel="Atrás"
      onPress={() => navigation.goBack()}>
      <SuperficieVidrio fuente={fuente} radio={ALTO_PILDORA / 2} />
      <Icon name="atras" size={18} color={tinta} strokeWidth={2.2} />
      <VitrinaHeaderLogo />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  velo: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    experimental_backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0) 100%)',
  },
  pildora: {
    height: ALTO_PILDORA,
    marginStart: 12,
    paddingStart: 12,
    paddingEnd: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
});
