/**
 * El paso de un catálogo a otro en Explorar: la vista se desliza hacia el lado
 * del botón tocado. De Productos a Servicios (el botón está a la derecha) la de
 * Servicios entra por la derecha y empuja a la de Productos; de Propiedades a
 * Servicios entra por la izquierda. El lado sale del `orden` de los botones.
 *
 * Las vistas van sobre un riel: cada una tiene su `lugar` y `posicion` dice
 * cuál está en la pantalla. Si se toca otro botón a mitad de camino, el riel
 * sigue desde donde va.
 *
 * Las últimas visitadas quedan guardadas (montadas y ocultas): construir una
 * lista desde cero demora el deslizamiento, y así al volver entra con su
 * contenido puesto. Guardadas están «sin foco» (FocoSeccion): no refrescan ni
 * piden nada hasta que se vuelve a ellas.
 *
 * Corre en el hilo nativo y el transform va siempre puesto (quitar uno animado
 * de una vista viva cierra la app en Android).
 */
import { NavigationContext } from '@react-navigation/native';
import React, { memo, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useReducirMovimiento } from './escaparate/movimiento';

/** Arranca suave, pasa rápido y frena suave: se siente ágil, no lento. */
const DURACION_PASE = 340;
const CURVA_PASE = Easing.bezier(0.3, 0.1, 0.15, 1);
/** Cuadros que se esperan para que Android termine de poner la vista que entra. */
const CUADROS_MONTAJE = 3;
/** Cuántas vistas quedan montadas, contando la que se ve (las que caben en la barra). */
const MAX_GUARDADAS = 3;

type Capa<T> = { valor: T; lugar: number; guardada: boolean };
/** `visitadas`: de la más reciente a la más vieja. */
export type Riel<T> = { valor: T; lugar: number; capas: Capa<T>[]; visitadas: T[] };

export function rielEn<T>(valor: T): Riel<T> {
  return { valor, lugar: 0, capas: [{ valor, lugar: 0, guardada: false }], visitadas: [valor] };
}

/** El riel al pasar a `valor`: queda al lado de la vista actual, según el orden de los botones. */
export function pasarA<T>(riel: Riel<T>, valor: T, orden: readonly T[]): Riel<T> {
  const visitadas = [valor, ...riel.visitadas.filter(v => v !== valor)];
  const montada = riel.capas.find(capa => capa.valor === valor);
  // Volvió a una que aún no terminaba de salir: se devuelve hasta ella.
  if (montada && !montada.guardada) return { ...riel, valor, lugar: montada.lugar, visitadas };
  const sentido = orden.indexOf(valor) < orden.indexOf(riel.valor) ? -1 : 1;
  const lugar = riel.lugar + sentido;
  const nueva: Capa<T> = { valor, lugar, guardada: false };
  const capas = riel.capas.map(capa => {
    if (capa.valor === valor) return nueva;
    // Lo que quedara de ese lado (de un paso sin terminar) le deja el sitio.
    return (capa.lugar - riel.lugar) * sentido > 0 && !capa.guardada ? { ...capa, guardada: true } : capa;
  });
  return { valor, lugar, capas: montada ? capas : [...capas, nueva], visitadas };
}

/** Al llegar: solo se ve la actual, y de las demás quedan guardadas las últimas visitadas. */
export function alLlegar<T>(riel: Riel<T>): Riel<T> {
  const visitadas = riel.visitadas.slice(0, MAX_GUARDADAS);
  const capas = riel.capas
    .filter(capa => visitadas.includes(capa.valor))
    .map(capa => (capa.valor === riel.valor || capa.guardada ? capa : { ...capa, guardada: true }));
  return { ...riel, capas, visitadas };
}

type Props<T extends string> = {
  /** La sección que se ve. */
  activa: T;
  /** Las secciones en el orden de sus botones, de izquierda a derecha. */
  orden: readonly T[];
  /** Dibuja una sección. Estable (useCallback): si cambia, se vuelven a dibujar. */
  pintar: (valor: T) => React.ReactNode;
};

