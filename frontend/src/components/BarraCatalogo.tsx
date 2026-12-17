/**
 * Barra de Explorar: una píldora flotante abajo con hasta tres casillas, cada
 * una con su ícono y su nombre debajo:
 *  - Los catálogos principales, a un toque: Productos y Servicios.
 *  - «Más»: despliega hacia arriba los otros catálogos (Propiedades, Empleos,
 *    Transporte y Actividades). El que se elija toma el lugar de «Más», con su
 *    ícono, su nombre y una flechita: tocarlo de nuevo abre el menú para cambiar.
 * "Mi perfil" ya no va aquí: siempre está arriba a la derecha (HeaderPerfil).
 *
 * Solo salen los módulos que el administrador dejó encendidos en el panel web
 * (ver modulos.ts). Con tres o menos, todos van a un toque y no hay «Más»; con
 * uno solo, la barra no se muestra.
 *
 * La barra es de vidrio líquido (VidrioLiquido): desenfoca la lista que pasa
 * por detrás y tiene un filo de luz en el borde. El catálogo activo lleva una
 * LENTE, una píldora de vidrio teñida del acento. Al tocar otro catálogo la
 * lente viaja hasta él: mientras viaja se agranda (se sale un poco de la
 * barra), se vuelve transparente con un filo de luz más fuerte, y los íconos
 * que cruza se agrandan y se tiñen del acento, como vistos a través de una
 * lupa; al llegar vuelve a su tamaño con un pequeño rebote.
 *
 * Todo eso corre en el hilo nativo (useNativeDriver): la posición de la lente
 * (`posicion`, en casillas) y cuánto está viajando (`movimiento`, 0–1) mueven
 * escala y opacidad de cada ícono. Las capas animadas están siempre montadas
 * (quitar una opacidad o transform animado de una vista viva cierra la app).
 *
 * Mientras la lista se desplaza la barra se encoge y se aclara un poco, y al
 * quedarse quieta vuelve a como estaba: ver encogerAlDesplazar. Las listas
 * avisan con `useDesplazarCatalogo()`.
 *
 * Flota sobre el contenido (Explorar es bordeABorde en App.tsx): las listas
 * dejan abajo `espacioAbajo` para que lo último no quede tapado. Con el
 * teclado abierto (escribiendo en el buscador) se esconde.
 */
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { avisarDesplazamiento, encogida } from '../encogerAlDesplazar';
import { EstadoModulos, useModulos } from '../modulos';
import { SeccionCatalogo } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { Objetivo } from '../tutorial/Objetivo';
import Icon, { IconName } from './Icon';
import MenuDesplegable, { OpcionMenu } from './MenuDesplegable';
import VidrioLiquido, { FiloDeLuz, tonoVidrioApp } from './VidrioLiquido';

type Seccion = { valor: SeccionCatalogo; titulo: string; icono: IconName; detalle: string };

/** Todos los catálogos, en el orden de la barra, con una línea que dice qué hay en cada uno. */
export const SECCIONES: Seccion[] = [
  { valor: 'productos', titulo: 'Productos', icono: 'bolsa', detalle: 'Tiendas, comida y mercado' },
  { valor: 'servicios', titulo: 'Servicios', icono: 'herramientas', detalle: 'Barberías, talleres y más' },
  { valor: 'propiedades', titulo: 'Propiedades', icono: 'casa', detalle: 'Casas, alquileres y patios' },
  { valor: 'empleos', titulo: 'Empleos', icono: 'maletin', detalle: 'Ofertas de trabajo' },
  { valor: 'transporte', titulo: 'Transporte', icono: 'bus', detalle: 'Moto, taxi y acarreos' },
  { valor: 'actividades', titulo: 'Actividades', icono: 'correr', detalle: 'Trote, bici, baile y más' },
];

/** Casillas de la barra: con más catálogos encendidos, los dos primeros y «Más». */
const MAX_CASILLAS = 3;

/** Qué catálogos van a un toque y cuáles dentro de «Más», según los encendidos. */
export function seccionesBarra(modulos: EstadoModulos): { directas: Seccion[]; mas: Seccion[] } {
  const activas = SECCIONES.filter(s => modulos[s.valor]);
  if (activas.length <= MAX_CASILLAS) return { directas: activas, mas: [] };
  return { directas: activas.slice(0, MAX_CASILLAS - 1), mas: activas.slice(MAX_CASILLAS - 1) };
}

