/**
 * Borde con destello: una estrella fugaz que recorre el contorno de una píldora
 * o un círculo. Cabeza clara y corta, cola larga que se apaga rápido y un halo
 * suave que la sigue por fuera del borde, con los colores del modo.
 *
 * Cómo funciona: la caja recorta (overflow hidden) a su radio y pinta el borde
 * normal de fondo. Detrás del contenido gira un abanico (cuñas de SVG, como un
 * degradado cónico) y el contenido tapa todo menos un anillo de `grosor` px:
 * por ese anillo se ve pasar la luz. El halo (detrás de la caja, así solo se ve
 * afuera) y un chispazo pequeño (encima, sobre el anillo) viajan por el borde
 * con el mismo reloj: su recorrido se calcula una vez por tamaño y se anima con
 * el driver nativo, igual que el giro. Los SVG se dibujan una sola vez.
 *
 * Ojo (RN 0.86 en Android): los transforms animados nunca se quitan y el fondo
 * del contenido va siempre puesto (ver CLAUDE.md §5).
 */
import { NavigationContext } from '@react-navigation/native';
import React, { useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Animated, Easing, LayoutChangeEvent, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Polygon, RadialGradient, Stop } from 'react-native-svg';
import { useAppDesenfocada } from './Desenfoque';
import { useReducirMovimiento } from './escaparate/movimiento';
import { ModoVitrina } from './Logo';
import { Colores, useTheme } from '../theme';

type Props = {
  /** Radio de las esquinas (la mitad del alto para una píldora o un círculo). */
  radio: number;
  /** Ancho del anillo por donde pasa la luz. */
  grosor?: number;
  /** Milisegundos por vuelta. */
  duracion?: number;
  /** Dónde arranca la luz, en fracción de vuelta (0 = arriba, 0,5 = abajo). */
  desfase?: number;
  /**
   * Reloj compartido (useRelojDestello): los destellos con el mismo reloj
   * giran juntos, al mismo ritmo y en la misma fase (la barra de búsqueda y
   * el botón del mapa). Sin él, cada uno lleva el suyo con `duracion`.
   */
  reloj?: Animated.Value;
  /** Caja de afuera: tamaño, márgenes y flex. */
  style?: StyleProp<ViewStyle>;
  /** El contenido: alineación y relleno (el fondo ya viene puesto). */
  contenidoStyle?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
};

// Grados de cola (detrás del punto más brillante) y de frente (delante), y
// cuántos grados mide cada cuña: más finas cerca de la cabeza, porque en los
// lados largos de una píldora un grado ocupa mucho borde.
const COLA = 110;
const FRENTE = 3;
const PASO = 2.5;
const PASO_CABEZA = 0.75;
const CABEZA = 24;
// Halo de afuera y chispazo de encima (diámetros en px).
const HALO = 30;
const CHISPA = 12;
// Puntos del recorrido del halo por vuelta.
const MUESTRAS = 96;

export type Luz = { paleta: string[]; halo: string; chispa: string };

/** Colores de la luz por modo: de la cola a la cabeza, el halo y el chispazo. */
export function coloresLuz(c: Colores, modo: ModoVitrina): Luz {
  // De noche: terracota que se aclara hasta la arena del logo (como el blanco
  // del destello sobre índigo). De día: ámbar que se oscurece hacia el dorado,
  // que es lo que se lee sobre el blanco; el halo ámbar le da el brillo.
  return modo === 'noche'
    ? { paleta: [c.accent, c.goldText, c.brand], halo: c.goldText, chispa: c.brand }
    : { paleta: [c.accent, c.accentStrong, c.goldText], halo: c.accent, chispa: c.accent };
}

function hexARgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const seis = h.length === 3 ? h.replace(/./g, x => x + x) : h.slice(0, 6);
  return [0, 2, 4].map(i => parseInt(seis.slice(i, i + 2), 16)) as [number, number, number];
}

/** Color a lo largo de la paleta (t de 0 a 1) con su opacidad. */
function colorEn(paleta: string[], t: number, opacidad: number): string {
  const tramo = Math.min(paleta.length - 2, Math.floor(t * (paleta.length - 1)));
  const local = t * (paleta.length - 1) - tramo;
  const a = hexARgb(paleta[tramo]);
  const b = hexARgb(paleta[tramo + 1]);
  const m = a.map((v, i) => Math.round(v + (b[i] - v) * local));
  return `rgba(${m[0]},${m[1]},${m[2]},${opacidad.toFixed(3)})`;
}

type Cuna = { puntos: string; color: string };

