/**
 * La foto de una tienda viaja de su tarjeta en Explorar (o en Buscar) a la
 * cabecera de la tienda, y regresa al volver (shared element entre dos pantallas).
 * También la de una propiedad: donde aquí dice «tienda», vale para su detalle.
 *
 * Son pantallas nativas distintas, así que la foto se releva entre dos copias
 * idénticas que se mueven con el mismo reloj (`avance`):
 *   1. `CapaVueloPortada` (en App), por encima de las dos pantallas, la lleva
 *      solo mientras una se funde con la otra.
 *   2. `EscenaTienda` (en la tienda) la sigue por detrás de la barra de arriba
 *      y de los detalles, que suben pegados a ella y la tapan con sus esquinas.
 * Al volver es al revés: los detalles bajan con la foto, la capa la recibe y
 * ellos siguen de largo hasta salir de la pantalla, descubriendo la lista (que
 * sigue puesta detrás: ver `listaDetras`). La tienda se cierra cuando ya salieron:
 * la animación de cierre de Android no sirve, a veces la pantalla se vacía antes.
 *
 * Si la foto aún no cargó, vuela la imagen por defecto. Solo si la tarjeta no se
 * puede medir, la tienda abre como siempre.
 */
import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import { ImageLoadEvent, Platform, StyleProp, StyleSheet, useWindowDimensions, View, ViewStyle } from 'react-native';
import Animated, { Easing, makeMutable, useAnimatedStyle, withDelay, withTiming } from 'react-native-reanimated';
import { radius, useTheme } from '../theme';
import FotoViajera, { FotoOrigen, IconoSinFoto, Rect, Ruta } from './FotoViajera';

/** Alto de la foto de la tienda que se ve debajo de la barra. */
export const ALTO_PORTADA = 210;
/** Lo que la hoja con los datos sube sobre la foto, y el radio de sus esquinas. */
export const HOJA_SOBRE_PORTADA = 24;
/** La imagen por defecto de una tienda sin foto: viaja igual que una de verdad. */
export const ICONO_TIENDA: IconoSinFoto = { nombre: 'tienda', tarjeta: 38, ficha: 48 };

const DURACION_IDA = 440;
const DURACION_VUELTA = 340;
/** Los detalles siempre suben al menos esto, aunque la tarjeta esté arriba. */
const SUBIDA_MINIMA = 80;
/** Lo que tarda la capa en cederle la foto a la tienda o a la tarjeta. */
const DURACION_RELEVO = 90;
/** Al volver, la foto sale de debajo de la barra antes de que la capa la reciba (ms). */
const ESPERA_CAPA = 90;
/** Los detalles siguen de largo desde aquí, cuando la foto ya va frenando (ms). */
const ESPERA_BAJADA = 150;
const DURACION_BAJADA = 380;
/** Lo que se le da a la foto para acomodarse antes de bajar (ms). */
const ESPERA_ACOMODO = 40;
/** El fundido entre las dos pantallas (150 ms) y un respiro. */
const FUNDIDO = 180;
/** Si medir tarda más que esto, abre sin vuelo; si lo que tarda es la foto, despega así (ms). */
const ESPERA_FOTO = 450;
/** Si un aviso (la tienda aparece, su foto cargó, se cerró) no llega, se sigue sin él (ms). */
const ESPERA_AVISO = 1200;
/** Con menos que esto de la foto a la vista, no hay qué devolver. */
const MINIMO_A_LA_VISTA = 50;

/**
 * espera: la capa carga la foto sobre la tarjeta · lista: la tienda se está abriendo ·
 * ida: suben la foto y los detalles, y la capa cede la suya apenas termina el fundido ·
 * puesta: la cabecera muestra la suya · quieta: la tienda está como siempre ·
 * salida: bajan la foto y los detalles · vuelta: la lleva la capa y la tienda se cierra ·
 * fin: está en su tarjeta y la capa se desvanece.
 */
type Fase = 'espera' | 'lista' | 'ida' | 'puesta' | 'quieta' | 'salida' | 'vuelta' | 'fin';

/** De quién es la foto: el id de la tienda, o `propiedad-<id>` (los números se repiten). */
export type ClavePortada = number | `propiedad-${number}`;