/** Alto de la barra y su distancia al borde de abajo (sobre el área segura). */
export const ALTO_BARRA_CATALOGO = 68;
export const MARGEN_BARRA_CATALOGO = 10;

/** Tamaño y opacidad de la barra encogida (al desplazarse) respecto de lo normal. */
const ESCALA_ENCOGIDA = 0.84;
const OPACIDAD_ENCOGIDA = 0.7;
/** Relleno lateral de la barra y ancho máximo y alto de la píldora. */
const RELLENO_BARRA = 6;
const ANCHO_PILDORA = 88;
const ALTO_PILDORA = 56;
/**
 * Sin desenfoque nativo: el BlurView redibuja toda la ventana en cada cuadro
 * y, en una pantalla que entra con la animación de la navegación (Explorar),
 * dejaba la pantalla de un color liso y los toques pasaban a la de abajo. El
 * vidrio se logra con el tinte esmerilado, el brillo y el filo de luz.
 */
const DESENFOQUE_BARRA = 0;
/** La lente mientras viaja: cuánto crece (ancho y alto) y cuánto agranda los íconos que cruza. */
const LENTE_VIAJE_ANCHO = 1.18;
const LENTE_VIAJE_ALTO = 1.3;
const AUMENTO_ICONO = 0.22;

/** Posición de la lente (en casillas) y cuánto está viajando (0 quieta, 1 viajando). */
type Lente = { posicion: Animated.Value; movimiento: Animated.Value };
const LenteContexto = createContext<Lente>({ posicion: new Animated.Value(0), movimiento: new Animated.Value(0) });

type Desplazamiento = { alDesplazar: () => void; espacioAbajo: number };
const DesplazamientoContexto = createContext<Desplazamiento>({ alDesplazar: avisarDesplazamiento, espacioAbajo: 0 });
export const ProveedorDesplazamiento = DesplazamientoContexto.Provider;

/** Para las listas de Explorar: su onScroll y el aire que dejan abajo. */
export function useDesplazarCatalogo() {
  return useContext(DesplazamientoContexto);
}