/** Abanico de cuñas desde el centro de un cuadrado de lado `lado`, apuntando arriba. */
function abanico(lado: number, paleta: string[]): Cuna[] {
  const r = lado / 2;
  const punto = (grados: number) => {
    const rad = (grados * Math.PI) / 180;
    return `${(r + r * Math.sin(rad)).toFixed(2)},${(r - r * Math.cos(rad)).toFixed(2)}`;
  };
  const cunas: Cuna[] = [];
  for (let g = -COLA; g < FRENTE; ) {
    const paso = g >= -CABEZA ? PASO_CABEZA : PASO;
    const medio = g + paso / 2;
    // Cola: se enciende despacio y casi todo es tenue; la cabeza es corta y
    // brillante. Frente: se corta enseguida.
    const t = medio <= 0 ? 1 + medio / COLA : 1 - medio / FRENTE;
    const intensidad = Math.max(0, t) ** 2.4;
    // Las cuñas se pisan un poco para que no se vean rayas entre ellas.
    const pisar = paso / 4;
    cunas.push({
      puntos: `${r},${r} ${punto(g - pisar)} ${punto(g + paso + pisar)}`,
      color: colorEn(paleta, intensidad, Math.min(1, 0.06 + intensidad * 1.1)),
    });
    g += paso;
  }
  return cunas;
}

/**
 * Dónde corta el borde (a media altura del anillo) un rayo que sale del centro
 * con ese ángulo (0 = arriba, en sentido del reloj). Búsqueda binaria sobre la
 * distancia a un rectángulo redondeado.
 */
function puntoDelBorde(w: number, h: number, radio: number, grosor: number, grados: number) {
  const mw = w / 2 - grosor / 2;
  const mh = h / 2 - grosor / 2;
  const r = Math.max(0, Math.min(radio - grosor / 2, mw, mh));
  const fuera = (x: number, y: number) => {
    const qx = Math.abs(x) - (mw - r);
    const qy = Math.abs(y) - (mh - r);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r > 0;
  };
  const rad = (grados * Math.PI) / 180;
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  let lo = 0;
  let hi = Math.hypot(w, h);
  for (let i = 0; i < 22; i++) {
    const m = (lo + hi) / 2;
    if (fuera(dx * m, dy * m)) hi = m;
    else lo = m;
  }
  return { x: w / 2 + dx * lo, y: h / 2 + dy * lo };
}

/** Recorrido del borde para interpolar: posiciones de la esquina de un círculo de `diametro`. */
function recorrido(w: number, h: number, radio: number, grosor: number, desfase: number, diametro: number) {
  const entrada: number[] = [];
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= MUESTRAS; i++) {
    const p = puntoDelBorde(w, h, radio, grosor, desfase * 360 + (i / MUESTRAS) * 360);
    entrada.push(i / MUESTRAS);
    xs.push(p.x - diametro / 2);
    ys.push(p.y - diametro / 2);
  }
  return { entrada, xs, ys };
}

/** Un círculo con degradado radial: de `color` en el centro a transparente. */
export function Resplandor({ id, diametro, color, opacidad }: { id: string; diametro: number; color: string; opacidad: number }) {
  return (
    <Svg width={diametro} height={diametro}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity={opacidad} />
          <Stop offset="0.45" stopColor={color} stopOpacity={opacidad * 0.35} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={diametro / 2} cy={diametro / 2} r={diametro / 2} fill={`url(#${id})`} />
    </Svg>
  );
}

/** Las secciones guardadas siguen montadas, pero su destello no debe seguir girando. */
export function useDestelloEnFoco() {
  const navegacion = useContext(NavigationContext);
  const [enFoco, setEnFoco] = useState(() => navegacion?.isFocused() ?? true);
  useEffect(() => {
    if (!navegacion) return;
    setEnFoco(navegacion.isFocused());
    const entrar = navegacion.addListener('focus', () => setEnFoco(true));
    const salir = navegacion.addListener('blur', () => setEnFoco(false));
    return () => { entrar(); salir(); };
  }, [navegacion]);
  // Detrás de un menú abierto la app está borrosa: la luz no se ve y, si
  // siguiera, obligaría a desenfocar la app entera en cada cuadro.
  const desenfocada = useAppDesenfocada();
  return enFoco && !desenfocada;
}

/**
 * El reloj de un destello: de 0 a 1 por vuelta, en bucle, con el driver
 * nativo. Se detiene sin foco o con la app borrosa detrás de un menú, y con
 * movimiento reducido queda quieto. Para que varios destellos vayan
 * sincronizados, quien los contiene crea uno y se lo pasa a todos en `reloj`.
 * Con `activo` en false no corre (el destello que recibe un reloj ajeno).
 */
