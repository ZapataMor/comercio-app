/**
 * La foto de una tienda viaja de su tarjeta en Explorar a la cabecera de la
 * tienda, y regresa al volver (shared element entre dos pantallas).
 *
 * Son pantallas nativas distintas, así que la foto vuela en una capa por encima
 * de las dos (`CapaVueloPortada`, en App) mientras ellas se funden debajo. El
 * estado es uno solo para toda la app: la tarjeta (`useFotoFuera`) y la
 * cabecera (`usePortadaEnVuelo`) esconden la suya mientras la foto está en el aire.
 *
 * Si la foto aún no cargó o no se puede medir, la tienda abre como siempre.
 */
import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { radius } from '../theme';
import FotoViajera, { FotoOrigen, Rect, Ruta } from './FotoViajera';

/** Alto de la foto de la tienda que se ve debajo de la barra. */
export const ALTO_PORTADA = 210;
/** Lo que la hoja con los datos sube sobre la foto. */
export const HOJA_SOBRE_PORTADA = 24;

const DURACION_IDA = 360;
const DURACION_VUELTA = 300;
/** Al llegar, la capa se desvanece y aparece lo que va sobre la foto (la barra, «Cerrado»). */
const DURACION_RELEVO = 140;
/** Antes, un momento para que la foto de abajo se pinte. */
const ESPERA_RELEVO = 60;
/** Si medir o cargar la foto tarda más que esto, la tienda abre sin esperarla (ms). */
const ESPERA_FOTO = 300;
/** Si la tienda tarda más que esto en cerrarse, la foto regresa sin esperarla (ms). */
const ESPERA_CIERRE = 900;
/** Con menos que esto de la foto a la vista, no hay qué devolver. */
const MINIMO_A_LA_VISTA = 50;

/**
 * Dónde está la foto: esperando para salir, volando a la tienda, puesta en ella,
 * lista para regresar (la tienda se está cerrando), volando de regreso, o ya en su tarjeta mientras la capa se desvanece.
 */
type Fase = 'espera' | 'ida' | 'puesta' | 'salida' | 'vuelta' | 'fin';

type Vuelo = {
  id: number;
  uri: string;
  aspecto: number;
  ruta: Ruta;
  altoBarra: number;
  fase: Fase;
  abrir: (conVuelo: boolean) => void;
};

let vuelo: Vuelo | null = null;
/** Dónde está la capa en la ventana (null si no está montada). */
let marco: { x: number; y: number; ancho: number } | null = null;
let limite: ReturnType<typeof setTimeout> | undefined;
/** La foto llegó a la cabecera / la de la cabecera ya cargó. */
let llego = false;
let cargada = false;
const oyentes = new Set<() => void>();

function poner(nuevo: Vuelo | null) {
  vuelo = nuevo;
  oyentes.forEach(o => o());
}
const pasarA = (fase: Fase) => vuelo && poner({ ...vuelo, fase });

const suscribir = (oyente: () => void) => {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
};

type Salida = {
  id: number;
  uri?: string;
  foto: FotoOrigen;
  /** Alto de la barra de arriba (con la barra de estado), igual en las dos pantallas. */
  altoBarra: number;
  /** Abre la tienda; `conVuelo`: la foto ya va en camino. */
  abrir: (conVuelo: boolean) => void;
};

/** Despega la foto de la tarjeta y abre la tienda. */
export function volarPortada({ id, uri, foto, altoBarra, abrir }: Salida) {
  // Dos toques seguidos: el primero ya la está abriendo.
  if (vuelo?.fase === 'espera' && vuelo.id === id) return;
  clearTimeout(limite);
  const aspecto = foto.aspecto;
  if (!uri || !aspecto || !marco) {
    poner(null);
    abrir(false);
    return;
  }
  let vencido = false;
  limite = setTimeout(() => {
    vencido = true;
    if (vuelo?.fase === 'espera') poner(null);
    abrir(false);
  }, ESPERA_FOTO);
  foto.medir((r: Rect) => {
    if (vencido || !marco) return;
    const origen = { ...r, x: r.x - marco.x, y: r.y - marco.y };
    poner({
      id,
      uri,
      aspecto,
      altoBarra,
      abrir,
      fase: 'espera',
      ruta: {
        origen,
        destino: { x: 0, y: 0, ancho: marco.ancho, alto: ALTO_PORTADA + altoBarra },
        tapado: 0,
        // Lo que la barra de arriba le tapaba a la tarjeta no aparece de golpe.
        tapadoOrigen: Math.min(r.alto, Math.max(0, altoBarra - origen.y)),
        radios: { origen: [radius.lg, radius.lg], destino: [0, 0] },
      },
    });
  });
}

/** La capa ya tiene la foto pintada sobre la tarjeta. */
function despegar() {
  if (vuelo?.fase !== 'espera') return;
  clearTimeout(limite);
  llego = false;
  cargada = false;
  const { abrir } = vuelo;
  pasarA('ida');
  abrir(true);
}

function relevar() {
  if (vuelo?.fase === 'ida' && llego && cargada) pasarA('puesta');
}

/** La foto de la cabecera cargó (o se volvió a montar y toca esperarla). */
export function avisarPortada(id: number, lista: boolean) {
  if (vuelo?.id !== id) return;
  cargada = lista;
  relevar();
}