export default function BarraCatalogo({
  seccion,
  onCambiar,
  abajo,
}: {
  seccion: SeccionCatalogo;
  onCambiar: (seccion: SeccionCatalogo) => void;
  /** Distancia al borde de abajo de la pantalla. */
  abajo: number;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const teclado = useTecladoAbierto();
  const { directas, mas } = seccionesBarra(useModulos());
  const casillas = directas.length + (mas.length > 0 ? 1 : 0);
  const principal = directas.findIndex(s => s.valor === seccion);
  const enMas = mas.some(s => s.valor === seccion);
  const indice = principal >= 0 ? principal : enMas ? directas.length : 0;
  // Ancho de la barra (medido) y la lente: va de un ícono al otro.
  const [ancho, setAncho] = useState(0);
  const posicion = useRef(new Animated.Value(indice)).current;
  const movimiento = useRef(new Animated.Value(0)).current;
  const lente = useMemo(() => ({ posicion, movimiento }), [posicion, movimiento]);
  const indiceAnterior = useRef(indice);
  useEffect(() => {
    if (indiceAnterior.current === indice) return;
    indiceAnterior.current = indice;
    Animated.parallel([
      Animated.spring(posicion, { toValue: indice, speed: 13, bounciness: 6, useNativeDriver: true }),
      // Crece al salir, viaja grande y, al llegar, vuelve con un rebote.
      Animated.sequence([
        Animated.timing(movimiento, {
          toValue: 1,
          duration: 130,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(90),
        Animated.spring(movimiento, { toValue: 0, speed: 14, bounciness: 9, useNativeDriver: true }),
      ]),
    ]).start();
  }, [indice, posicion, movimiento]);
  // Con un solo catálogo encendido no hay a dónde cambiar.
  if (teclado || casillas < 2) return null;

  const casilla = (ancho - RELLENO_BARRA * 2) / casillas;
  // La píldora no pasa del ancho de su casilla (teléfonos angostos).
  const anchoPildora = Math.min(ANCHO_PILDORA, casilla);
  const xPildora = (i: number) => RELLENO_BARRA + i * casilla + (casilla - anchoPildora) / 2;
  const lugares = Array.from({ length: casillas }, (_, i) => i);
  const deslizar = posicion.interpolate({ inputRange: lugares, outputRange: lugares.map(xPildora) });

  const escala = encogida.interpolate({ inputRange: [0, 1], outputRange: [1, ESCALA_ENCOGIDA] });
  const opacidad = encogida.interpolate({ inputRange: [0, 1], outputRange: [1, OPACIDAD_ENCOGIDA] });
  // Encoge hacia abajo: el borde inferior se queda en su sitio.
  const bajar = encogida.interpolate({
    inputRange: [0, 1],
    outputRange: [0, (ALTO_BARRA_CATALOGO * (1 - ESCALA_ENCOGIDA)) / 2],
  });

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.zona,
        { bottom: abajo, opacity: opacidad, transform: [{ translateY: bajar }, { scale: escala }] },
      ]}>
      <LenteContexto.Provider value={lente}>
        <Objetivo
          id="catalogo.selector"
          style={styles.barra}
          accessibilityRole="tablist"
          onLayout={e => setAncho(e.nativeEvent.layout.width)}>
          {/* Las pestañas van dentro del vidrio (si quedaran encima, el
              desenfoque las capturaría y dejaría un halo detrás del texto). */}
          <VidrioLiquido
            radio={ALTO_BARRA_CATALOGO / 2}
            tono={tonoVidrioApp(c)}
            desenfoque={DESENFOQUE_BARRA}
            style={StyleSheet.absoluteFill}
            estiloInterior={styles.fila}>
            {directas.map((s, i) => {
              const activa = s.valor === seccion;
              return (
                <Pressable
                  key={s.valor}
                  style={styles.pestana}
                  accessibilityRole="tab"
                  accessibilityLabel={s.titulo}
                  accessibilityState={{ selected: activa }}
                  onPress={() => !activa && onCambiar(s.valor)}>
                  <MarcaPestana lugar={i} icono={s.icono} texto={s.titulo} />
                </Pressable>
              );
            })}
            {mas.length > 0 && (
              <Objetivo id="catalogo.mas" style={styles.casillaMenu}>
                <PestanaMas lugar={directas.length} secciones={mas} seccion={seccion} onCambiar={onCambiar} />
              </Objetivo>
            )}
          </VidrioLiquido>
          {/* La lente va encima del vidrio, fuera de él: así puede salirse
              un poco de la barra mientras viaja. */}
          {ancho > 0 && <LenteVidrio ancho={anchoPildora} x={deslizar} />}
        </Objetivo>
      </LenteContexto.Provider>
    </Animated.View>
  );
}

/**
 * La lente del catálogo activo. Quieta: píldora de vidrio teñida del acento.
 * Viajando: más grande, transparente, con sombra y el filo de luz encendido.
 */
function LenteVidrio({ ancho, x }: { ancho: number; x: Animated.AnimatedInterpolation<number> }) {
  const { c } = useTheme();
  const styles = useStyles();
  const { movimiento } = useContext(LenteContexto);
  const escalaX = movimiento.interpolate({ inputRange: [0, 1], outputRange: [1, LENTE_VIAJE_ANCHO] });
  const escalaY = movimiento.interpolate({ inputRange: [0, 1], outputRange: [1, LENTE_VIAJE_ALTO] });
  const viajando = movimiento.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  const quieta = movimiento.interpolate({ inputRange: [0, 1], outputRange: [1, 0], extrapolate: 'clamp' });
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.lente, { width: ancho, transform: [{ translateX: x }, { scaleX: escalaX }, { scaleY: escalaY }] }]}>
      <Animated.View style={[styles.capa, styles.lenteViaje, { opacity: viajando }]} />
      <Animated.View style={[styles.capa, styles.lenteQuieta, { opacity: quieta }]} />
      <FiloDeLuz ancho={ancho} alto={ALTO_PILDORA} radio={ALTO_PILDORA / 2} luz={c.vidrioReflejo} />
      <Animated.View style={[styles.capa, { opacity: viajando }]}>
        <FiloDeLuz ancho={ancho} alto={ALTO_PILDORA} radio={ALTO_PILDORA / 2} luz={c.vidrioLuz} grosor={1.6} />
      </Animated.View>
    </Animated.View>
  );
}

/**
 * Ícono y nombre de una casilla. Al pasar la lente por encima se agrandan y
 * se tiñen del acento: una copia teñida encima de cada uno aparece según qué
 * tan cerca está la lente (`lugar` es la casilla, contando desde 0).
 */
