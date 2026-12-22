/**
 * Barra de arriba de la tienda sobre la portada (App.tsx). La barra es
 * transparente y la foto sube detrás: no hay franja, solo piezas sueltas de
 * vidrio. A la izquierda, atrás y el logo en una sola píldora (un botón); a la
 * derecha, Mi perfil, que ya es su propio círculo de vidrio. Al bajar, entre los
 * dos sale el nombre (TituloEnBarra). Lo que se ve a
 * través del vidrio es la tienda (FONDO_VIDRIO_NEGOCIO) o la propiedad (`fuente`).
 */
import { useNavigation } from '@react-navigation/native';
import { NativeStackHeaderProps } from '@react-navigation/native-stack';
import React, { useContext, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Animated, { SharedValue, useAnimatedReaction, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { FONDO_VIDRIO_NEGOCIO } from '../fondosVidrio';
import { PressableScale } from './anim';
import HeaderVitrina, { ALTO_CONTENIDO_HEADER } from './HeaderVitrina';
import Icon from './Icon';
import { marca, useModoVitrina, VitrinaMark, VitrinaNombre } from './Logo';
import SuperficieVidrio, { useTintaVidrio } from './SuperficieVidrio';
import { SeVaAlVolver } from './VueloPortada';

/** Margen de la barra de estado (sin proveedor, como en Jest, cero). */
const useMargenArriba = () => useContext(SafeAreaInsetsContext)?.top ?? 0;

/** Velo oscuro detrás de la barra de estado: la hora y la batería se leen sobre una foto clara. */
export function VeloBarraEstado() {
  const arriba = useMargenArriba();
  return <View pointerEvents="none" style={[styles.velo, { height: arriba + ALTO_CONTENIDO_HEADER }]} />;
}

export const ALTO_PILDORA = 38;
const MARGEN_IZQUIERDO = 12;
const MARGEN_DERECHO = 16;
/** El botón de volver encogido: la flecha y el emblema de Vitrina, sin la palabra. */
const ANCHO_COMPACTO = 75;
// El logo de la barra (28 de alto) en sus dos piezas, en las medidas del vector oficial.
const ALTO_LOGO = 28;
const ESCALA_LOGO = ALTO_LOGO / 160;
const SEPARACION = 8;

const sinTitulo = () => null;

/** La barra entera. El título va en el espacio que queda entre los botones, sea cual sea el de la derecha. */
export function BarraVidrioTienda(props: NativeStackHeaderProps) {
  const arriba = useMargenArriba();
  const [anchoDerecha, setAnchoDerecha] = useState(ALTO_PILDORA);
  const { headerTitle, headerRight } = props.options;
  return (
    <SeVaAlVolver>
      <HeaderVitrina
        {...props}
        options={{
          ...props.options,
          headerTitle: sinTitulo,
          headerRight: headerRight && (p => (
            <View onLayout={e => setAnchoDerecha(e.nativeEvent.layout.width)}>{headerRight(p)}</View>
          )),
        }}
      />
      <View
        pointerEvents="box-none"
        style={[styles.centro, { top: arriba, right: MARGEN_DERECHO + anchoDerecha + SEPARACION }]}>
        {typeof headerTitle === 'function' && headerTitle({ children: '' })}
      </View>
    </SeVaAlVolver>
  );
}

type PropsAtras = {
  fuente?: string;
  /** De 0 a 1: la palabra «vitrina» se esconde y quedan la flecha y el emblema. */
  encogido?: SharedValue<number>;
};

/**
 * Atrás y el logo en una píldora de vidrio: todo el botón vuelve atrás. Al
 * encogerse se esconde la palabra, y la píldora se recoge hasta el emblema y se
 * funde con la corta.
 * Solo se animan transformaciones y opacidades: un ancho animado pasa por el
 * diseño y en las bajadas rápidas se perdía el último valor (quedaba ancha).
 */
export function AtrasLogoVidrio({ fuente = FONDO_VIDRIO_NEGOCIO, encogido }: PropsAtras) {
  const navigation = useNavigation();
  const tinta = useTintaVidrio();
  // De día el vidrio es claro: con la palabra en crema no se leía.
  const noche = useModoVitrina() === 'noche';
  const ancho = useSharedValue(0);
  const [anchoEntera, setAnchoEntera] = useState(0);
  // Encogida del todo o casi, el botón solo recibe toques donde se ve.
  const [compacta, setCompacta] = useState(false);
  useAnimatedReaction(
    () => (encogido?.value ?? 0) > 0.5,
    (ahora, antes) => {
      if (ahora !== antes) scheduleOnRN(setCompacta, ahora);
    },
  );
  const estiloEntera = useAnimatedStyle(() => {
    const p = encogido?.value ?? 0;
    const escala = ancho.value ? 1 - p * (1 - ANCHO_COMPACTO / ancho.value) : 1;
    return {
      opacity: Math.min(1, (1 - p) * 2.5),
      transform: [{ translateX: (-ancho.value * (1 - escala)) / 2 }, { scaleX: escala }],
    };
  });
  const estiloCorta = useAnimatedStyle(() => ({ opacity: Math.max(0, (encogido?.value ?? 0) * 2.5 - 1.5) }));
  const estiloPalabra = useAnimatedStyle(() => {
    const p = encogido?.value ?? 0;
    return { opacity: Math.max(0, 1 - p * 2), transform: [{ translateX: -10 * p }] };
  });

  function medir(e: LayoutChangeEvent) {
    const w = e.nativeEvent.layout.width;
    if (w <= ANCHO_COMPACTO) return;
    ancho.value = w;
    setAnchoEntera(w);
  }

  return (
    <PressableScale
      style={[styles.pildora, compacta && styles.compacta]}
      scaleTo={0.94}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel="Atrás"
      onLayout={medir}
      onPress={() => navigation.goBack()}>
      <Animated.View pointerEvents="none" style={[styles.entera, { width: anchoEntera || '100%' }, estiloEntera]}>
        <SuperficieVidrio fuente={fuente} radio={ALTO_PILDORA / 2} />
      </Animated.View>
      {!!encogido && (
        <Animated.View pointerEvents="none" style={[styles.corta, estiloCorta]}>
          <SuperficieVidrio fuente={fuente} radio={ALTO_PILDORA / 2} />
        </Animated.View>
      )}
      <Icon name="atras" size={18} color={tinta} strokeWidth={2.2} />
      <View style={styles.logo}>
        <Animated.View style={[styles.palabra, estiloPalabra]}>
          <VitrinaNombre fontSize={100 * ESCALA_LOGO} color={noche ? marca.arena : marca.tinta} />
        </Animated.View>
        <View style={styles.emblema}>
          <VitrinaMark size={150 * ESCALA_LOGO} />
        </View>
      </View>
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
    marginStart: MARGEN_IZQUIERDO,
    paddingStart: 12,
    paddingEnd: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  compacta: { width: ANCHO_COMPACTO },
  entera: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  corta: { position: 'absolute', top: 0, bottom: 0, left: 0, width: ANCHO_COMPACTO },
  logo: { width: 512 * ESCALA_LOGO, height: ALTO_LOGO, marginStart: 10 },
  emblema: { position: 'absolute', left: 0, top: 5 * ESCALA_LOGO },
  palabra: { position: 'absolute', left: 175 * ESCALA_LOGO, top: 15 * ESCALA_LOGO },
  centro: {
    position: 'absolute',
    left: MARGEN_IZQUIERDO + ANCHO_COMPACTO + SEPARACION,
    height: ALTO_CONTENIDO_HEADER,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