/**
 * El cliente vuelve a Explorar: la foto regresa a su tarjeta, si todavía se ve.
 * Sale volando cuando la tienda se desmonta, para ir a la par del fundido. true si va a volar.
 */
export function regresarPortada(id: number, desplazado: number): boolean {
  if (vuelo?.id !== id || (vuelo.fase !== 'puesta' && vuelo.fase !== 'ida')) return false;
  const tapado = Math.max(0, desplazado);
  const { destino } = vuelo.ruta;
  if (destino.alto - tapado - vuelo.altoBarra - HOJA_SOBRE_PORTADA < MINIMO_A_LA_VISTA) {
    poner(null);
    return false;
  }
  poner({ ...vuelo, ruta: { ...vuelo.ruta, tapado }, fase: 'salida' });
  return true;
}

/** La tienda se cerró: la foto regresa volando o, si no iba a hacerlo, la tarjeta la recupera. */
export function olvidarPortada(id: number) {
  if (vuelo?.id !== id) return;
  if (vuelo.fase === 'salida') pasarA('vuelta');
  else if (vuelo.fase === 'ida' || vuelo.fase === 'puesta') poner(null);
}

/** La foto de esa tarjeta está volando o en la tienda: en la tarjeta queda el puesto vacío. */
export function useFotoFuera(id: number): boolean {
  return useSyncExternalStore(suscribir, () => vuelo?.id === id && vuelo.fase !== 'espera' && vuelo.fase !== 'fin');
}

/** La foto de esa tienda va por el aire: su puesto en la cabecera está vacío. */
export function usePortadaEnVuelo(id: number): boolean {
  return useSyncExternalStore(suscribir, () => vuelo?.id === id && (vuelo.fase === 'salida' || vuelo.fase === 'vuelta' || (vuelo.fase === 'ida' && !llego)));
}

export function CapaVueloPortada() {
  const actual = useSyncExternalStore(suscribir, () => vuelo);
  const capa = useRef<View>(null);
  const avance = useSharedValue(0);
  const opacidad = useSharedValue(1);
  const fase = actual?.fase;
  const id = actual?.id;

  useEffect(() => () => {
    marco = null;
    poner(null);
  }, []);

  useEffect(() => {
    if (fase === 'espera') {
      avance.value = 0;
      opacidad.value = 1;
    } else if (fase === 'ida') {
      avance.value = withTiming(1, { duration: DURACION_IDA, easing: Easing.bezier(0.2, 0, 0, 1) });
      const llegada = setTimeout(() => {
        llego = true;
        // Avisa a la cabecera que ya puede mostrar la suya, debajo de esta.
        if (vuelo) poner({ ...vuelo });
        relevar();
      }, DURACION_IDA + 40);
      // Si la foto de la cabecera no carga, no se queda esperándola.
      const tope = setTimeout(() => {
        cargada = true;
        relevar();
      }, DURACION_IDA + 1500);
      return () => {
        clearTimeout(llegada);
        clearTimeout(tope);
      };
    } else if (fase === 'puesta') {
      const relevo = setTimeout(() => {
        opacidad.value = withTiming(0, { duration: DURACION_RELEVO });
      }, ESPERA_RELEVO);
      return () => clearTimeout(relevo);
    } else if (fase === 'salida') {
      opacidad.value = 1;
      const cierre = setTimeout(() => pasarA('vuelta'), ESPERA_CIERRE);
      return () => clearTimeout(cierre);
    } else if (fase === 'vuelta') {
      avance.value = withTiming(0, { duration: DURACION_VUELTA, easing: Easing.bezier(0.2, 0, 0, 1) });
      const fin = setTimeout(() => pasarA('fin'), DURACION_VUELTA + 40);
      return () => clearTimeout(fin);
    } else if (fase === 'fin') {
      const relevo = setTimeout(() => {
        opacidad.value = withTiming(0, { duration: DURACION_RELEVO });
      }, ESPERA_RELEVO);
      const fin = setTimeout(() => vuelo?.fase === 'fin' && poner(null), ESPERA_RELEVO + DURACION_RELEVO + 20);
      return () => {
        clearTimeout(relevo);
        clearTimeout(fin);
      };
    }
  }, [fase, id, avance, opacidad]);

  const estilo = useAnimatedStyle(() => ({ opacity: opacidad.value }));

  return (
    <View
      ref={capa}
      collapsable={false}
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={() => capa.current?.measureInWindow((x, y, ancho) => {
        marco = ancho > 0 ? { x, y, ancho } : null;
      })}>
      {actual && (
        // Fondo y foto se desvanecen juntos: por separado, la de abajo se oscurecía a la mitad.
        <Animated.View needsOffscreenAlphaCompositing style={[StyleSheet.absoluteFill, estilo]}>
          <FotoViajera
            key={`${actual.id}-${actual.uri}`}
            uri={actual.uri}
            ruta={actual.ruta}
            aspecto={actual.aspecto}
            opacidad={1}
            avance={avance}
            visible={actual.fase !== 'espera'}
            onLista={despegar}
          />
        </Animated.View>
      )}
    </View>
  );
}
