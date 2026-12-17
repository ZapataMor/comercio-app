/**
 * Animación "al carrito" de Vitrina.
 *
 * Cuando el cliente toca "Pedir", aparece el muñequito Vitrina con el
 * producto en las manos y lo lanza al carrito; el esfuerzo depende de lo
 * lejos que esté (ver `mascota/lanzamiento.ts`).
 *
 * Si el teléfono pide reducir el movimiento, queda la animación anterior:
 * un paquetito dorado nace en el botón,
 * "salta" con un pop y vuela en arco (parábola) hasta el botón flotante de
 * Carrito, girando y encogiéndose en el camino. Al aterrizar, el carrito
 * rebota y el contador late. Todo con `Animated` + native driver (60 fps),
 * sin dependencias nuevas.
 *
 * Piezas:
 *  - <FlyToCartProvider> envuelve la app y pinta el overlay de vuelos.
 *  - useFlyToCart().volar({x, y}, foto, opciones) lanza el producto desde
 *    esas coordenadas de PANTALLA (pageX/pageY del toque sirven directo); la
 *    foto (URL) es la que el muñequito lleva en las manos. Con
 *    `opciones.medirTarjeta` el muñequito aparece al lado de la tarjeta del
 *    producto y lo toma de su foto; `opciones.retraso` espera (p. ej. a que
 *    se cierre la ficha) antes de medir y lanzar; `opciones.cantidad` (las
 *    unidades que entraron) le pone un montoncito en las manos.
 *  - Mientras el muñequito está en pantalla, los «agregar» siguientes van al
 *    mismo: no aparece otro.
 *  - El botón de Carrito se registra como destino con registrarDestino()
 *    y recibe el aviso de aterrizaje con registrarAterrizaje() para rebotar.
 *    Con registrarTapas() sabe cuándo abrir las tapas de su «caja» (mientras
 *    el muñequito lanza) y cuándo cerrarlas (cuando el producto entró).
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AccessibilityInfo, Animated, Dimensions, Easing, LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { makeStyles, useTheme } from '../theme';
import Icon from './Icon';
import LanzamientoMascota, { Pedido } from './mascota/LanzamientoMascota';

export type Punto = { x: number; y: number };
/** Rectángulo en pantalla, como lo da measureInWindow. */
export type Rect = { x: number; y: number; w: number; h: number };
/** Mide la tarjeta del producto en pantalla y llama a `cb` con su rectángulo. */
export type MedirTarjeta = (cb: (r: Rect | null) => void) => void;
export type OpcionesVuelo = {
  /** Para que el muñequito aparezca al lado de la tarjeta del producto. */
  medirTarjeta?: MedirTarjeta;
  /** Espera (ms) antes de medir y lanzar, p. ej. mientras se cierra la ficha. */
  retraso?: number;
  /** Unidades que entraron al carrito (el muñequito lanza un montoncito). */
  cantidad?: number;
};

/** El muñequito en pantalla y los pedidos que le tocan. */
type Sesion = { id: number; pedidos: Pedido[]; hasta: Punto; ancho: number; alto: number };

type Vuelo = {
  id: number;
  desde: Punto;
  hasta: Punto;
  tarjeta: Rect | null;
  foto?: string;
  ancho: number;
  alto: number;
};

type FlyToCartApi = {
  /** Lanza el producto desde estas coordenadas de pantalla hacia el carrito. */
  volar: (desde: Punto, foto?: string, opciones?: OpcionesVuelo) => void;
  /** El botón Carrito registra aquí el CENTRO de su posición en pantalla. */
  registrarDestino: (p: Punto | null) => void;
  /** Callback que se dispara cuando un paquete aterriza (para rebotar). */
  registrarAterrizaje: (cb: (() => void) | null) => void;
  /** Callback para abrir (true) o cerrar (false) las tapas del carrito. */
  registrarTapas: (cb: ((abiertas: boolean) => void) | null) => void;
};

const noop = () => {};
const FlyToCartContext = createContext<FlyToCartApi>({
  volar: noop,
  registrarDestino: noop,
  registrarAterrizaje: noop,
  registrarTapas: noop,
});

/** Si measureInWindow no responde, se lanza igual (desde el toque). */
const ESPERA_MEDIDA = 160;

export const useFlyToCart = () => useContext(FlyToCartContext);