function MarcaPestana({
  lugar,
  icono,
  texto,
  flecha,
  fondo,
}: {
  lugar: number;
  icono: IconName;
  texto: string;
  /** La flechita de «Más» junto al ícono, con el menú abierto o cerrado. */
  flecha?: { abierto: boolean };
  /** Lo que va detrás (el fondo de «Más» con el menú abierto). */
  fondo?: React.ReactNode;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const { posicion, movimiento } = useContext(LenteContexto);
  const { cerca, escala } = useMemo(() => {
    const cercania = posicion.interpolate({
      inputRange: [lugar - 1, lugar, lugar + 1],
      outputRange: [0, 1, 0],
      extrapolate: 'clamp',
    });
    return {
      cerca: cercania,
      escala: Animated.add(1, Animated.multiply(Animated.multiply(cercania, movimiento), AUMENTO_ICONO)),
    };
  }, [posicion, movimiento, lugar]);
  return (
    <View style={styles.marca}>
      {fondo}
      <Animated.View style={[styles.marcaInterior, { transform: [{ scale: escala }] }]}>
        <View style={styles.icono}>
          <Icon name={icono} size={24} color={c.textStrong} strokeWidth={1.9} />
          {flecha && <FlechaMas abierto={flecha.abierto} color={c.textStrong} />}
          <Animated.View style={[styles.capa, { opacity: cerca }]}>
            <Icon name={icono} size={24} color={c.goldText} strokeWidth={2.4} />
            {flecha && <FlechaMas abierto={flecha.abierto} color={c.goldText} />}
          </Animated.View>
        </View>
        <View style={styles.nombreCaja}>
          <NombrePestana texto={texto} />
          <Animated.View style={[styles.capa, { opacity: cerca }]}>
            <NombrePestana texto={texto} activa />
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
}

/**
 * «Más»: despliega hacia arriba los otros catálogos, angosto como el de "Mi
 * perfil". Si el catálogo activo es uno de ellos, la casilla lo muestra (ícono
 * y nombre) con una flechita que avisa que desde ahí se cambia a otro.
 */
function PestanaMas({
  lugar,
  secciones,
  seccion,
  onCambiar,
}: {
  lugar: number;
  secciones: Seccion[];
  seccion: SeccionCatalogo;
  onCambiar: (s: SeccionCatalogo) => void;
}) {
  const styles = useStyles();
  const elegida = secciones.find(s => s.valor === seccion);
  return (
    <MenuDesplegable
      icono={elegida?.icono ?? 'cuadricula'}
      etiqueta="Más catálogos"
      haciaArriba
      estilo={styles.casillaMenu}
      renglones={elegir =>
        secciones.map(s => (
          <OpcionMenu
            key={s.valor}
            icono={s.icono}
            titulo={s.titulo}
            detalle={s.detalle}
            activa={s.valor === seccion}
            onPress={() => elegir(() => s.valor !== seccion && onCambiar(s.valor))}
          />
        ))
      }
      boton={(abierto, onPress) => <BotonMas lugar={lugar} elegida={elegida} abierto={abierto} onPress={onPress} />}
    />
  );
}

function BotonMas({
  lugar,
  elegida,
  abierto,
  onPress,
}: {
  lugar: number;
  elegida?: Seccion;
  abierto: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  return (
    <Pressable
      style={styles.pestana}
      accessibilityRole="button"
      accessibilityLabel={elegida ? `${elegida.titulo}. Más catálogos` : 'Más catálogos'}
      accessibilityState={{ selected: !!elegida, expanded: abierto }}
      onPress={onPress}>
      <MarcaPestana
        lugar={lugar}
        icono={elegida?.icono ?? 'cuadricula'}
        texto={elegida?.titulo ?? 'Más'}
        fondo={<FondoActivo visible={abierto} />}
        flecha={elegida ? { abierto } : undefined}
      />
    </Pressable>
  );
}

/** El menú sale hacia arriba: la flecha apunta arriba y, abierto, abajo. */
function FlechaMas({ abierto, color }: { abierto: boolean; color: string }) {
  const styles = useStyles();
  return (
    <View style={[styles.flecha, abierto ? styles.flechaAbajo : styles.flechaArriba]}>
      <Icon name="chevron" size={12} color={color} strokeWidth={2.6} />
    </View>
  );
}

/**
 * El nombre debajo del ícono, para quien no reconoce los íconos solos. Una
 * sola línea: en un teléfono angosto la letra se achica un poco antes de cortarse.
 */
function NombrePestana({ texto, activa }: { texto: string; activa?: boolean }) {
  const styles = useStyles();
  return (
    <Text
      style={[styles.nombre, activa && styles.nombreActivo]}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.72}
      maxFontSizeMultiplier={1.2}
      // Ya lo dice la pestaña (accessibilityLabel): no se lee dos veces.
      importantForAccessibility="no">
      {texto}
    </Text>
  );
}

/**
 * El fondo de «Más» con el menú abierto. Siempre está montado y solo se
 * muestra u oculta: si el fondo se le agrega a una vista que ya estaba en
 * pantalla, Android (RN 0.86) la dibuja sin las esquinas redondeadas.
 */
function FondoActivo({ visible }: { visible: boolean }) {
  const styles = useStyles();
  return <View pointerEvents="none" style={[styles.fondoActivo, { opacity: visible ? 1 : 0 }]} />;
}

function useTecladoAbierto() {
  const [abierto, setAbierto] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const subs = [
      Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setAbierto(true)),
      Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setAbierto(false)),
    ];
    return () => subs.forEach(sub => sub.remove());
  }, []);
  return abierto;
}