type Vuelo = {
  id: ClavePortada;
  uri?: string;
  icono?: IconoSinFoto;
  /** La foto que no había cargado al tocar: si la cabecera la carga, regresa esa. */
  pendiente?: string;
  aspecto: number;
  ruta: Ruta;
  altoBarra: number;
  /** Vuelve a medir la tarjeta (ver `remedir`). */
  medir?: FotoOrigen['medir'];
  /** Hasta dónde llega lo que tapa la lista por arriba. */
  tapaLista: number;
  fase: Fase;
  abrir: (conVuelo: boolean) => void;
  cerrar?: () => void;
};

/** 0: en la tarjeta; 1: en la tienda. Mueve las dos copias y los detalles. */
const avance = makeMutable(0);
/** Lo que se ve de la capa. */
const opacidad = makeMutable(1);
/** Lo que se ve de la barra de la tienda: al volver se va antes que los detalles. */
const opacidadBarra = makeMutable(1);

/** 0: los detalles van pegados a la foto; 1: ya salieron por debajo de la pantalla. */
const bajada = makeMutable(0);

/**
 * La tienda abre como pantalla transparente y Explorar queda puesta detrás. Solo en
 * Android: en iOS sería un modal y taparía lo que se abra desde la tienda; allá se funde.
 */
export const listaDetras = () => Platform.OS === 'android';

/** Lo que conviven las dos copias al volver (ms). En iOS la tienda se cierra apenas termina. */
const margenRelevo = () => (listaDetras() ? 120 : 50);

let vuelo: Vuelo | null = null;
/** Dónde está la capa en la ventana (null si no está montada). */
let marco: { x: number; y: number; ancho: number } | null = null;
let limite: ReturnType<typeof setTimeout> | undefined;
/** Lo que falta para pasar de una fase a otra. */
let apareciendo = false;
let copiaCargada = false;
let llego = false;
let cabeceraCargada = false;
let aspectoCabecera: number | undefined;
/** Relojes del vuelo en curso: al empezar otro (o el regreso) ya no valen. */
let relojesVuelo: ReturnType<typeof setTimeout>[] = [];
const programar = (ms: number, hacer: () => void) => relojesVuelo.push(setTimeout(hacer, ms));
function olvidarRelojes() {
  relojesVuelo.forEach(clearTimeout);
  relojesVuelo = [];
}
const oyentes = new Set<() => void>();

function poner(nuevo: Vuelo | null) {
  vuelo = nuevo;
  oyentes.forEach(o => o());
}
const pasarA = (fase: Fase) => vuelo && poner({ ...vuelo, fase });
/** La foto que no había cargado ya está en la cabecera: es la que vuelve a la tarjeta. */
function ponerPendiente() {
  if (vuelo?.fase !== 'quieta' || !vuelo.pendiente || !aspectoCabecera) return;
  poner({ ...vuelo, uri: vuelo.pendiente, aspecto: aspectoCabecera, pendiente: undefined });
}

const suscribir = (oyente: () => void) => {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
};

type Salida = {
  id: ClavePortada;
  uri?: string;
  /** Sin foto, o si aún no carga, vuela el recuadro con este ícono; si tampoco viene, abre sin vuelo. */
  icono?: IconoSinFoto;
  foto: FotoOrigen;
  /** Alto de la barra de arriba (con la barra de estado), igual en las dos pantallas. */
  altoBarra: number;
  /** Alto de la foto a la que llega, debajo de la barra. */
  alto?: number;
  /** Hasta dónde llega lo que tapa la lista por arriba, si no es esa barra (Buscar tiene su cabecera). */
  tapaLista?: number;
  /** Radio de las esquinas de la foto en su tarjeta. */
  radio?: number;
  /** La lista puede moverse con la tienda abierta (Buscar, al bajar el teclado): al volver se mide otra vez. */
  remedir?: boolean;
  /** Abre la tienda; `conVuelo`: la foto va con ella. */
  abrir: (conVuelo: boolean) => void;
};

/** De dónde sale la foto: lo que la barra le tapaba a la tarjeta no aparece de golpe. */
function origenDe(r: Rect, enMarco: { x: number; y: number }, tapaLista: number) {
  const origen = { ...r, x: r.x - enMarco.x, y: r.y - enMarco.y };
  return { origen, tapadoOrigen: Math.min(r.alto, Math.max(0, tapaLista - origen.y)) };
}

