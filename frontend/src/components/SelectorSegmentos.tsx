/**
 * Selector de una sola opción: un riel con una píldora que se desliza hasta la
 * opción elegida. Cada opción ocupa lo que mide su texto y el sobrante se
 * reparte, así que la píldora también cambia de ancho al pasar. Dentro de la
 * píldora va una copia clara de las etiquetas, recortada por su forma: a mitad
 * de camino cada letra es clara justo donde la tapa.
 *
 *   <SelectorSegmentos
 *     valor={modo}
 *     opciones={[{ valor: 'todo', texto: 'Todo' }, { valor: 'negocios', texto: 'Negocios', icono: 'tienda' }]}
 *     onCambiar={setModo}
 *   />
 *
 * Driver de JS: el ancho de la píldora no se anima en nativo y la posición
 * tiene que ser el mismo valor. Los `transform` quedan siempre puestos.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, LayoutChangeEvent, Pressable, StyleProp, Text, View, ViewStyle } from 'react-native';
import { font, makeStyles, useTheme } from '../theme';
import Icon, { IconName } from './Icon';

export type OpcionSegmento<T> = {
  valor: T;
  texto: string;
  icono?: IconName;
  /** Se suma a la etiqueta de accesibilidad: «Texto: ayuda». */
  ayuda?: string;
};

const ALTO = 42;
const BORDE = 1;
const HOLGURA = 3;
const ALTO_PILDORA = ALTO - 2 * BORDE - 2 * HOLGURA;

export default function SelectorSegmentos<T extends string | number | boolean>({
  opciones,
  valor,
  onCambiar,
  style,
}: {
  opciones: OpcionSegmento<T>[];
  valor: T;
  onCambiar: (valor: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const indice = Math.max(0, opciones.findIndex(o => o.valor === valor));
  const posicion = useRef(new Animated.Value(indice)).current;
  // Dónde queda cada opción dentro del riel (x y ancho), medido al dibujarse.
  const [medidas, setMedidas] = useState<({ x: number; ancho: number } | undefined)[]>([]);

  useEffect(() => {
    Animated.spring(posicion, {
      toValue: indice,
      useNativeDriver: false,
      stiffness: 380,
      damping: 32,
      mass: 1,
    }).start();
  }, [indice, posicion]);

  const medir = (i: number) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setMedidas(antes => {
      const m = antes[i];
      if (m && Math.abs(m.x - x) < 0.5 && Math.abs(m.ancho - width) < 0.5) return antes;
      const nuevas = [...antes];
      nuevas[i] = { x, ancho: width };
      return nuevas;
    });
  };
  const completas = opciones.length > 0 && opciones.every((_, i) => !!medidas[i]);
  const tramo = opciones.map((_, i) => i);
  // Con una sola opción interpolate necesita dos puntos.
  const entrada = tramo.length > 1 ? tramo : [0, 1];
  const de = (campo: 'x' | 'ancho') => {
    const valores = opciones.map((_, i) => medidas[i]?.[campo] ?? 0);
    return posicion.interpolate({
      inputRange: entrada,
      outputRange: valores.length > 1 ? valores : [valores[0], valores[0]],
      extrapolate: 'clamp',
    });
  };

  const xPildora = de('x');
  // La copia de las etiquetas va dentro de la píldora y se corre al revés que
  // ella: queda quieta en su sitio y la píldora solo deja ver el trozo que tapa.
  const contraX = Animated.multiply(xPildora, -1);

  const contenido = (o: OpcionSegmento<T>, encima: boolean) => (
    <>
      {!!o.icono && <Icon name={o.icono} size={15} color={encima ? c.onBrand : c.muted} />}
      <Text style={[styles.texto, { color: encima ? c.onBrand : c.text }]} numberOfLines={1}>
        {o.texto}
      </Text>
    </>
  );

  return (
    <View style={[styles.riel, style]} accessibilityRole="radiogroup">
      {opciones.map((o, i) => {
        const activa = i === indice;
        return (
          <Pressable
            key={String(o.valor)}
            style={styles.segmento}
            accessibilityRole="button"
            accessibilityState={{ selected: activa }}
            accessibilityLabel={o.ayuda ? `${o.texto}: ${o.ayuda}` : o.texto}
            hitSlop={{ top: 4, bottom: 4 }}
            onLayout={medir(i)}
            onPress={() => !activa && onCambiar(o.valor)}>
            {contenido(o, false)}
          </Pressable>
        );
      })}
      {/* Solo existe ya medida: en las pruebas no hay medidas y cada texto sale una vez. */}
      {completas && (
        <Animated.View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={[styles.pildora, { width: de('ancho'), transform: [{ translateX: xPildora }] }]}>
          <Animated.View style={[styles.copia, { transform: [{ translateX: contraX }] }]}>
            {opciones.map((o, i) => (
              <View
                key={String(o.valor)}
                style={[styles.segmentoCopia, { left: medidas[i]?.x ?? 0, width: medidas[i]?.ancho ?? 0 }]}>
                {contenido(o, true)}
              </View>
            ))}
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  riel: {
    height: ALTO,
    borderRadius: ALTO / 2,
    borderWidth: BORDE,
    borderColor: c.border,
    backgroundColor: c.surface2,
    padding: HOLGURA,
    flexDirection: 'row',
  },
  pildora: {
    position: 'absolute',
    top: HOLGURA,
    // La x medida cuenta desde el borde de afuera; lo absoluto, desde adentro.
    left: -BORDE,
    height: ALTO_PILDORA,
    borderRadius: ALTO_PILDORA / 2,
    backgroundColor: c.brand,
    overflow: 'hidden',
    ...shadow.soft,
  },
  // Origen en el borde de afuera del riel, como las medidas de cada opción.
  copia: { position: 'absolute', top: 0, left: 0, height: ALTO_PILDORA, width: 4000 },
  segmento: {
    flexGrow: 1,
    flexShrink: 1,
    height: ALTO_PILDORA,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 12,
  },
  segmentoCopia: {
    position: 'absolute',
    top: 0,
    height: ALTO_PILDORA,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 12,
  },
  texto: { flexShrink: 1, fontFamily: font.semibold, fontSize: 14, lineHeight: 18, includeFontPadding: false },
}));
