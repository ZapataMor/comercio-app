/**
 * La foto que viaja de una tarjeta a su ficha y de vuelta (shared element). Es
 * una sola capa sobre las dos: mientras vuela, la foto de la tarjeta y la de la
 * ficha están ocultas, así que se ve como la misma foto que crece.
 *
 * El recorte pasa del cuadrado de la tarjeta al 4:3 de la ficha, y la foto de
 * adentro solo se escala (nunca se deforma): su tamaño queda fijo porque en
 * Android cambiarlo la vuelve a descargar.
 *
 * `avance` va de 0 (en la tarjeta) a 1 (en la ficha), en el hilo de la interfaz.
 */
import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import { radius, useTheme } from '../theme';
import Icon, { IconName } from './Icon';

export type Rect = { x: number; y: number; ancho: number; alto: number };

/** De dónde sale la foto: lo da la tarjeta al tocarla. */
export type FotoOrigen = {
  /** Dónde está ahora en la ventana. No responde si la tarjeta ya no existe. */
  medir: (listo: (r: Rect) => void) => void;
  /** Ancho / alto de la foto; null si aún no cargaba. */
  aspecto: number | null;
  /** La de una tienda cerrada se ve apagada en la tarjeta. */
  opacidad: number;
};

/** Los dos extremos, relativos a la capa. */
export type Ruta = {
  origen: Rect;
  destino: Rect;
  /** Lo que ya se desplazó de la foto de la ficha. */
  tapado: number;
  /** Lo que algo (la barra de arriba) le tapa a la foto en la tarjeta. */
  tapadoOrigen?: number;
  /** Radios [de arriba, de abajo]; por defecto, los de una tarjeta y una ficha con texto debajo. */
  radios?: { origen: [number, number]; destino: [number, number] };
};

const RADIOS_FICHA: NonNullable<Ruta['radios']> = { origen: [radius.lg, 0], destino: [radius.xl, 0] };

/** Lo que se ve cuando no hay foto, con su tamaño en cada extremo. */
export type IconoSinFoto = { nombre: IconName; tarjeta: number; ficha: number };
const ICONO_PRODUCTO: IconoSinFoto = { nombre: 'caja', tarjeta: 30, ficha: 56 };

type Props = {
  uri?: string;
  icono?: IconoSinFoto;
  ruta: Ruta;
  aspecto: number;
  opacidad: number;
  avance: SharedValue<number>;
  visible: boolean;
  onLista: () => void;
};

/** Tamaño con el que una foto de ese aspecto llena la caja (resizeMode "cover"). */
export function cubrir(aspecto: number, ancho: number, alto: number) {
  return aspecto > ancho / alto ? { ancho: alto * aspecto, alto } : { ancho, alto: ancho / aspecto };
}

export default function FotoViajera({ uri, icono = ICONO_PRODUCTO, ruta, aspecto, opacidad, avance, visible, onLista }: Props) {
  const { c } = useTheme();
  const { origen: o, destino: d, tapado, tapadoOrigen = 0, radios = RADIOS_FICHA } = ruta;
  const foto = uri ? cubrir(aspecto, d.ancho, d.alto) : { ancho: d.ancho, alto: d.alto };
  const escala = uri ? cubrir(aspecto, o.ancho, o.alto).ancho / foto.ancho : icono.tarjeta / icono.ficha;

  const recorte = useAnimatedStyle(() => {
    const p = avance.value;
    const entre = (a: number, b: number) => a + (b - a) * p;
    return {
      left: entre(o.x, d.x),
      top: entre(o.y + tapadoOrigen, d.y),
      width: entre(o.ancho, d.ancho),
      height: entre(o.alto - tapadoOrigen, d.alto - tapado),
      borderTopLeftRadius: entre(radios.origen[0], radios.destino[0]),
      borderTopRightRadius: entre(radios.origen[0], radios.destino[0]),
      borderBottomLeftRadius: entre(radios.origen[1], radios.destino[1]),
      borderBottomRightRadius: entre(radios.origen[1], radios.destino[1]),
    };
  });
  const adentro = useAnimatedStyle(() => {
    const p = avance.value;
    const entre = (a: number, b: number) => a + (b - a) * p;
    return {
      opacity: entre(opacidad, 1),
      transform: [
        // El centro de la foto, medido desde la esquina del recorte.
        { translateX: entre(o.ancho / 2, d.ancho / 2) - foto.ancho / 2 },
        { translateY: entre(o.alto / 2 - tapadoOrigen, d.alto / 2 - tapado) - foto.alto / 2 },
        { scale: entre(escala, 1) },
      ],
    };
  });

  return (
    <View
      style={[StyleSheet.absoluteFill, visible ? styles.visible : styles.oculta]}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden>
      <Animated.View style={[styles.recorte, { backgroundColor: c.surface2 }, recorte]}>
        <Animated.View style={[styles.adentro, { width: foto.ancho, height: foto.alto }, adentro]}>
          {uri ? (
            <Image
              source={{ uri }}
              resizeMethod="resize"
              resizeMode="cover"
              fadeDuration={0}
              style={StyleSheet.absoluteFill}
              onLoad={onLista}
            />
          ) : (
            <Icon name={icono.nombre} size={icono.ficha} color={c.mutedSoft} />
          )}
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Oculta sigue montada: su foto queda lista para el regreso.
  visible: { opacity: 1 },
  oculta: { opacity: 0 },
  recorte: { position: 'absolute', overflow: 'hidden' },
  adentro: { position: 'absolute', top: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
});
