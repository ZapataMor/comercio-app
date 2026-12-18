/**
 * Onda de agua que cruza toda la pantalla al confirmar algo importante (el
 * pedido, en Confirmar pedido).
 *
 * Se toma una «foto» de la app (topbar incluida) y se dibuja encima con un
 * shader de Skia: una onda con los colores de la marca sale del botón y sube
 * por la pantalla; a su paso el fondo se refracta, se desenfoca y se abre la
 * pantalla nueva que queda debajo. Mientras pasa, los bordes de la pantalla se
 * recogen y ondulan como agua con un brillo iridiscente.
 *
 *   prepararOnda()              // al tocar el botón: toma la foto
 *   lanzarOnda({ origen, contenido })  // al confirmarse: la onda y lo nuevo
 *   descartarOnda()             // si al final no hubo nada que celebrar
 *
 * La foto se toma antes de tiempo porque, cuando llega la confirmación, la
 * pantalla de atrás ya cambió (el carrito se vacía). El lienzo queda montado e
 * invisible desde que existe la foto: así aparece en el mismo cuadro en que se
 * lanza la onda, sin un parpadeo de la pantalla vacía.
 *
 * Para que ande fluida en teléfonos de gama baja:
 * - El reloj corre en el hilo de la interfaz (Reanimated): ni React ni el hilo
 *   de JavaScript intervienen cuadro a cuadro, aunque estén ocupados.
 * - El desenfoque sale de una copia chica y ya desenfocada de la foto, hecha una
 *   sola vez: cada píxel lee la foto 1 a 4 veces (antes, hasta 24).
 * - Lo que pesa (abrir la pantalla nueva de atrás) espera a que pase la onda:
 *   `trasLaOnda`.
 */