export function useRelojDestello(duracion = 5200, activo = true): Animated.Value {
  const reducido = useReducirMovimiento();
  const enFoco = useDestelloEnFoco();
  const giro = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!activo) return;
    if (reducido) {
      giro.setValue(0);
      return;
    }
    if (!enFoco) return;
    giro.setValue(0);
    const vuelta = Animated.loop(
      Animated.timing(giro, { toValue: 1, duration: duracion, easing: Easing.linear, useNativeDriver: true, isInteraction: false }),
    );
    vuelta.start();
    return () => vuelta.stop();
  }, [activo, reducido, enFoco, duracion, giro]);
  return giro;
}

export function BordeDestello({
  radio,
  grosor = 1.5,
  duracion = 5200,
  desfase = 0,
  reloj,
  style,
  contenidoStyle,
  children,
}: Props) {
  const { c, modo } = useTheme();
  const id = `destello${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [caja, setCaja] = useState<{ w: number; h: number } | null>(null);
  const propio = useRelojDestello(duracion, !reloj);
  const giro = reloj ?? propio;

  const luz = useMemo(() => coloresLuz(c, modo), [c, modo]);
  // El cuadrado que gira cubre la caja entera en cualquier ángulo: su lado es
  // la diagonal de la caja.
  const lado = caja ? Math.ceil(Math.hypot(caja.w, caja.h)) + 2 : 0;
  const cunas = useMemo(() => (lado ? abanico(lado, luz.paleta) : []), [lado, luz]);
  const rotate = useMemo(() => giro.interpolate({
    inputRange: [0, 1],
    outputRange: [`${desfase * 360}deg`, `${desfase * 360 + 360}deg`],
  }), [giro, desfase]);
  const gradiente = useMemo(() => (
    <Svg width={lado} height={lado}>
      {cunas.map((cuna, i) => <Polygon key={i} points={cuna.puntos} fill={cuna.color} />)}
    </Svg>
  ), [lado, cunas]);

  // Halo y chispazo siguen a la cabeza por el borde.
  const viajes = useMemo(() => {
    if (!caja) return null;
    const mover = (diametro: number) => {
      const { entrada, xs, ys } = recorrido(caja.w, caja.h, radio, grosor, desfase, diametro);
      return [
        { translateX: giro.interpolate({ inputRange: entrada, outputRange: xs }) },
        { translateY: giro.interpolate({ inputRange: entrada, outputRange: ys }) },
      ];
    };
    return { halo: mover(HALO), chispa: mover(CHISPA) };
  }, [caja, radio, grosor, desfase, giro]);

  function medir(e: LayoutChangeEvent) {
    const { width, height } = e.nativeEvent.layout;
    if (!caja || Math.abs(caja.w - width) > 0.5 || Math.abs(caja.h - height) > 0.5) {
      setCaja({ w: width, h: height });
    }
  }

  return (
    <View style={style} onLayout={medir}>
      {viajes && (
        <Animated.View pointerEvents="none" style={[styles.luz, { width: HALO, height: HALO, transform: viajes.halo }]}>
          <Resplandor id={`${id}h`} diametro={HALO} color={luz.halo} opacidad={modo === 'noche' ? 0.55 : 0.5} />
        </Animated.View>
      )}
      <View style={[styles.caja, { borderRadius: radio, backgroundColor: c.border }]}>
        {caja && (
          <Animated.View
            pointerEvents="none"
            renderToHardwareTextureAndroid
            style={[
              styles.luz,
              { width: lado, height: lado, left: (caja.w - lado) / 2, top: (caja.h - lado) / 2, transform: [{ rotate }] },
            ]}>
            {gradiente}
          </Animated.View>
        )}
        <View
          style={[
            styles.contenido,
            { margin: grosor, borderRadius: Math.max(0, radio - grosor), backgroundColor: c.surface },
            contenidoStyle,
          ]}>
          {children}
        </View>
      </View>
      {viajes && (
        <Animated.View pointerEvents="none" style={[styles.luz, { width: CHISPA, height: CHISPA, transform: viajes.chispa }]}>
          <Resplandor id={`${id}c`} diametro={CHISPA} color={luz.chispa} opacidad={0.9} />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { flexGrow: 1, overflow: 'hidden' },
  luz: { position: 'absolute', left: 0, top: 0 },
  contenido: { flexGrow: 1 },
});