/** Toma la foto de la tarjeta y abre la tienda. */
export function volarPortada({
  id, uri, icono, foto, altoBarra, alto = ALTO_PORTADA, tapaLista = altoBarra, radio = radius.lg, remedir, abrir,
}: Salida) {
  // Dos toques seguidos: el primero ya la está abriendo.
  if ((vuelo?.fase === 'espera' || vuelo?.fase === 'lista') && vuelo.id === id) return;
  clearTimeout(limite);
  const conFoto = !!uri && !!foto.aspecto;
  const aspecto = conFoto ? foto.aspecto : icono ? 1 : null;
  if (!aspecto || !marco) {
    poner(null);
    abrir(false);
    return;
  }
  let vencido = false;
  limite = setTimeout(() => {
    vencido = true;
    // Ya se midió: con el teléfono ocupado también sale volando.
    if (vuelo?.fase === 'espera' && vuelo.id === id) return despegar();
    abrir(false);
  }, ESPERA_FOTO);
  foto.medir((r: Rect) => {
    if (vencido || !marco) return;
    avance.value = 0;
    poner({
      id,
      uri: conFoto ? uri : undefined,
      pendiente: conFoto ? undefined : uri,
      icono,
      aspecto,
      altoBarra,
      tapaLista,
      medir: remedir ? foto.medir : undefined,
      abrir,
      fase: 'espera',
      ruta: {
        ...origenDe(r, marco, tapaLista),
        destino: { x: 0, y: 0, ancho: marco.ancho, alto: alto + altoBarra },
        tapado: 0,
        radios: { origen: [radio, radio], destino: [0, 0] },
      },
    });
  });
}

/** La capa ya tiene la foto pintada sobre la tarjeta. */
function despegar() {
  if (vuelo?.fase !== 'espera') return;
  clearTimeout(limite);
  olvidarRelojes();
  opacidadBarra.value = 1;
  bajada.value = 0;
  apareciendo = copiaCargada = llego = cabeceraCargada = false;
  aspectoCabecera = undefined;
  const { abrir } = vuelo;
  pasarA('lista');
  abrir(true);
}

/** Pasa a lo que sigue cuando ya está todo lo que esa fase esperaba. */
function seguir() {
  if (vuelo?.fase === 'lista' && apareciendo && copiaCargada) {
    // De aquí en adelante todo corre en el hilo de la interfaz: la barra y las
    // esquinas de los detalles salen a tiempo aunque JavaScript esté ocupado.
    avance.value = withTiming(1, { duration: DURACION_IDA, easing: Easing.bezier(0.35, 0, 0.1, 1) });
    opacidad.value = withDelay(FUNDIDO, withTiming(0, { duration: DURACION_RELEVO }));
    pasarA('ida');
    programar(DURACION_IDA + 30, () => {
      llego = true;
      seguir();
    });
  }
  if (vuelo?.fase === 'ida' && llego && cabeceraCargada) pasarA('puesta');
}

/** La pantalla de la tienda empieza a aparecer: la foto y los detalles suben a la par. */
export function avisarTiendaAparece(id: ClavePortada) {
  if (vuelo?.id !== id) return;
  apareciendo = true;
  seguir();
}

/** Ancho entre alto de una foto recién cargada. */
export function aspectoDe(e: ImageLoadEvent): number | undefined {
  const { width, height } = e.nativeEvent?.source ?? {};
  return width && height ? width / height : undefined;
}

/** La foto de la cabecera ya cargó (con su `aspecto`), o no va a cargar. */
export function avisarPortada(id: ClavePortada, aspecto?: number) {
  if (vuelo?.id !== id) return;
  cabeceraCargada = true;
  if (aspecto) aspectoCabecera = aspecto;
  seguir();
  ponerPendiente();
}

/**
 * El cliente vuelve a Explorar: la foto y los detalles bajan, si la foto todavía
 * se ve. true si van a bajar; entonces `cerrar` se llama cuando toca cerrar la tienda.
 */
export function regresarPortada(id: ClavePortada, desplazado: number, cerrar: () => void): boolean {
  // Con `cerrar` ya puesto es un segundo «atrás»: se cierra sin más.
  if (vuelo?.id !== id || vuelo.cerrar || !['ida', 'puesta', 'quieta'].includes(vuelo.fase)) return false;
  const tapado = Math.max(0, desplazado);
  const { destino } = vuelo.ruta;
  if (destino.alto - tapado - vuelo.altoBarra - HOJA_SOBRE_PORTADA < MINIMO_A_LA_VISTA) {
    poner(null);
    return false;
  }
  olvidarRelojes();
  poner({ ...vuelo, ruta: { ...vuelo.ruta, tapado }, cerrar });
  // Primero se acomoda, aún escondida, a lo desplazado; si no, saltaba durante un cuadro.
  programar(ESPERA_ACOMODO, () => pasarA('salida'));
  vuelo?.medir?.(r => {
    // Si la medida llega tarde, regresa adonde estaba al tocarla.
    if (!marco || vuelo?.id !== id || !vuelo.cerrar || vuelo.fase === 'salida' || vuelo.fase === 'vuelta') return;
    poner({ ...vuelo, ruta: { ...vuelo.ruta, ...origenDe(r, marco, vuelo.tapaLista) } });
  });
  return true;
}