export function FlyToCartProvider({ children }: { children: React.ReactNode }) {
  const [vuelos, setVuelos] = useState<Vuelo[]>([]);
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const idRef = useRef(0);
  const destinoRef = useRef<Punto | null>(null);
  const aterrizajeRef = useRef<(() => void) | null>(null);
  const tapasRef = useRef<((abiertas: boolean) => void) | null>(null);
  // Lanzamientos con las tapas abiertas: se cierran cuando entra el último.
  const abiertasRef = useRef(0);
  // Origen del overlay en coordenadas de ventana (en Android puede no ser 0
  // por la barra de estado); se resta para alinear toque y overlay.
  const overlayRef = useRef<View>(null);
  const origenRef = useRef<Punto>({ x: 0, y: 0 });
  const tamanoRef = useRef(Dimensions.get('window'));
  const menosMovimiento = useMenosMovimiento();
  const menosRef = useRef(menosMovimiento);
  menosRef.current = menosMovimiento;

  const medirOverlay = useCallback((e?: LayoutChangeEvent) => {
    if (e) tamanoRef.current = { ...tamanoRef.current, ...e.nativeEvent.layout };
    overlayRef.current?.measureInWindow((x, y) => {
      if (Number.isFinite(x) && Number.isFinite(y)) {
        origenRef.current = { x, y };
      }
    });
  }, []);

  const volar = useCallback((desde: Punto, foto?: string, opciones?: OpcionesVuelo) => {
    const lanzar = (tarjeta: Rect | null) => {
      const hasta = destinoRef.current;
      if (!hasta) {
        // Sin botón de carrito visible: al menos avisamos el "aterrizaje"
        // para que cualquier contador visible reaccione.
        aterrizajeRef.current?.();
        return;
      }
      const o = origenRef.current;
      const id = ++idRef.current;
      const vuelo: Vuelo = {
        id,
        desde: { x: desde.x - o.x, y: desde.y - o.y },
        hasta: { x: hasta.x - o.x, y: hasta.y - o.y },
        tarjeta: tarjeta ? { ...tarjeta, x: tarjeta.x - o.x, y: tarjeta.y - o.y } : null,
        foto,
        ancho: tamanoRef.current.width,
        alto: tamanoRef.current.height,
      };
      if (menosRef.current) {
        setVuelos(prev => [...prev, vuelo]);
        return;
      }
      // Si el muñequito sigue en pantalla, el pedido es para él.
      const pedido: Pedido = {
        id,
        desde: vuelo.desde,
        tarjeta: vuelo.tarjeta,
        foto,
        cantidad: Math.max(1, Math.round(opciones?.cantidad ?? 1)),
      };
      setSesion(prev =>
        prev
          ? { ...prev, pedidos: [...prev.pedidos, pedido] }
          : { id, pedidos: [pedido], hasta: vuelo.hasta, ancho: vuelo.ancho, alto: vuelo.alto },
      );
    };
    const medir = () => {
      const medirTarjeta = opciones?.medirTarjeta;
      if (!medirTarjeta) {
        lanzar(null);
        return;
      }
      let listo = false;
      const respaldo = setTimeout(() => {
        listo = true;
        lanzar(null);
      }, ESPERA_MEDIDA);
      medirTarjeta(r => {
        if (listo) return;
        listo = true;
        clearTimeout(respaldo);
        lanzar(r && r.w > 0 && r.h > 0 ? r : null);
      });
    };
    if (opciones?.retraso) setTimeout(medir, opciones.retraso);
    else medir();
  }, []);

  const terminar = useCallback((id: number) => {
    aterrizajeRef.current?.();
    setVuelos(prev => prev.filter(v => v.id !== id));
  }, []);

  const aterriza = useCallback(() => aterrizajeRef.current?.(), []);
  // Se fue el muñequito: si llegó algo justo al irse, aparece otro con eso.
  const finSesion = useCallback(
    (ultimo: number) =>
      setSesion(prev => {
        const quedan = prev?.pedidos.filter(p => p.id > ultimo) ?? [];
        return prev && quedan.length ? { ...prev, id: quedan[0].id, pedidos: quedan } : null;
      }),
    [],
  );
  const abrirTapas = useCallback(() => {
    abiertasRef.current += 1;
    if (abiertasRef.current === 1) tapasRef.current?.(true);
  }, []);
  const cerrarTapas = useCallback(() => {
    abiertasRef.current = Math.max(0, abiertasRef.current - 1);
    if (abiertasRef.current === 0) tapasRef.current?.(false);
  }, []);

  const api = useMemo<FlyToCartApi>(
    () => ({
      volar,
      registrarDestino: p => {
        destinoRef.current = p;
      },
      registrarAterrizaje: cb => {
        aterrizajeRef.current = cb;
      },
      registrarTapas: cb => {
        tapasRef.current = cb;
      },
    }),
    [volar],
  );

  return (
    <FlyToCartContext.Provider value={api}>
      {children}
      <View
        ref={overlayRef}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        onLayout={medirOverlay}>
        {vuelos.map(v => (
          <Paquete key={v.id} vuelo={v} onFin={terminar} />
        ))}
        {sesion ? (
          <LanzamientoMascota
            key={sesion.id}
            pedidos={sesion.pedidos}
            hasta={sesion.hasta}
            ancho={sesion.ancho}
            alto={sesion.alto}
            onAterriza={aterriza}
            onAbreCarrito={abrirTapas}
            onCierraCarrito={cerrarTapas}
            onFin={finSesion}
          />
        ) : null}
      </View>
    </FlyToCartContext.Provider>
  );
}