const useStyles = makeStyles(c => ({
  // Margen corto: cada nombre necesita su ancho en teléfonos angostos.
  zona: { position: 'absolute', left: 12, right: 12, alignItems: 'center' },
  barra: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    // Tres casillas: no se estira de borde a borde en pantallas anchas.
    maxWidth: 360,
    height: ALTO_BARRA_CATALOGO,
    paddingHorizontal: RELLENO_BARRA,
    borderRadius: radius.pill,
  },
  // Dentro del vidrio: las casillas en fila.
  fila: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: RELLENO_BARRA },
  pestana: { flex: 1, alignItems: 'center', justifyContent: 'center', height: '100%' },
  // La lente del catálogo activo: una sola, que se desliza (radio = mitad del alto).
  lente: {
    position: 'absolute',
    left: 0,
    top: (ALTO_BARRA_CATALOGO - ALTO_PILDORA) / 2,
    height: ALTO_PILDORA,
  },
  capa: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  lenteQuieta: {
    borderRadius: ALTO_PILDORA / 2,
    backgroundColor: c.vidrioLente,
    boxShadow: `inset 0px 1px 2px 0px ${c.vidrioReflejo}`,
  },
  lenteViaje: {
    borderRadius: ALTO_PILDORA / 2,
    backgroundColor: c.vidrioLenteViaje,
    boxShadow: `0px 10px 20px -8px ${c.vidrioSombra}, inset 0px 2px 3px 0px ${c.vidrioLuz}, inset 0px -2px 4px 0px ${c.vidrioReflejo}`,
  },
  // «Más»: la casilla que mide MenuDesplegable.
  casillaMenu: { flex: 1, height: '100%' },
  // El ícono (y su copia teñida encima). La flechita de «Más» va a su
  // derecha, sin correrlo del centro.
  icono: { width: 24, height: 24 },
  flecha: { position: 'absolute', top: 6, right: -14 },
  flechaArriba: { transform: [{ rotate: '-90deg' }] },
  flechaAbajo: { transform: [{ rotate: '90deg' }] },
  // Ícono y nombre, del ancho de la píldora (o de la casilla si es más angosta).
  marca: {
    width: '100%',
    maxWidth: ANCHO_PILDORA,
    height: ALTO_PILDORA,
    paddingHorizontal: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  marcaInterior: { width: '100%', alignItems: 'center', gap: 2 },
  nombreCaja: { alignSelf: 'stretch' },
  // Misma letra quieta o teñida: la copia teñida queda justo encima.
  nombre: { color: c.text, fontFamily: font.semibold, fontSize: 12, lineHeight: 15, textAlign: 'center' },
  nombreActivo: { color: c.goldText },
  // Radio exacto (la mitad del alto): con radius.pill (999) algunos
  // teléfonos dibujan la píldora con esquinas rectas.
  fondoActivo: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: ALTO_PILDORA / 2,
    backgroundColor: c.vidrioLente,
  },
}));
