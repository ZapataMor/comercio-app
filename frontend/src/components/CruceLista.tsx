/**
 * Crossfade entre las categorías de un catálogo: la lista anterior se queda a
 * la vista hasta que llega la nueva y las dos se cruzan en el mismo lugar, sin
 * pasar por una pantalla vacía.
 *
 * Al tocar la pestaña se monta una copia de las primeras filas, invisible, bajo
 * la cabecera: así sus fotos ya están listas cuando la nueva las reemplaza. Un
 * solo valor mueve las dos capas (la que entra sube y la copia baja).
 *
 *   const { salir, entrar, ...cruce } = useCruceLista<Fila>({ pintar });
 *   salir(filas, () => setFilas([]));      // al elegir otra categoría
 *   entrar(); setFilas(nuevas);            // al llegar la respuesta
 *   <FlatList onLayout={cruce.alMedir} contentContainerStyle={[…, cruce.piso]}
 *     ListHeaderComponent={<>…{cruce.capa}</>}
 *     renderItem={({ item }) => <FilaCruce cruce={cruce}>…</FilaCruce>} />
 *
 * Va con Reanimated y no con `Animated`: al devolver a 0 un valor de `Animated`
 * que ya corrió en el hilo nativo, las dos capas quedaban invisibles un momento
 * (se veía un hueco). Aquí las dos leen el mismo valor en el hilo de la interfaz.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SinEntrada } from './anim';
import { useReducirMovimiento } from './escaparate/movimiento';

const DURACION_CRUCE = 280;
/** Si la respuesta tarda más que esto, la lista anterior le deja el sitio a la carga (ms). */
const ESPERA_LENTA = 1800;

type Saliente<T> = { filas: T[]; cruzando: boolean };

type Opciones<T> = {
  /** Dibuja una fila en la copia que se desvanece (sin objetivos del tutorial). */
  pintar: (fila: T, index: number) => React.ReactElement;
  /** Cuántas filas llenan la pantalla. */
  maximo?: number;
  /**
   * Para filas con sombra: cuánto sobresale. Cada capa se desvanece entera, de
   * una pieza; si no, en Android la sombra se ve a través de la tarjeta como un
   * marco gris. Este aire evita que la capa la recorte.
   */
  aire?: number;
  /** El onScroll de la lista, si tiene. */
  alDesplazar?: () => void;
};

export function useCruceLista<T>({ pintar, maximo = 4, aire = 0, alDesplazar }: Opciones<T>) {
  const reducido = useReducirMovimiento();
  const entra = useSharedValue(1);
  const estiloCopia = useAnimatedStyle(() => ({ opacity: 1 - entra.value }));
  const [saliente, setSaliente] = useState<Saliente<T> | null>(null);
  // Alto mínimo del contenido: una categoría corta no hace saltar las pestañas.
  const [alto, setAlto] = useState(0);
  const pendiente = useRef(false);
  const hayCopia = useRef(false);
  const lenta = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const y = useRef(0);
  const altoLista = useRef(0);

  useEffect(() => () => clearTimeout(lenta.current), []);

  /** Llegó lo nuevo: empieza el cruce. Devuelve si había un cambio de categoría en espera. */
  const entrar = useCallback(() => {
    if (!pendiente.current) return false;
    pendiente.current = false;
    clearTimeout(lenta.current);
    if (hayCopia.current) {
      entra.value = 0;
      setSaliente(s => s && { ...s, cruzando: true });
    }
    return true;
  }, [entra]);

  /** Se eligió otra categoría: guarda la copia de lo que se ve. `vaciar` quita la lista si la red tarda. */
  const salir = useCallback(
    (filas: T[], vaciar: () => void) => {
      clearTimeout(lenta.current);
      cancelAnimation(entra);
      entra.value = 1;
      hayCopia.current = !reducido && filas.length > 0;
      setSaliente(hayCopia.current ? { filas: filas.slice(0, maximo), cruzando: false } : null);
      setAlto(y.current > 0 ? altoLista.current + y.current : 0);
      pendiente.current = true;
      lenta.current = setTimeout(() => {
        entrar();
        vaciar();
      }, ESPERA_LENTA);
    },
    [entra, entrar, maximo, reducido],
  );

  const cruzando = !!saliente?.cruzando;
  useEffect(() => {
    if (!cruzando) return;
    // Las filas nuevas tienen que estar en la pantalla antes de animarlas.
    let fin: ReturnType<typeof setTimeout> | undefined;
    let cuadro = requestAnimationFrame(() => {
      cuadro = requestAnimationFrame(() => {
        entra.value = withTiming(1, { duration: DURACION_CRUCE, easing: Easing.inOut(Easing.quad) });
        // Con un margen: la copia se quita cuando ya no se ve.
        fin = setTimeout(() => {
          hayCopia.current = false;
          setSaliente(null);
        }, DURACION_CRUCE + 80);
      });
    });
    return () => {
      clearTimeout(fin);
      cancelAnimationFrame(cuadro);
    };
  }, [cruzando, entra]);

  return {
    salir,
    entrar,
    entra,
    cruzando,
    aire,
    piso: alto > 0 ? { minHeight: alto } : null,
    alMedir: (e: LayoutChangeEvent) => {
      altoLista.current = e.nativeEvent.layout.height;
    },
    alDesplazar: (e?: NativeSyntheticEvent<NativeScrollEvent>) => {
      y.current = e?.nativeEvent?.contentOffset?.y ?? 0;
      alDesplazar?.();
    },
    /** La copia: va en la cabecera, justo donde empiezan las filas, y no ocupa alto. */
    capa: saliente ? (
      <View style={estilos.ancla} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Animated.View collapsable={false} needsOffscreenAlphaCompositing={aire > 0} style={[estilos.copia, aire > 0 && { margin: -aire, padding: aire }, estiloCopia]}>
          <SinEntrada.Provider value>
            {saliente.filas.map((fila, i) => (
              <React.Fragment key={i}>{pintar(fila, i)}</React.Fragment>
            ))}
          </SinEntrada.Provider>
        </Animated.View>
      </View>
    ) : null,
  };
}

/** Envuelve cada fila de la lista (y el aviso de lista vacía) para que entre con el cruce. */
export function FilaCruce({
  cruce,
  children,
}: {
  cruce: { entra: SharedValue<number>; cruzando: boolean; aire?: number };
  children: React.ReactNode;
}) {
  const { entra, aire = 0 } = cruce;
  const estilo = useAnimatedStyle(() => ({ opacity: entra.value }));
  return (
    <SinEntrada.Provider value={cruce.cruzando}>
      <Animated.View needsOffscreenAlphaCompositing={aire > 0} style={[aire > 0 && { margin: -aire, padding: aire }, estilo]}>{children}</Animated.View>
    </SinEntrada.Provider>
  );
}

const estilos = StyleSheet.create({
  ancla: { height: 0 },
  copia: { position: 'absolute', top: 0, left: 0, right: 0 },
});