/** ¿El teléfono pide reducir el movimiento? */
function useMenosMovimiento() {
  const [menos, setMenos] = useState(false);
  React.useEffect(() => {
    let vivo = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then(v => vivo && setMenos(v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setMenos);
    return () => {
      vivo = false;
      sub?.remove();
    };
  }, []);
  return menos;
}

// ---------------------------------------------------------------------------

const TAMANO = 36; // lado del paquetito (px)

/**
 * Puntos de una curva Bézier cuadrática entre `a` y `b` con un punto de
 * control elevado: es lo que dibuja el "salto" en arco del paquete.
 */
function arco(a: Punto, b: Punto, pasos: number) {
  const control = {
    x: a.x + (b.x - a.x) * 0.35,
    y: Math.min(a.y, b.y) - 150,
  };
  const xs: number[] = [];
  const ys: number[] = [];
  const entradas: number[] = [];
  for (let i = 0; i <= pasos; i++) {
    const t = i / pasos;
    const u = 1 - t;
    xs.push(u * u * a.x + 2 * u * t * control.x + t * t * b.x);
    ys.push(u * u * a.y + 2 * u * t * control.y + t * t * b.y);
    entradas.push(t);
  }
  return { xs, ys, entradas };
}

function Paquete({ vuelo, onFin }: { vuelo: Vuelo; onFin: (id: number) => void }) {
  // pop: nacimiento (0 → 1 con "overshoot"); p: progreso del vuelo (0 → 1).
  const { c } = useTheme();
  const styles = useStyles();
  const pop = useRef(new Animated.Value(0)).current;
  const p = useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    Animated.sequence([
      // 1) El paquete "nace" sobre el botón con un pop elástico.
      Animated.timing(pop, {
        toValue: 1,
        duration: 170,
        easing: Easing.out(Easing.back(2.2)),
        useNativeDriver: true,
      }),
      // 2) Vuela en arco hasta el carrito.
      Animated.timing(p, {
        toValue: 1,
        duration: 620,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }),
    ]).start(() => onFin(vuelo.id));
  }, [pop, p, onFin, vuelo.id]);

  const { xs, ys, entradas } = arco(vuelo.desde, vuelo.hasta, 12);
  const translateX = p.interpolate({ inputRange: entradas, outputRange: xs });
  const translateY = p.interpolate({ inputRange: entradas, outputRange: ys });
  // Se encoge mientras vuela, como si se alejara hacia el carrito.
  const escalaVuelo = p.interpolate({
    inputRange: [0, 0.65, 1],
    outputRange: [1, 0.75, 0.4],
  });
  // Giro tipo "paquete dando tumbos".
  const rotar = p.interpolate({
    inputRange: [0, 0.3, 0.6, 1],
    outputRange: ['0deg', '-16deg', '10deg', '24deg'],
  });
  // Se desvanece justo al llegar (el rebote del carrito toma el relevo).
  const opacidad = p.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] });

  return (
    <Animated.View
      style={[
        styles.paquete,
        {
          opacity: opacidad,
          transform: [
            { translateX },
            { translateY },
            { scale: Animated.multiply(pop, escalaVuelo) },
            { rotate: rotar },
          ],
        },
      ]}>
      <Icon name="caja" size={22} color={c.onAccent} strokeWidth={2} />
    </Animated.View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  paquete: {
    position: 'absolute',
    // Centrado sobre el punto (0,0): el translate lo lleva a su sitio.
    top: -TAMANO / 2,
    left: -TAMANO / 2,
    width: TAMANO,
    height: TAMANO,
    borderRadius: 11,
    backgroundColor: c.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.gold,
  },
}));