export default function PaseSecciones<T extends string>({ activa, orden, pintar }: Props<T>) {
  const { width } = useWindowDimensions();
  const reducido = useReducirMovimiento();
  const [riel, setRiel] = useState<Riel<T>>(() => rielEn(activa));
  // Durante el render, para que la vista que entra ya salga en este mismo cuadro.
  if (riel.valor !== activa) setRiel(pasarA(riel, activa, orden));

  const posicion = useRef(new Animated.Value(0)).current;
  const lugarAnterior = useRef(riel.lugar);
  const sinMovimiento = useRef(reducido);
  sinMovimiento.current = reducido;
  useEffect(() => {
    if (lugarAnterior.current === riel.lugar) return;
    lugarAnterior.current = riel.lugar;
    const deslizar = () => {
      if (sinMovimiento.current) {
        posicion.setValue(riel.lugar);
        setRiel(alLlegar);
        return;
      }
      Animated.timing(posicion, {
        toValue: riel.lugar,
        duration: DURACION_PASE,
        easing: CURVA_PASE,
        useNativeDriver: true,
      }).start(({ finished }) => finished && setRiel(alLlegar));
    };
    // La animación nativa arranca de una vez, pero la vista nueva llega a la
    // pantalla unos cuadros después. Sin la espera, la que sale deja un hueco
    // y la que entra aparece de golpe, ya casi en su sitio.
    let faltan = CUADROS_MONTAJE;
    let cuadro = requestAnimationFrame(function esperar() {
      faltan -= 1;
      if (faltan > 0) cuadro = requestAnimationFrame(esperar);
      else deslizar();
    });
    return () => cancelAnimationFrame(cuadro);
  }, [riel.lugar, posicion]);

  return (
    <View style={styles.riel}>
      {riel.capas.map(capa => (
        <CapaSeccion
          key={capa.valor}
          valor={capa.valor}
          lugar={capa.lugar}
          activa={capa.valor === riel.valor}
          guardada={capa.guardada}
          ancho={width}
          posicion={posicion}
          pintar={pintar as (valor: string) => React.ReactNode}
        />
      ))}
    </View>
  );
}

type PropsCapa = {
  valor: string;
  lugar: number;
  activa: boolean;
  guardada: boolean;
  ancho: number;
  posicion: Animated.Value;
  pintar: (valor: string) => React.ReactNode;
};

const CapaSeccion = memo(({ valor, lugar, activa, guardada, ancho, posicion, pintar }: PropsCapa) => {
  // Las listas no se vuelven a dibujar al empezar ni al terminar el paso.
  const contenido = useMemo(() => pintar(valor), [pintar, valor]);
  const x = useMemo(
    () => posicion.interpolate({ inputRange: [lugar - 1, lugar, lugar + 1], outputRange: [ancho, 0, -ancho] }),
    [posicion, lugar, ancho],
  );
  return (
    <Animated.View
      collapsable={false}
      pointerEvents={activa ? 'auto' : 'none'}
      importantForAccessibility={activa ? 'auto' : 'no-hide-descendants'}
      accessibilityElementsHidden={!activa}
      style={[StyleSheet.absoluteFill, guardada ? styles.oculta : styles.visible, { transform: [{ translateX: x }] }]}>
      <FocoSeccion activa={activa}>{contenido}</FocoSeccion>
    </Animated.View>
  );
});
CapaSeccion.displayName = 'CapaSeccion';

/**
 * Para lo que va dentro, la pantalla está enfocada solo si su sección es la que
 * se ve: al salir de ella recibe 'blur' y al volver 'focus', como si fuera otra
 * pantalla. Así useFocusEffect, usePolling y useEnVivo se detienen guardadas y
 * se ponen al día al volver.
 */
function FocoSeccion({ activa, children }: { activa: boolean; children: React.ReactNode }) {
  const navegacion = useContext(NavigationContext);
  const enfocada = useRef(activa);
  const oyentes = useRef({ focus: new Set<() => void>(), blur: new Set<() => void>() }).current;

  const propia = useMemo(() => {
    if (!navegacion) return undefined;
    const escuchar = navegacion.addListener as (tipo: string, oyente: (e?: unknown) => void) => () => void;
    return {
      ...navegacion,
      isFocused: () => enfocada.current && navegacion.isFocused(),
      addListener: (tipo: string, oyente: (e?: unknown) => void) => {
        if (tipo !== 'focus' && tipo !== 'blur') return escuchar(tipo, oyente);
        // Los de la pantalla solo le llegan a la sección que se ve.
        const quitar = escuchar(tipo, e => enfocada.current && oyente(e));
        const alCambiar = () => oyente();
        oyentes[tipo].add(alCambiar);
        return () => {
          quitar();
          oyentes[tipo].delete(alCambiar);
        };
      },
    } as unknown as typeof navegacion;
  }, [navegacion, oyentes]);

  useEffect(() => {
    if (enfocada.current === activa) return;
    enfocada.current = activa;
    if (navegacion?.isFocused()) oyentes[activa ? 'focus' : 'blur'].forEach(avisar => avisar());
  }, [activa, navegacion, oyentes]);

  return <NavigationContext.Provider value={propia}>{children}</NavigationContext.Provider>;
}

const styles = StyleSheet.create({
  riel: { flex: 1, overflow: 'hidden' },
  visible: { display: 'flex' },
  oculta: { display: 'none' },
});
