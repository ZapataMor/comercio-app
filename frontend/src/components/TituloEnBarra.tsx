/**
 * El nombre de la tienda o de la propiedad sube a la barra de vidrio: cuando el
 * título se esconde detrás de ella al bajar, sale en una píldora entre «volver»
 * y Mi perfil, y el botón de volver se encoge a la flecha y el emblema para dejarle espacio.
 * Todo sigue al dedo en el hilo de la interfaz. Al tocarla se vuelve arriba.
 */
import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, Text } from 'react-native';
import { NavigationProp } from '@react-navigation/native';
import { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import Animated, {
  SharedValue,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles } from '../theme';
import { PressableScale } from './anim';
import { ALTO_PILDORA, AtrasLogoVidrio } from './BarraVidrioNegocio';
import SuperficieVidrio, { useTintaVidrio } from './SuperficieVidrio';

/** Empieza a subir un poco antes de que el título toque la barra. */
const ANTICIPO = 8;
/** Desde dónde sube la píldora. */
const SUBIDA = 26;

type Opciones = {
  titulo: string;
  /** nativeID de lo que se ve a través del vidrio. */
  fuente: string;
  /** Alto de la barra de arriba y dónde empieza la hoja que lleva el título. */
  altoBarra: number;
  inicioHoja: number;
  /** Tocar la píldora: volver al inicio de la pantalla. */
  irArriba: () => void;
  alDesplazar: (y: number) => void;
};

export function useTituloEnBarra(
  navigation: NavigationProp<RootStackParamList, keyof RootStackParamList, undefined, any, NativeStackNavigationOptions, any>,
  { titulo, fuente, altoBarra, inicioHoja, irArriba, alDesplazar }: Opciones,
) {
  const y = useSharedValue(0);
  // El título dentro de su hoja; sin medir (alto 0) la píldora no sale.
  const tituloY = useSharedValue(0);
  const tituloAlto = useSharedValue(0);
  const avance = useDerivedValue(() => {
    if (!tituloAlto.value) return 0;
    const fin = inicioHoja + tituloY.value + tituloAlto.value - altoBarra;
    const recorrido = tituloAlto.value + ANTICIPO;
    return Math.min(1, Math.max(0, (y.value - fin + recorrido) / recorrido));
  });

  // Siempre las de ahora, sin volver a enganchar el desplazamiento en cada render.
  const acciones = useRef({ irArriba, alDesplazar });
  acciones.current = { irArriba, alDesplazar };
  const avisar = useCallback((valor: number) => acciones.current.alDesplazar(valor), []);
  const onScroll = useAnimatedScrollHandler({
    onScroll: e => {
      y.value = e.contentOffset.y;
      scheduleOnRN(avisar, e.contentOffset.y);
    },
  });

  useLayoutEffect(() => {
    navigation.setOptions?.({
      headerLeft: () => <AtrasLogoVidrio fuente={fuente} encogido={avance} />,
      headerTitle: () => (
        <PildoraTitulo titulo={titulo} fuente={fuente} avance={avance} onPress={() => acciones.current.irArriba()} />
      ),
    });
  }, [navigation, titulo, fuente, avance]);

  const onLayoutTitulo = (e: LayoutChangeEvent) => {
    tituloY.value = e.nativeEvent.layout.y;
    tituloAlto.value = e.nativeEvent.layout.height;
  };
  /** El título se apaga mientras la píldora aparece: es el mismo, que cambia de sitio. */
  const estiloTitulo = useAnimatedStyle(() => ({ opacity: 1 - avance.value }));

  return { onScroll, onLayoutTitulo, estiloTitulo };
}

type Props = { titulo: string; fuente: string; avance: SharedValue<number>; onPress: () => void };

export function PildoraTitulo({ titulo, fuente, avance, onPress }: Props) {
  const styles = useStyles();
  const tinta = useTintaVidrio();
  // Solo existe mientras se ve: escondida ni recibe toques ni gasta en dibujar el vidrio.
  const [visible, setVisible] = useState(false);
  useAnimatedReaction(
    () => avance.value > 0,
    (ahora, antes) => {
      if (ahora !== antes) scheduleOnRN(setVisible, ahora);
    },
  );
  const estilo = useAnimatedStyle(() => ({
    opacity: avance.value,
    transform: [{ translateY: (1 - avance.value) * SUBIDA }],
  }));

  return (
    <Animated.View pointerEvents="box-none" style={[styles.caja, estilo]}>
      {visible && (
        <PressableScale
          style={styles.pildora}
          scaleTo={0.95}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`${titulo}, volver arriba`}
          onPress={onPress}>
          <SuperficieVidrio fuente={fuente} radio={ALTO_PILDORA / 2} />
          <Text style={[styles.texto, { color: tinta }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>{titulo}</Text>
        </PressableScale>
      )}
    </Animated.View>
  );
}

const useStyles = makeStyles(() => ({
  caja: { maxWidth: '100%' },
  pildora: { height: ALTO_PILDORA, maxWidth: '100%', justifyContent: 'center', paddingHorizontal: 16 },
  texto: { fontFamily: font.displaySemi, fontSize: 14.5 },
}));