/** La tienda se cerró: si la foto no venía de regreso, la tarjeta la recupera ya. */
export function olvidarPortada(id: ClavePortada) {
  if (vuelo?.id !== id) return;
  if (vuelo.fase === 'salida' || vuelo.fase === 'vuelta') poner({ ...vuelo, cerrar: undefined, fase: 'vuelta' });
  else if (vuelo.fase !== 'espera' && vuelo.fase !== 'fin') poner(null);
}

/** La foto de esa tarjeta está volando o en la tienda: en la tarjeta queda el puesto vacío. */
export function useFotoFuera(id: ClavePortada): boolean {
  return useSyncExternalStore(suscribir, () => vuelo?.id === id && vuelo.fase !== 'espera' && vuelo.fase !== 'fin');
}

const FASES_SIN_CABECERA: Fase[] = ['lista', 'ida', 'salida', 'vuelta'];

/** La foto de la cabecera la pone `EscenaTienda`: la de la tienda se esconde. */
export function usePortadaEnVuelo(id: ClavePortada): boolean {
  return useSyncExternalStore(suscribir, () => vuelo?.id === id && FASES_SIN_CABECERA.includes(vuelo.fase));
}

/** La escena se está moviendo: la lista va sin fondo, para que la foto se vea detrás. */
export function useEscenaEnMovimiento(id: ClavePortada): boolean {
  return useSyncExternalStore(
    suscribir,
    () => vuelo?.id === id && (vuelo.fase === 'puesta' || FASES_SIN_CABECERA.includes(vuelo.fase)),
  );
}

/** La tienda se está cerrando y va sin fondo: detrás de los detalles se ve la lista. */
export function useTiendaCerrando(id: ClavePortada): boolean {
  return useSyncExternalStore(suscribir, () => listaDetras() && vuelo?.id === id && !!vuelo.cerrar);
}

