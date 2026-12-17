/**
 * Vidrio líquido: una superficie translúcida que desenfoca lo que tiene
 * detrás, con un brillo suave arriba, un reflejo en la esquina de arriba a la
 * derecha y un filo de luz que corre por el borde: brillante arriba a la
 * izquierda y abajo a la derecha, casi apagado a los lados, como el borde
 * curvo de un vidrio grueso que refracta la luz.
 *
 * Se usa en la barra de Explorar (con su lente: BarraCatalogo) y en la
 * tarjeta de las pantallas de acceso (TarjetaVidrio). Los colores vienen del
 * tema (`tonoVidrioApp` o los del login), nunca fijos.
 *
 * Desenfoque (solo Android, @react-native-community/blur): se usa el
 * componente nativo de la librería y no su `BlurView`, que fuerza
 * pointerEvents="none". El contenido va DENTRO del desenfoque, en una sola
 * vista hija con collapsable={false}: así el desenfoque no lo captura (dejaría
 * un halo borroso detrás del texto) y el FrameLayout nativo no le mueve los
 * hijos. Lo que se dibuja ENCIMA del vidrio pero fuera de él (la lente de la
 * barra) sí entra en el desenfoque: deja un resplandor suave debajo, que es
 * justo lo que hace el vidrio de verdad.
 */
import React, { useId, useState } from 'react';
import { LayoutChangeEvent, Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import BlurNativo from '@react-native-community/blur/src/fabric/BlurViewNativeComponentAndroid';
import { Defs, LinearGradient, Rect, Stop, Svg } from 'react-native-svg';
import { Colores } from '../theme';

export type TonoVidrio = {
  /** Tinte translúcido sobre el desenfoque. */
  relleno: string;
  /** Filo de luz del borde y bisel interior. */
  luz: string;
  /** Brillo de arriba y reflejo de la esquina. */
  reflejo: string;
  /** Sombra exterior. */
  sombra: string;
};

/** El vidrio de la app (barra de Explorar), según el modo día/noche. */
export function tonoVidrioApp(c: Colores): TonoVidrio {
  return { relleno: c.vidrio, luz: c.vidrioLuz, reflejo: c.vidrioReflejo, sombra: c.vidrioSombra };
}

type Props = {
  /** Radio de las esquinas (para una píldora: la mitad del alto). */
  radio: number;
  tono: TonoVidrio;
  /** Radio del desenfoque; 0 = sin desenfoque (solo tinte). */
  desenfoque?: number;
  /** Tamaño y lugar del vidrio. */
  style?: StyleProp<ViewStyle>;
  /** Vista que lleva el contenido (relleno, dirección de la fila…). */
  estiloInterior?: StyleProp<ViewStyle>;
  /** Sombra exterior distinta de la del tono (boxShadow). */
  sombra?: string;
  children?: React.ReactNode;
};

export default function VidrioLiquido({ radio, tono, desenfoque = 12, style, estiloInterior, sombra, children }: Props) {
  const [tam, setTam] = useState({ w: 0, h: 0 });
  function medir(e: LayoutChangeEvent) {
    const { width, height } = e.nativeEvent.layout;
    setTam(prev => (prev.w === width && prev.h === height ? prev : { w: width, h: height }));
  }

  const interior = (
    <View collapsable={false} style={[styles.interior, estiloInterior]} onLayout={medir}>
      <CapasVidrio radio={radio} tono={tono} />
      {children}
      <FiloDeLuz ancho={tam.w} alto={tam.h} radio={radio} luz={tono.luz} />
    </View>
  );

  return (
    <View
      style={[
        { borderRadius: radio, boxShadow: sombra ?? `0px 16px 36px -10px ${tono.sombra}` },
        style,
      ]}>
      <View style={[styles.recorte, { borderRadius: radio }]}>
        {Platform.OS === 'android' && desenfoque > 0 ? (
          <BlurNativo
            style={styles.desenfoque}
            blurRadius={desenfoque}
            overlayColor="transparent"
            pointerEvents="box-none">
            {interior}
          </BlurNativo>
        ) : (
          interior
        )}
      </View>
    </View>
  );
}

/**
 * Tinte, brillo de arriba, reflejo de la esquina y bisel interior (luz que
 * entra por el borde de arriba y sale por el de abajo). Van debajo del
 * contenido y no reciben toques.
 */
function CapasVidrio({ radio, tono }: { radio: number; tono: TonoVidrio }) {
  return (
    <>
      <View
        pointerEvents="none"
        style={[
          styles.capa,
          {
            borderRadius: radio,
            backgroundColor: tono.relleno,
            experimental_backgroundImage: `linear-gradient(180deg, ${tono.reflejo} 0%, rgba(255,255,255,0) 48%)`,
          },
        ]}
      />
      <View
        pointerEvents="none"
        style={[
          styles.capa,
          {
            borderRadius: radio,
            experimental_backgroundImage: `radial-gradient(ellipse 55% 90% at 88% 0%, ${tono.reflejo} 0%, rgba(255,255,255,0) 100%)`,
          },
        ]}
      />
      <View
        pointerEvents="none"
        style={[
          styles.capa,
          {
            borderRadius: radio,
            boxShadow: `inset 0px 1px 1px 0px ${tono.luz}, inset 0px -1px 1px 0px ${tono.reflejo}, inset 0px 0px 14px 0px ${tono.reflejo}`,
          },
        ]}
      />
    </>
  );
}

/**
 * El filo de luz del borde: un trazo con degradado en diagonal, brillante en
 * las esquinas de arriba a la izquierda y abajo a la derecha. `ancho` y `alto`
 * son los del vidrio (mientras no se conozcan no dibuja nada).
 */
export function FiloDeLuz({
  ancho,
  alto,
  radio,
  luz,
  grosor = 1.2,
}: {
  ancho: number;
  alto: number;
  radio: number;
  luz: string;
  grosor?: number;
}) {
  // El id del degradado no puede llevar los «:» de useId.
  const id = `filo${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  if (ancho <= 0 || alto <= 0) return null;
  const m = grosor / 2;
  const r = Math.max(0, Math.min(radio, alto / 2, ancho / 2) - m);
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width={ancho} height={alto}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={luz} stopOpacity={1} />
          <Stop offset="0.32" stopColor={luz} stopOpacity={0.18} />
          <Stop offset="0.68" stopColor={luz} stopOpacity={0.1} />
          <Stop offset="1" stopColor={luz} stopOpacity={0.8} />
        </LinearGradient>
      </Defs>
      <Rect
        x={m}
        y={m}
        width={ancho - grosor}
        height={alto - grosor}
        rx={r}
        ry={r}
        fill="none"
        stroke={`url(#${id})`}
        strokeWidth={grosor}
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  recorte: { flexGrow: 1, overflow: 'hidden' },
  desenfoque: { flexGrow: 1, backgroundColor: 'transparent' },
  interior: { flexGrow: 1 },
  capa: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
});
