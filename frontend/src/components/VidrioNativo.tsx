/**
 * Vidrio líquido nativo (android/.../VidrioNativoView.kt): dibuja lo que hay
 * detrás —la vista con el nativeID `fuente`— como visto a través de un vidrio
 * con agua: desenfocado apenas, curvado hacia adentro en el borde, con los
 * colores un poco separados en el canto, un tinte, el bisel y el filo de luz.
 * La sombra exterior la dibuja la misma vista, en el `margen` que la rodea.
 *
 * Es una vista hoja: lo que va encima (íconos, textos) son vistas hermanas
 * puestas después. No recibe toques (pointerEvents="none").
 *
 * Solo existe en Android 13 o más (sombreadores AGSL). En lo demás (iOS,
 * Android viejo, Jest) `vidrioNativoDisponible` es false y quien lo usa pone
 * el vidrio esmerilado de siempre (VidrioLiquido).
 */
import React from 'react';
import {
  NativeSyntheticEvent,
  Platform,
  processColor,
  requireNativeComponent,
  StyleProp,
  UIManager,
  ViewProps,
  ViewStyle,
} from 'react-native';
import type { Colores } from '../theme';

type PropsNativas = ViewProps & {
  fuente?: string;
  radioCerrado?: number;
  radioAbierto?: number;
  altoCerrado?: number;
  margenArriba?: number;
  margen?: number;
  abierto?: boolean;
  tinte?: number;
  luz?: number;
  base?: number;
  sombra?: number;
  oscuro?: number;
  desenfoque?: number;
  refraccion?: number;
  bisel?: number;
  dispersion?: number;
  saturacion?: number;
  lupa?: number;
  zonasColumnas?: number;
  zonasFilas?: number;
  insetZonas?: number;
  onTonoFondo?: (e: NativeSyntheticEvent<{ luminancias: number[] }>) => void;
};

export const vidrioNativoDisponible =
  Platform.OS === 'android' &&
  Number(Platform.Version) >= 33 &&
  !!UIManager.hasViewManagerConfig?.('VidrioNativo');

const Nativo = vidrioNativoDisponible ? requireNativeComponent<PropsNativas>('VidrioNativo') : null;

export type ColoresVidrio = {
  /** Tinte que se mezcla con lo de atrás (su alfa dice cuánto). */
  tinte: string;
  /** Filo de luz y brillo del bisel. */
  luz: string;
  /** Fondo de la pantalla: se ve donde lo de atrás es transparente. */
  base: string;
  /** Sombra exterior (y el lado oscuro del bisel). */
  sombra: string;
};

/** Espacio para la sombra y desenfoque de las superficies de vidrio (dp). */
export const MARGEN_SOMBRA = 18;
export const DESENFOQUE = 6;

/** Colores del vidrio nativo: el tinte del tema, o uno propio (la lente). */
export function coloresVidrio(c: Colores, tinte = c.vidrioTinte): ColoresVidrio {
  return { tinte, luz: c.vidrioLuz, base: c.bg, sombra: c.vidrioSombra };
}

const color = (valor: string) => processColor(valor) as unknown as number;

export default function VidrioNativo({
  fuente,
  colores,
  radio,
  radioAbierto,
  altoCerrado,
  margenArriba,
  margen = 0,
  abierto,
  desenfoque,
  refraccion,
  bisel,
  lupa,
  dispersion = 0.18,
  zonas,
  insetZonas,
  onTonoFondo,
  style,
}: {
  fuente: string;
  colores: ColoresVidrio;
  /** Radio de la forma (cerrada). Sin `altoCerrado`, la forma llena la vista menos el margen. */
  radio: number;
  radioAbierto?: number;
  /** Alto de la píldora cerrada, pegada abajo; con `abierto` crece hasta llenar la vista. */
  altoCerrado?: number;
  margenArriba?: number;
  margen?: number;
  abierto?: boolean;
  desenfoque?: number;
  refraccion?: number;
  bisel?: number;
  lupa?: number;
  /** Cuánto se separan los colores en el borde (0 nada). */
  dispersion?: number;
  /**
   * Rejilla sobre la forma (una zona por casilla) en la que mide qué tan claro
   * se ve el vidrio; lo avisa en `onTonoFondo` (0 negro, 1 blanco, por filas).
   */
  zonas?: { columnas: number; filas: number };
  /** Cuánto se encoge la forma antes de medir (el filo de luz no cuenta). */
  insetZonas?: number;
  onTonoFondo?: (luminancias: number[]) => void;
  style?: StyleProp<ViewStyle>;
}) {
  if (!Nativo) return null;
  return (
    <Nativo
      pointerEvents="none"
      style={style}
      fuente={fuente}
      radioCerrado={radio}
      radioAbierto={radioAbierto}
      altoCerrado={altoCerrado}
      margenArriba={margenArriba}
      margen={margen}
      abierto={abierto}
      tinte={color(colores.tinte)}
      luz={color(colores.luz)}
      base={color(colores.base)}
      sombra={color(colores.sombra)}
      oscuro={color(colores.sombra)}
      desenfoque={desenfoque}
      refraccion={refraccion}
      bisel={bisel}
      lupa={lupa}
      dispersion={dispersion}
      zonasColumnas={onTonoFondo ? zonas?.columnas ?? 0 : 0}
      zonasFilas={zonas?.filas ?? 1}
      insetZonas={insetZonas}
      onTonoFondo={onTonoFondo && (e => onTonoFondo(e.nativeEvent.luminancias))}
    />
  );
}