/** Para la barra de la tienda: al volver se desvanece y no baja con los detalles. */
export function SeVaAlVolver({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const estilo = useAnimatedStyle(() => ({ opacity: opacidadBarra.value }));
  return <Animated.View pointerEvents="box-none" style={[style, estilo]}>{children}</Animated.View>;
}

/**
 * Lo que va dentro de la tienda: la foto por detrás y, encima, los detalles
 * (`children`), que suben pegados a su borde de abajo.
 */
export function EscenaTienda({ id, children }: { id: ClavePortada; children: React.ReactNode }) {
  const { c } = useTheme();
  const actual = useSyncExternalStore(suscribir, () => (vuelo?.id === id && vuelo.fase !== 'espera' && vuelo.fase !== 'fin' ? vuelo : null));
  const { height: altoVentana } = useWindowDimensions();
  const moviendose = useEscenaEnMovimiento(id);
  const fase = actual?.fase;

  const abriendose = fase === 'lista';
  const sinFoto = !!actual && !actual.uri;
  useEffect(() => {
    if (!abriendose) return;
    if (sinFoto) {
      copiaCargada = true;
      seguir();
    }
    programar(ESPERA_AVISO, () => {
      apareciendo = copiaCargada = true;
      seguir();
    });
  }, [abriendose, sinFoto]);

  const ruta = actual?.ruta;
  const hoja = ruta ? ruta.destino.alto - ruta.tapado - HOJA_SOBRE_PORTADA : 0;
  const subida = ruta ? Math.max(SUBIDA_MINIMA, ruta.origen.y + ruta.origen.alto - hoja) : 0;
  const resto = Math.max(0, altoVentana - hoja - subida);
  const estilo = useAnimatedStyle(() => ({
    transform: [{ translateY: moviendose ? (1 - avance.value) * subida + bajada.value * resto : 0 }],
  }));

  return (
    <>
      {actual && (
        <FotoViajera
          uri={actual.uri}
          icono={actual.icono}
          ruta={actual.ruta}
          aspecto={actual.aspecto}
          opacidad={1}
          avance={avance}
          visible={moviendose && fase !== 'vuelta'}
          onLista={() => {
            copiaCargada = true;
            seguir();
          }}
        />
      )}
      <Animated.View style={[styles.detalles, estilo]}>
        {/* El fondo de los detalles, que tapa la foto mientras la lista va sin el suyo. */}
        {actual && (
          <View
            pointerEvents="none"
            style={[styles.hoja, { top: hoja, backgroundColor: c.bg, opacity: moviendose ? 1 : 0 }]}
          />
        )}
        {children}
      </Animated.View>
    </>
  );
}

export function CapaVueloPortada() {
  const actual = useSyncExternalStore(suscribir, () => vuelo);
  const capa = useRef<View>(null);
  const fase = actual?.fase;
  const id = actual?.id;
  const cerrada = fase === 'vuelta' && !actual?.cerrar;
  const sinFoto = !!actual && !actual.uri;

  useEffect(() => () => {
    marco = null;
    olvidarRelojes();
    poner(null);
  }, []);

  useEffect(() => {
    const relojes: ReturnType<typeof setTimeout>[] = [];
    const en = (ms: number, hacer: () => void) => relojes.push(setTimeout(hacer, ms));
    if (fase === 'espera' || fase === 'lista') {
      opacidad.value = 1;
      // Un ícono no tiene nada que cargar.
      if (fase === 'espera' && sinFoto) en(16, despegar);
      // Si la tienda no llegó a abrirse, la foto no se queda en el aire.
      if (fase === 'lista') en(3000, () => poner(null));
    } else if (fase === 'puesta') {
      // Un momento para que la foto de la cabecera se pinte sobre la de atrás.
      en(250, () => {
        pasarA('quieta');
        ponerPendiente();
      });
    } else if (fase === 'salida') {
      opacidad.value = 0;
      opacidadBarra.value = withTiming(0, { duration: ESPERA_CAPA + 50 });
      llego = false;
      avance.value = withTiming(0, { duration: DURACION_VUELTA, easing: Easing.bezier(0.2, 0, 0, 1) });
      if (listaDetras()) {
        bajada.value = withDelay(
          ESPERA_BAJADA,
          withTiming(1, { duration: DURACION_BAJADA, easing: Easing.bezier(0.45, 0, 0.9, 0.75) }),
        );
      }
      programar(DURACION_VUELTA, () => {
        llego = true;
      });
      // La capa se ve unos cuadros antes de esconder la copia de la tienda: la foto no parpadea.
      opacidad.value = withDelay(ESPERA_CAPA, withTiming(1, { duration: 1 }));
      en(ESPERA_CAPA + margenRelevo(), () => pasarA('vuelta'));
    } else if (fase === 'fin') {
      opacidadBarra.value = 1;
      en(60, () => {
        opacidad.value = withTiming(0, { duration: DURACION_RELEVO });
      });
      en(60 + DURACION_RELEVO + 20, () => vuelo?.fase === 'fin' && poner(null));
    }
    return () => relojes.forEach(clearTimeout);
  }, [fase, id, sinFoto]);

  useEffect(() => {
    if (fase !== 'vuelta') return;
    opacidad.value = 1;
    if (!cerrada) {
      // Cuando los detalles ya salieron. En iOS, un cuadro después de quitar su foto:
      // si no, se veía doble mientras se funde.
      const espera = listaDetras() ? ESPERA_BAJADA + DURACION_BAJADA + 30 - ESPERA_CAPA - margenRelevo() : 16;
      const cierre = setTimeout(() => vuelo?.cerrar?.(), espera);
      const tope = setTimeout(() => pasarA('fin'), espera + ESPERA_AVISO);
      return () => {
        clearTimeout(cierre);
        clearTimeout(tope);
      };
    }
    const fin = setTimeout(() => pasarA('fin'), listaDetras() && llego ? 0 : llego ? FUNDIDO : Math.max(FUNDIDO, DURACION_VUELTA - ESPERA_CAPA));
    return () => clearTimeout(fin);
  }, [fase, cerrada]);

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
            icono={actual.icono}
            ruta={actual.ruta}
            aspecto={actual.aspecto}
            opacidad={1}
            avance={avance}
            visible={fase !== 'espera'}
            onLista={despegar}
          />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  detalles: { flex: 1 },
  hoja: {
    position: 'absolute',
    left: 0,
    right: 0,
    // Más allá del borde: cubre también la franja de la navegación del sistema.
    bottom: -120,
    borderTopLeftRadius: HOJA_SOBRE_PORTADA,
    borderTopRightRadius: HOJA_SOBRE_PORTADA,
  },
});