import {
  Canvas,
  Fill,
  ImageShader,
  makeImageFromView,
  Shader,
  Skia,
  SkImage,
  TileMode,
} from '@shopify/react-native-skia';
import React, { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, BackHandler, Easing, StyleSheet, View } from 'react-native';
import { cancelAnimation, Easing as Curva, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { marca } from './Logo';
import { useTheme } from '../theme';

/** Lo que dura la onda de abajo arriba (ms). */
const DURACION = 1700;
/** La copia desenfocada mide esta fracción de la foto (y se agranda al dibujarla). */
const ESCALA_SUAVE = 1 / 6;

const SKSL = `
uniform shader imagen;
uniform shader suave;
uniform float2 tam;
uniform float2 origen;
uniform float t;
uniform float alcance;
uniform float3 c1;
uniform float3 c2;
uniform float3 c3;
uniform float3 fondo;
uniform float noche;

const float PI = 3.14159265;

// Color iridiscente que recorre los tres colores de la marca.
float3 iris(float h) {
  h = fract(h) * 3.0;
  if (h < 1.0) return mix(c1, c2, smoothstep(0.0, 1.0, h));
  if (h < 2.0) return mix(c2, c3, smoothstep(1.0, 2.0, h));
  return mix(c3, c1, smoothstep(2.0, 3.0, h));
}

float sdCaja(float2 p, float2 b, float r) {
  float2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float azar(float2 p) {
  return fract(sin(dot(p, float2(12.9898, 78.233))) * 43758.5453);
}

half4 main(float2 p) {
  // Envolvente: sube rápido y se apaga al final de la onda.
  float env = smoothstep(0.0, 0.18, t) * (1.0 - smoothstep(0.6, 1.0, t));
  float2 centro = tam * 0.5;

  // Bordes de agua: la pantalla se recoge en una tarjeta de bordes ondulantes.
  float margen = 16.0 * env;
  float radio = 8.0 + 30.0 * env;
  float ola = sin(p.y * 0.030 + t * 15.0) * 5.0 + sin(p.x * 0.045 - t * 11.0) * 4.0
            + sin((p.x + p.y) * 0.018 + t * 7.0) * 3.0;
  float borde = sdCaja(p - centro, centro - margen, radio) + ola * env;

  // Frente de la onda: un círculo que crece desde el botón, no del todo redondo.
  float2 d = p - origen;
  float dist = length(d);
  float2 dir = dist > 0.001 ? d / dist : float2(0.0, -1.0);
  float ang = atan(d.y, d.x);
  // Arranca con impulso y cruza parejo hasta arriba (no se gasta al principio).
  float e = mix(1.0 - (1.0 - t) * (1.0 - t), 0.5 - 0.5 * cos(PI * t), 0.6);
  float ancho = 80.0 + 70.0 * t;
  float x = (dist - e * alcance) / ancho
          + 0.22 * sin(ang * 5.0 + t * 9.0) * smoothstep(0.0, 0.25, t)
          + 0.12 * sin(ang * 9.0 - t * 13.0);
  float anillo = exp(-x * x * 2.6);
  float detras = max(-x, 0.0);
  float visible = exp(-detras * 1.15);
  if (visible < 0.015 && borde < -14.0) return half4(0.0);

  // Refracción: el anillo empuja como una lente y detrás quedan ondas que se apagan.
  float ondas = sin(dist * 0.085 - t * 30.0) * exp(-detras * 0.8) * step(x, 0.0);
  float2 desp = dir * (anillo * 38.0 + ondas * 8.0);
  // Cerca del borde el agua tira del contenido hacia adentro.
  desp += normalize(centro - p + 0.001) * exp(-abs(borde) / 18.0) * 10.0 * env;
  // La pantalla se encoge un poco, como una tarjeta que flota.
  float2 q = centro + (p - centro) * (1.0 + 0.05 * env) - desp;

  // Desenfoque: se mezcla la foto con su copia desenfocada (ya lista, barata).
  float mezcla = clamp((anillo * 9.0 + (1.0 - visible) * 18.0) / 14.0, 0.0, 1.0);
  float3 col = float3(0.0);
  if (mezcla < 0.98) {
    if (anillo > 0.03) {
      // En el anillo los canales se separan un poco (aberración, como un prisma).
      float2 ca = dir * (anillo * 7.0 + 1.5 * env);
      col = float3(imagen.eval(q + ca).r, imagen.eval(q).g, imagen.eval(q - ca).b);
    } else {
      col = imagen.eval(q).rgb;
    }
  }
  if (mezcla >= 0.98) col = suave.eval(q).rgb;
  else if (mezcla > 0.02) col = mix(col, suave.eval(q).rgb, mezcla);

  // Brillo de la onda con los colores de la marca, y chispas sueltas.
  float3 tinte = iris(ang / (2.0 * PI) + x * 0.12 + t * 0.35);
  col = mix(col, tinte, anillo * 0.45 + (1.0 - visible) * visible * 0.5);
  col += tinte * anillo * (0.18 + 0.25 * noche);
  float chispa = step(0.996, azar(floor(p / 3.0))) * anillo;
  col += float3(chispa);

  // Por fuera de la tarjeta: el fondo, con un filo de luz iridiscente.
  float filo = exp(-abs(borde) / 5.0) * env;
  float largo = (p.x + p.y) / (tam.x + tam.y);
  float3 luz = iris(largo * 1.5 - t * 0.8);
  float dentro = 1.0 - smoothstep(-0.75, 0.75, borde);
  float3 rgb = mix(fondo, col, dentro) + luz * filo * (0.7 + 0.3 * noche);
  float alfa = visible;
  return half4(half3(rgb * alfa), half(alfa));
}
`;

const efecto = Skia.RuntimeEffect.Make(SKSL);

type Punto = { x: number; y: number };
type Lanzamiento = {
  /** Centro del botón en la ventana; sin él, la onda sale de abajo al centro. */
  origen?: Punto | null;
  /** Lo que queda debajo cuando pasa la onda; se quita con `useCerrarOnda()`. */
  contenido: React.ReactNode;
  /**
   * Cuando la onda ya pasó (o enseguida, si no hay onda): para lo pesado que
   * debe quedar listo detrás, como abrir otra pantalla. Corre una sola vez.
   */
  trasLaOnda?: () => void;
  soloBoton?: boolean;
  /** Al quitarse la capa. */
  alCerrar?: () => void;
};

type Activa = Lanzamiento & { n: number };

type Estado = {
  foto: SkImage | null;
  /** La foto en chico y desenfocada. */
  suave: SkImage | null;
  activa: Activa | null;
};

let estado: Estado = { foto: null, suave: null, activa: null };
const oyentes = new Set<() => void>();
let raiz: React.RefObject<View | null> | null = null;
let fotoPendiente = 0;
let lanzamientos = 0;
let ultimaAvisada = 0;

function cambiar(nuevo: Partial<Estado>) {
  for (const clave of ['foto', 'suave'] as const) {
    const vieja = estado[clave];
    // Se libera después: el lienzo pudo dibujar con ella el último cuadro.
    if (nuevo[clave] !== undefined && vieja && vieja !== nuevo[clave]) setTimeout(() => vieja.dispose(), 1000);
  }
  estado = { ...estado, ...nuevo };
  oyentes.forEach(o => o());
}

function avisarTrasLaOnda(activa: Activa) {
  if (ultimaAvisada >= activa.n) return;
  ultimaAvisada = activa.n;
  activa.trasLaOnda?.();
}

/** Copia chica y desenfocada de la foto, hecha una vez con la CPU. */
function suavizar(foto: SkImage): SkImage | null {
  try {
    const w = Math.max(1, Math.round(foto.width() * ESCALA_SUAVE));
    const h = Math.max(1, Math.round(foto.height() * ESCALA_SUAVE));
    const superficie = Skia.Surface.Make(w, h);
    if (!superficie) return null;
    const pintura = Skia.Paint();
    pintura.setImageFilter(Skia.ImageFilter.MakeBlur(2.5, 2.5, TileMode.Clamp, null));
    superficie.getCanvas().drawImageRect(
      foto,
      Skia.XYWHRect(0, 0, foto.width(), foto.height()),
      Skia.XYWHRect(0, 0, w, h),
      pintura,
    );
    superficie.flush();
    const suave = superficie.makeImageSnapshot();
    superficie.dispose();
    return suave;
  } catch {
    return null;
  }
}

/** Toma la foto de la app para la próxima onda (reemplaza la anterior). */
export async function prepararOnda() {
  if (!raiz?.current || !efecto || estado.activa) return;
  const n = ++fotoPendiente;
  try {
    const foto = await makeImageFromView(raiz as React.RefObject<View>);
    if (!foto) return;
    if (n !== fotoPendiente || estado.activa) {
      foto.dispose();
      return;
    }
    cambiar({ foto, suave: suavizar(foto) });
  } catch {
    // Sin foto no hay onda: lo nuevo aparece con un fundido.
  }
}

/** Olvida la foto: lo que se iba a confirmar no salió. */
export function descartarOnda() {
  if (estado.activa) return;
  fotoPendiente++;
  cambiar({ foto: null, suave: null });
}

/** Lanza la onda sobre la foto ya tomada y deja `contenido` debajo. */
export function lanzarOnda(l: Lanzamiento) {
  fotoPendiente++;
  const activa = { ...l, n: ++lanzamientos };
  cambiar({ activa });
  // Sin la capa montada no hay onda que esperar.
  if (!raiz?.current) avisarTrasLaOnda(activa);
}

/** Si la capa de la onda está a la vista (para no repetir el aviso del pedido). */
export function ondaVisible() {
  return estado.activa != null;
}

/** Lo mismo, como hook: lo que no debe salir encima (los tutoriales) espera. */
export function useOndaVisible() {
  return useSyncExternalStore(suscribir, ondaVisible);
}

const CerrarOnda = createContext<() => void>(() => {});

/** Quita la capa de la onda (desde lo que quedó debajo de ella). */
export const useCerrarOnda = () => useContext(CerrarOnda);

function suscribir(o: () => void) {
  oyentes.add(o);
  return () => oyentes.delete(o);
}

/**
 * Raíz de la app que puede fotografiarse para la onda; la capa va encima de
 * todo lo que envuelve.
 */
export function CapaOndaAgua({ children }: { children: React.ReactNode }) {
  const ref = useRef<View>(null);
  const actual = useSyncExternalStore(suscribir, () => estado);
  const [tam, setTam] = useState({ w: 0, h: 0 });

  useEffect(() => {
    raiz = ref;
    return () => {
      if (raiz === ref) raiz = null;
    };
  }, []);

  return (
    <View style={estilos.raiz}>
      <View ref={ref} collapsable={false} style={estilos.raiz} onLayout={e => setTam({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {children}
      </View>
      {(actual.foto || actual.activa) && tam.w > 0 && (
        // Sin key: la capa que espera invisible es la misma que se enciende.
        <Capa foto={actual.foto} suave={actual.suave} activa={actual.activa} w={tam.w} h={tam.h} />
      )}
    </View>
  );
}

type PropsCapa = { foto: SkImage | null; suave: SkImage | null; activa: Activa | null; w: number; h: number };

function Capa({ foto, suave, activa, w, h }: PropsCapa) {
  const { c, modo } = useTheme();
  // Avance de la onda (0 a 1), en el hilo de la interfaz.
  const progreso = useSharedValue(0);
  const [terminadaN, setTerminadaN] = useState(0);
  const terminada = !foto || (!!activa && terminadaN === activa.n);

  useEffect(() => {
    if (!activa || !foto) return;
    const n = activa.n;
    progreso.value = 0;
    progreso.value = withTiming(1, { duration: DURACION, easing: Curva.linear }, fin => {
      if (fin) scheduleOnRN(setTerminadaN, n);
    });
    return () => cancelAnimation(progreso);
  }, [activa, foto, progreso]);

  // Ya pasó la onda: se abre lo de atrás y la foto sobra.
  useEffect(() => {
    if (!activa || !terminada) return;
    avisarTrasLaOnda(activa);
    if (estado.foto || estado.suave) cambiar({ foto: null, suave: null });
  }, [activa, terminada]);

  // Al cerrar, lo de encima se desvanece y deja ver la pantalla de atrás.
  const salida = useRef(new Animated.Value(1)).current;
  const cerrando = useRef(false);
  const cerrar = React.useCallback(() => {
    if (cerrando.current || !activa || estado.activa?.n !== activa.n) return;
    cerrando.current = true;
    // Si se cierra antes de que pase la onda, lo de atrás se abre ya.
    avisarTrasLaOnda(activa);
    Animated.timing(salida, { toValue: 0, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => {
      cambiar({ activa: null, foto: null, suave: null });
      activa.alCerrar?.();
    });
  }, [activa, salida]);

  useEffect(() => {
    if (!activa) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!activa.soloBoton) cerrar();
      return true;
    });
    return () => sub.remove();
  }, [activa, cerrar]);

  const origen = activa?.origen ?? { x: w / 2, y: h - 40 };
  // Distancia a la esquina más lejana, más lo que tarda en apagarse detrás del frente.
  const alcance = Math.max(
    Math.hypot(origen.x, origen.y),
    Math.hypot(w - origen.x, origen.y),
    Math.hypot(origen.x, h - origen.y),
    Math.hypot(w - origen.x, h - origen.y),
  ) + 150 * 3.4;
  const noche = modo === 'noche';
  const [c1, c2, c3] = (noche
    ? [marca.terracota, marca.sol, '#B9C6F5']
    : [marca.sol, marca.terracota, '#4A54B0']).map(rgb);
  const fondo = rgb(noche ? '#0E1129' : '#E9E1D3');
  const tam = [w, h];
  const centro = [origen.x, origen.y];
  // Lo único que cambia cuadro a cuadro es `t`, y se lee en el hilo de la interfaz.
  const uniforms = useDerivedValue(() => ({
    tam,
    origen: centro,
    t: progreso.value,
    alcance,
    c1,
    c2,
    c3,
    fondo,
    noche: noche ? 1 : 0,
  }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={activa ? 'auto' : 'none'}>
      {activa && (
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, opacity: salida }]}>
          <CerrarOnda.Provider value={cerrar}>{activa.contenido}</CerrarOnda.Provider>
        </Animated.View>
      )}
      {foto && efecto && !terminada && (
        <Canvas style={[StyleSheet.absoluteFill, activa ? estilos.visible : estilos.oculta]} pointerEvents="none">
          <Fill>
            <Shader source={efecto} uniforms={uniforms}>
              <ImageShader image={foto} fit="fill" rect={{ x: 0, y: 0, width: w, height: h }} />
              <ImageShader image={suave ?? foto} fit="fill" rect={{ x: 0, y: 0, width: w, height: h }} />
            </Shader>
          </Fill>
        </Canvas>
      )}
    </View>
  );
}

function rgb(hex: string): [number, number, number] {
  const canal = (i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
  return [canal(0), canal(1), canal(2)];
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  // Montada y casi invisible mientras espera: con opacidad 0 Android no la
  // dibuja y al encenderse queda un cuadro vacío.
  oculta: { opacity: 0.01 },
  visible: { opacity: 1 },
});
