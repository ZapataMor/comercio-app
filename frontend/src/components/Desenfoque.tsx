/**
 * Fondo borroso (sin oscurecerlo) detrás de un menú flotante.
 *
 * El menú va en una capa encima de la app y fuera de ella (CapaMenus, en
 * MenuDesplegable): basta con desenfocar la raíz de la app
 * (`AppDesenfocable`, en App.tsx) para que todo lo de atrás, topbar
 * incluida, quede borroso y el menú se vea nítido.
 *
 * Usa `filter: blur`, que React Native aplica solo en Android 12+ (New
 * Architecture). En iOS y en Android anteriores el fondo no cambia.
 *
 *   desenfocarApp(true)   // al abrir el menú
 *   desenfocarApp(false)  // al cerrarlo
 *
 * Costo: mientras está borrosa, cualquier cosa que se mueva detrás obliga a
 * desenfocar la app entera en cada cuadro (en el emulador bajaba a ~18 fps).
 * Por eso las animaciones en bucle de fondo (los destellos) se pausan con
 * `useAppDesenfocada`, y el radio entra en pocos pasos enteros.
 *
 * Orillas: Android desenfoca como si fuera de la vista todo fuera
 * transparente (TileMode.DECAL), así que los bordes de la pantalla se
 * fundían con el fondo crema de la ventana y quedaba un marco blanco.
 * Mientras está borrosa, detrás va un fondo con los colores de la app (el de
 * la barra superior arriba, el de las pantallas en el resto): las orillas se
 * funden con eso y no se notan.
 */
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, Easing, Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';

/** Radio del desenfoque. */
const RADIO = 6;
/**
 * Alto, bajo la barra de estado, de la franja con el color de la barra
 * superior detrás de la app: cubre la orilla de arriba del desenfoque.
 */
const ALTO_FRANJA_BARRA = 40;
export const FONDO_APP = 'fondo-vidrio-app';

const oyentes = new Set<(activo: boolean) => void>();

/** Si la app está (o va a quedar) borrosa detrás de un menú. */
let desenfocada = false;
const suscriptores = new Set<() => void>();

/** Pone borrosa la app detrás de un menú flotante, o la deja nítida otra vez. */
export function desenfocarApp(activo: boolean) {
  if (Platform.OS !== 'android') return;
  oyentes.forEach(o => o(activo));
  if (desenfocada !== activo) {
    desenfocada = activo;
    suscriptores.forEach(f => f());
  }
}

function suscribir(f: () => void) {
  suscriptores.add(f);
  return () => {
    suscriptores.delete(f);
  };
}

/**
 * true mientras un menú tiene la app borrosa: lo que se anima en bucle detrás
 * (los destellos) se detiene, así el desenfoque se calcula una vez y no en
 * cada cuadro.
 */
export function useAppDesenfocada(): boolean {
  return useSyncExternalStore(suscribir, () => desenfocada);
}

type Props = { style?: StyleProp<ViewStyle>; children?: React.ReactNode };

/** Raíz de la app que se desenfoca con `desenfocarApp`. */
export function AppDesenfocable({ style, children }: Props) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [radio, setRadio] = useState(0);
  const v = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // `filter` no admite el driver nativo: el radio se lleva al estado. Solo
    // se re-renderiza esta vista; sus hijos llegan ya creados.
    // En pasos de 1 px: cada cambio de radio vuelve a desenfocar la app entera.
    const id = v.addListener(({ value }) => setRadio(Math.round(value)));
    const oyente = (activo: boolean) =>
      Animated.timing(v, {
        toValue: activo ? RADIO : 0,
        // Al quitarse acompaña lo que tarda el menú en recogerse.
        duration: activo ? 260 : 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
    oyentes.add(oyente);
    return () => {
      oyentes.delete(oyente);
      v.removeListener(id);
    };
  }, [v]);

  const borrosa = radio > 0;
  return (
    <View style={style}>
      {/* Fondo para las orillas del desenfoque: siempre montado, visible solo
          mientras la app está borrosa (no cambia nada cuando está nítida). */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, borrosa ? styles.visible : styles.oculto, { backgroundColor: c.bg }]}>
        <View style={{ height: insets.top + ALTO_FRANJA_BARRA, backgroundColor: c.header }} />
      </View>
      {/* collapsable={false}: la vista existe siempre en Android, así ponerle o
          quitarle el filtro no reacomoda la jerarquía nativa (pantallas, mapa). */}
      <View nativeID={FONDO_APP} collapsable={false} style={[styles.llenar, borrosa && { filter: [{ blur: radio }] }]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ llenar: { flex: 1 }, visible: { opacity: 1 }, oculto: { opacity: 0 } });
