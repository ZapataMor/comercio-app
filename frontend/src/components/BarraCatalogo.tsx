/**
 * Barra de Explorar: una píldora de vidrio líquido abajo con tres catálogos a
 * un toque (ícono y nombre) y, a su lado y al mismo nivel, un botón redondo
 * «+». Al tocar el «+» la píldora se transforma en un panel con TODOS los
 * catálogos (Productos, Servicios, Propiedades, Empleos, Transporte y
 * Actividades) en una rejilla de tres columnas, y el «+» gira hasta volverse
 * «×». Elegir uno, tocar el «×», tocar afuera o el botón atrás lo cierra.
 *
 * En la píldora van los dos primeros catálogos y el tercero; si se elige uno
 * de los que no están, ocupa el tercer lugar (así la lente siempre lo marca).
 *
 * Solo salen los módulos que el administrador dejó encendidos (modulos.ts):
 * con tres o menos van todos en la píldora y no hay «+»; con uno solo, la
 * barra no se muestra.
 *
 * El vidrio (VidrioNativo, Android 13+) dibuja la lista que pasa por detrás
 * como vista a través de un vidrio con agua: curvada en el borde, apenas
 * desenfocada, con su filo de luz y su sombra. La forma de la píldora que
 * crece hasta el panel la anima la vista nativa con un resorte (ω 19,
 * ζ 0,72); el contenido usa el mismo resorte aquí (RESORTE): la píldora se
 * achica y se desvanece al empezar, y la rejilla aparece cuando el panel ya
 * casi tiene su tamaño. Donde no hay vidrio nativo (iOS, Android viejo) va el
 * vidrio esmerilado (VidrioLiquido) y la píldora y el panel se funden.
 *
 * El catálogo activo lleva una LENTE, una gota de vidrio teñida del acento.
 * Al tocar otro catálogo la lente viaja hasta él: mientras viaja se agranda,
 * y los íconos que cruza se agrandan y se tiñen del acento, como vistos a
 * través de una lupa; al llegar vuelve a su tamaño con un pequeño rebote.
 *
 * Todo corre en el hilo nativo (useNativeDriver) y las capas animadas están
 * siempre montadas (quitar una opacidad o transform animado de una vista viva
 * cierra la app). Mientras la lista se desplaza la barra se encoge y se aclara
 * un poco (encogerAlDesplazar); las listas avisan con `useDesplazarCatalogo()`.
 *
 * Flota sobre el contenido (Explorar es bordeABorde en App.tsx): las listas
 * dejan abajo `espacioAbajo` para que lo último no quede tapado. Con el
 * teclado abierto (escribiendo en el buscador) se esconde.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { avisarDesplazamiento, encogida } from '../encogerAlDesplazar';
import { EstadoModulos, useModulos } from '../modulos';
import { SeccionCatalogo } from '../navTypes';
import { aperturaPanel, avisarPanelCatalogos } from '../panelCatalogos';
import { Colores, font, makeStyles, useTheme } from '../theme';
import { Objetivo } from '../tutorial/Objetivo';
import Icon, { IconName } from './Icon';
import VidrioLiquido, { FiloDeLuz, tonoVidrioApp } from './VidrioLiquido';
import VidrioNativo, { coloresVidrio, DESENFOQUE, MARGEN_SOMBRA, vidrioNativoDisponible } from './VidrioNativo';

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

/** Catálogos a la vista en la píldora; el resto, en el panel del «+». */
const MAX_CASILLAS = 3;

/**
 * Qué catálogos van en la píldora (`visibles`) y cuáles solo en el panel
 * (`ocultas`), según los encendidos. `tercera` es el que ocupa el tercer
 * lugar (el último elegido de los que no caben).
 */
export function seccionesBarra(
  modulos: EstadoModulos,
  tercera?: SeccionCatalogo | null,
): { todas: Seccion[]; visibles: Seccion[]; ocultas: Seccion[] } {
  const todas = SECCIONES.filter(s => modulos[s.valor]);
  if (todas.length <= MAX_CASILLAS) return { todas, visibles: todas, ocultas: [] };
  const fijas = todas.slice(0, MAX_CASILLAS - 1);
  const resto = todas.slice(MAX_CASILLAS - 1);
  const elegida = resto.find(s => s.valor === tercera) ?? resto[0];
  return { todas, visibles: [...fijas, elegida], ocultas: resto.filter(s => s !== elegida) };
}

/** Alto de la barra y su distancia al borde de abajo (sobre el área segura). */
export const ALTO_BARRA_CATALOGO = 68;
export const MARGEN_BARRA_CATALOGO = 10;
/** nativeID de lo que va detrás de la barra (la lista de Explorar): lo que se ve por el vidrio. */
export const FONDO_VIDRIO_EXPLORAR = 'fondoVidrioExplorar';

/** Tamaño y opacidad de la barra encogida (al desplazarse) respecto de lo normal. */
const ESCALA_ENCOGIDA = 0.84;
const OPACIDAD_ENCOGIDA = 0.7;
/** Relleno lateral de la píldora y ancho y alto de la lente. */
const RELLENO_BARRA = 6;
const ANCHO_PILDORA = 88;
const ALTO_PILDORA = 56;
/** Botón «+»: diámetro y separación de la píldora. */
const DIAMETRO_BOTON = 60;
const SEPARACION_BOTON = 10;
/** Panel de todos los catálogos: rejilla de tres columnas. */
const COLUMNAS = 3;
const ALTO_CASILLA = 70;
const ESPACIO_CASILLAS = 8;
const RELLENO_PANEL = 10;
const RADIO_PANEL = 30;
/** Aire adicional arriba para el rebote del panel. */
const MARGEN_REBOTE = 8;
/** El mismo resorte de la forma nativa (ω 19 rad/s, ζ 0,72): rápido, suave y con un rebote leve. */
const RESORTE = { stiffness: 361, damping: 27.4, mass: 1 } as const;
/** La lente mientras viaja: cuánto crece (ancho y alto) y cuánto agranda los íconos que cruza. */
const LENTE_VIAJE_ANCHO = 1.18;
const LENTE_VIAJE_ALTO = 1.3;
const AUMENTO_ICONO = 0.22;

const altoPanel = (cantidad: number) => {
  const filas = Math.ceil(cantidad / COLUMNAS);
  return RELLENO_PANEL * 2 + filas * ALTO_CASILLA + (filas - 1) * ESPACIO_CASILLAS;
};

// En luz lineal la tinta blanca y la oscura se cruzan cerca de 0.20.
// Un margen a cada lado evita parpadeos al desplazar una foto bajo el vidrio.
function useTintas(cantidad: number, noche: boolean) {
  const [claras, setClaras] = useState<boolean[]>(() => Array(cantidad).fill(noche));
  const alMedir = useCallback((luminancias: number[]) => {
    setClaras(antes => {
      const nuevas = antes.map((clara, i) => {
        const l = luminancias[i];
        if (l == null) return clara;
        return clara ? l <= 0.22 : l < 0.18;
      });
      return nuevas.some((valor, i) => valor !== antes[i]) ? nuevas : antes;
    });
  }, []);
  return { claras: vidrioNativoDisponible ? claras : Array<boolean>(cantidad).fill(noche), alMedir };
}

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
  const styles = useStyles();
  const { modo } = useTheme();
  const teclado = useTecladoAbierto();
  const modulos = useModulos();
  // El tercer lugar: el último elegido de los que no caben en la píldora.
  const [tercera, setTercera] = useState<SeccionCatalogo | null>(null);
  const { todas, visibles, ocultas } = seccionesBarra(modulos, ocultaElegida(modulos, seccion) ?? tercera);
  useEffect(() => {
    const elegida = ocultaElegida(modulos, seccion);
    if (elegida) setTercera(elegida);
  }, [modulos, seccion]);
  const hayMas = ocultas.length > 0;
  const casillas = visibles.length;
  const indice = Math.max(0, visibles.findIndex(s => s.valor === seccion));

  // Panel de todos los catálogos.
  const [abierto, setAbierto] = useState(false);
  // Cerrado, el desenfoque nativo solo necesita la altura de la píldora.
  // Dejar el área grande hasta que termine el resorte evita cortar el cierre.
  const [extendido, setExtendido] = useState(false);
  const cambiarPanel = useCallback((valor: boolean) => {
    setAbierto(valor);
    if (valor) setExtendido(true);
    avisarPanelCatalogos(valor);
    Animated.spring(aperturaPanel, { toValue: valor ? 1 : 0, ...RESORTE, useNativeDriver: true })
      .start(({ finished }) => { if (finished && !valor) setExtendido(false); });
  }, []);
  const cerrar = useCallback(() => cambiarPanel(false), [cambiarPanel]);
  useEffect(() => {
    if (!abierto) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      cerrar();
      return true;
    });
    return () => sub.remove();
  }, [abierto, cerrar]);
  // Al salir de Explorar (o esconderse la barra) el panel queda cerrado.
  const visible = !teclado && casillas >= 2;
  useEffect(() => {
    if (!visible && abierto) cerrar();
  }, [visible, abierto, cerrar]);
  useEffect(() => () => {
    avisarPanelCatalogos(false);
    aperturaPanel.setValue(0);
  }, []);

  // Tinta clara u oscura de cada casilla de la píldora y del panel, según lo
  // que mide el vidrio (de noche arranca clara, de día oscura).
  const tintaPildora = useTintas(MAX_CASILLAS, modo === 'noche');
  const tintaPanel = useTintas(SECCIONES.length, modo === 'noche');
  const filasPanel = Math.ceil(todas.length / COLUMNAS);
  const zonas = abierto ? { columnas: COLUMNAS, filas: filasPanel } : { columnas: casillas, filas: 1 };
  const alMedir = (luminancias: number[]) => {
    if (abierto && luminancias.length === COLUMNAS * filasPanel) tintaPanel.alMedir(luminancias);
    else if (!abierto && luminancias.length === casillas) tintaPildora.alMedir(luminancias);
  };

  // Ancho de la píldora (medido) y la lente: va de un ícono al otro.
  const [ancho, setAncho] = useState(0);
  const posicion = useRef(new Animated.Value(indice)).current;
  const movimiento = useRef(new Animated.Value(0)).current;
  const lente = useMemo(() => ({ posicion, movimiento }), [posicion, movimiento]);
  const indiceAnterior = useRef(indice);
  useEffect(() => {
    if (indiceAnterior.current === indice) return;
    indiceAnterior.current = indice;
    const animacion = Animated.parallel([
      Animated.spring(posicion, { toValue: indice, speed: 22, bounciness: 5, useNativeDriver: true }),
      // Crece al salir, viaja grande y, al llegar, vuelve con un rebote.
      Animated.sequence([
        Animated.timing(movimiento, {
          toValue: 1,
          duration: 95,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(40),
        Animated.spring(movimiento, { toValue: 0, speed: 22, bounciness: 8, useNativeDriver: true }),
      ]),
    ]);
    animacion.start();
    return () => animacion.stop();
  }, [indice, posicion, movimiento]);
  // Con un solo catálogo encendido no hay a dónde cambiar.
  if (!visible) return null;

  const casilla = (ancho - RELLENO_BARRA * 2) / casillas;
  // La lente no pasa del ancho de su casilla (teléfonos angostos).
  const anchoPildora = Math.min(ANCHO_PILDORA, casilla);
  const xPildora = (i: number) => RELLENO_BARRA + i * casilla + (casilla - anchoPildora) / 2;
  const lugares = Array.from({ length: casillas }, (_, i) => i);
  const deslizar = casillas > 1 ? posicion.interpolate({ inputRange: lugares, outputRange: lugares.map(xPildora) }) : xPildora(0);

  const escala = encogida.interpolate({ inputRange: [0, 1], outputRange: [1, ESCALA_ENCOGIDA] });
  const opacidad = encogida.interpolate({ inputRange: [0, 1], outputRange: [1, OPACIDAD_ENCOGIDA] });
  // Encoge hacia abajo: el borde inferior se queda en su sitio.
  const bajar = encogida.interpolate({
    inputRange: [0, 1],
    outputRange: [0, (ALTO_BARRA_CATALOGO * (1 - ESCALA_ENCOGIDA)) / 2],
  });

  // Contenido de la píldora: se achica y se desvanece al empezar a abrir.
  const pildoraOpacidad = aperturaPanel.interpolate({ inputRange: [0, 0.3], outputRange: [1, 0], extrapolate: 'clamp' });
  const pildoraEscala = aperturaPanel.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9], extrapolate: 'clamp' });
  const alto = hayMas && (extendido || !vidrioNativoDisponible) ? altoPanel(todas.length) : ALTO_BARRA_CATALOGO;

  const elegir = (s: SeccionCatalogo) => {
    if (s !== seccion) onCambiar(s);
    cerrar();
  };

  return (
    <>
      {/* Con el panel abierto, tocar afuera lo cierra. */}
      {hayMas && (
        <Pressable
          style={StyleSheet.absoluteFill}
          pointerEvents={abierto ? 'auto' : 'none'}
          importantForAccessibility="no"
          accessible={false}
          onPress={cerrar}
        />
      )}
      <Animated.View
        pointerEvents="box-none"
        style={[styles.zona, { bottom: abajo, opacity: opacidad, transform: [{ translateY: bajar }, { scale: escala }] }]}>
        <LenteContexto.Provider value={lente}>
          <View pointerEvents="box-none" style={[styles.columna, !hayMas && styles.columnaSola]}>
            {/* El vidrio crece desde la píldora hasta el panel, hacia arriba. */}
            <View pointerEvents="box-none" style={[styles.panel, { height: alto }]}>
              <VidrioBarra abierto={abierto} conPanel={hayMas} zonas={zonas} onTonoFondo={alMedir} />
              <Animated.View
                pointerEvents={abierto ? 'none' : 'box-none'}
                style={[styles.capaPildora, { opacity: pildoraOpacidad, transform: [{ scale: pildoraEscala }] }]}>
                <Objetivo
                  id="catalogo.selector"
                  style={styles.pildora}
                  accessibilityRole="tablist"
                  onLayout={e => setAncho(e.nativeEvent.layout.width)}>
                  {ancho > 0 && <LenteVidrio ancho={anchoPildora} x={deslizar} />}
                  {visibles.map((s, i) => {
                    const activa = s.valor === seccion;
                    return (
                      <Pressable
                        key={s.valor}
                        style={styles.pestana}
                        accessibilityRole="tab"
                        accessibilityLabel={s.titulo}
                        accessibilityState={{ selected: activa }}
                        // También si parece la activa: con toques seguidos, `activa` puede ir atrasada.
                        onPress={() => onCambiar(s.valor)}>
                        <MarcaPestana lugar={i} icono={s.icono} texto={s.titulo} clara={tintaPildora.claras[i]} />
                      </Pressable>
                    );
                  })}
                </Objetivo>
              </Animated.View>
              {hayMas && (
                <PanelCatalogos
                  secciones={todas}
                  seccion={seccion}
                  abierto={abierto}
                  claras={tintaPanel.claras}
                  onElegir={elegir}
                />
              )}
            </View>
          </View>
          {hayMas && (
            <Objetivo id="catalogo.mas" style={styles.casillaBoton}>
              <BotonMas abierto={abierto} onPress={() => cambiarPanel(!abierto)} />
            </Objetivo>
          )}
        </LenteContexto.Provider>
      </Animated.View>
    </>
  );
}

const ZONA_BOTON = { columnas: 1, filas: 1 };

/** Color de ícono según si está activo y si la tinta es la clara. */
function tinta(c: Colores, activa: boolean, clara: boolean) {
  if (clara) return activa ? c.vidrioTintaClaraActiva : c.vidrioTintaClara;
  return activa ? c.vidrioTintaActiva : c.vidrioTinta;
}

function estiloNombre(styles: ReturnType<typeof useStyles>, activa?: boolean, clara?: boolean) {
  if (clara) return [styles.nombre, styles.nombreClaro, activa && styles.nombreClaroActivo];
  return [styles.nombre, activa && styles.nombreActivo];
}

/** De los catálogos que no caben en la píldora, el activo (si es uno de ellos). */
function ocultaElegida(modulos: EstadoModulos, seccion: SeccionCatalogo): SeccionCatalogo | null {
  const todas = SECCIONES.filter(s => modulos[s.valor]);
  if (todas.length <= MAX_CASILLAS) return null;
  return todas.slice(MAX_CASILLAS - 1).some(s => s.valor === seccion) ? seccion : null;
}

/**
 * El vidrio de la barra. Nativo: una sola forma que pasa de píldora a panel.
 * Esmerilado: la píldora y el panel por separado, y se funden.
 */
function VidrioBarra({
  abierto,
  conPanel,
  zonas,
  onTonoFondo,
}: {
  abierto: boolean;
  conPanel: boolean;
  /** Dónde medir el fondo: una zona por casilla (píldora o panel). */
  zonas: { columnas: number; filas: number };
  onTonoFondo: (luminancias: number[]) => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  if (vidrioNativoDisponible) {
    return (
      <VidrioNativo
        fuente={FONDO_VIDRIO_EXPLORAR}
        colores={coloresVidrio(c)}
        radio={ALTO_BARRA_CATALOGO / 2}
        radioAbierto={RADIO_PANEL}
        altoCerrado={conPanel ? ALTO_BARRA_CATALOGO : undefined}
        margenArriba={conPanel ? MARGEN_REBOTE : 0}
        margen={MARGEN_SOMBRA}
        desenfoque={DESENFOQUE}
        abierto={abierto}
        zonas={zonas}
        insetZonas={abierto ? RELLENO_PANEL : RELLENO_BARRA + 4}
        onTonoFondo={onTonoFondo}
        style={[styles.vidrioNativo, conPanel && { top: -MARGEN_SOMBRA - MARGEN_REBOTE }]}
      />
    );
  }
  const pildora = aperturaPanel.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: 'clamp' });
  const panel = aperturaPanel.interpolate({ inputRange: [0.1, 0.6], outputRange: [0, 1], extrapolate: 'clamp' });
  const subir = aperturaPanel.interpolate({ inputRange: [0, 1], outputRange: [40, 0] });
  return (
    <>
      <Animated.View pointerEvents="none" style={[styles.pildoraEsmerilada, { opacity: pildora }]}>
        <VidrioLiquido radio={ALTO_BARRA_CATALOGO / 2} tono={tonoVidrioApp(c)} desenfoque={0} style={StyleSheet.absoluteFill} />
      </Animated.View>
      {conPanel && (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { opacity: panel, transform: [{ translateY: subir }] }]}>
          <VidrioLiquido radio={RADIO_PANEL} tono={tonoVidrioApp(c)} desenfoque={0} style={StyleSheet.absoluteFill} />
        </Animated.View>
      )}
    </>
  );
}

/**
 * Todos los catálogos en una rejilla de tres columnas. Aparece cuando el
 * panel ya casi llegó a su tamaño: sube un poco, crece y se aclara.
 *
 * Las filas son fijas y sus casillas se reparten el ancho (flex). No calcular
 * el ancho de cada una con flexWrap: Android entrega las medidas redondeadas al
 * píxel y, en pantallas de densidad fraccionaria (1,75…), las tres sumaban una
 * fracción de más y la tercera saltaba de fila.
 */
function PanelCatalogos({
  secciones,
  seccion,
  abierto,
  claras,
  onElegir,
}: {
  secciones: Seccion[];
  seccion: SeccionCatalogo;
  abierto: boolean;
  /** Por casilla, en orden: si lo de atrás se ve oscuro (tinta clara). */
  claras: boolean[];
  onElegir: (s: SeccionCatalogo) => void;
}) {
  const styles = useStyles();
  const opacidad = aperturaPanel.interpolate({ inputRange: [0.4, 0.95], outputRange: [0, 1], extrapolate: 'clamp' });
  const escala = aperturaPanel.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] });
  const subir = aperturaPanel.interpolate({ inputRange: [0, 1], outputRange: [22, 0] });
  const filas = Array.from({ length: Math.ceil(secciones.length / COLUMNAS) }, (_, f) =>
    secciones.slice(f * COLUMNAS, (f + 1) * COLUMNAS),
  );
  return (
    <Animated.View
      pointerEvents={abierto ? 'box-none' : 'none'}
      importantForAccessibility={abierto ? 'auto' : 'no-hide-descendants'}
      style={[styles.rejilla, { opacity: opacidad, transform: [{ translateY: subir }, { scale: escala }] }]}>
      {filas.map((fila, f) => (
        <View key={f} testID="fila-catalogos" pointerEvents="box-none" style={styles.filaPanel}>
          {fila.map((s, i) => (
            <CasillaPanel
              key={s.valor}
              seccion={s}
              activa={s.valor === seccion}
              clara={claras[f * COLUMNAS + i]}
              onPress={() => onElegir(s.valor)}
            />
          ))}
          {/* La última fila puede venir incompleta: los huecos guardan el ancho de las demás. */}
          {Array.from({ length: COLUMNAS - fila.length }, (_, i) => (
            <View key={`hueco-${i}`} pointerEvents="none" style={styles.huecoPanel} />
          ))}
        </View>
      ))}
    </Animated.View>
  );
}

function CasillaPanel({
  seccion,
  activa,
  clara,
  onPress,
}: {
  seccion: Seccion;
  activa: boolean;
  clara: boolean;
  onPress: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      style={({ pressed }) => [styles.casilla, pressed && styles.casillaPresionada]}
      accessibilityRole="button"
      accessibilityLabel={seccion.titulo}
      accessibilityHint={seccion.detalle}
      accessibilityState={{ selected: activa }}
      onPress={onPress}>
      {/* Los dos fondos siempre montados: solo cambia cuál se ve. */}
      <View pointerEvents="none" style={[styles.casillaFondo, activa ? styles.oculto : styles.visible]} />
      <View
        pointerEvents="none"
        style={[styles.casillaFondo, styles.casillaFondoActiva, activa ? styles.visible : styles.oculto]}
      />
      <Icon name={seccion.icono} size={24} color={tinta(c, activa, clara)} strokeWidth={activa ? 2.4 : 1.9} />
      <Text
        style={estiloNombre(styles, activa, clara)}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.72}
        maxFontSizeMultiplier={1.2}
        importantForAccessibility="no">
        {seccion.titulo}
      </Text>
    </Pressable>
  );
}

/**
 * El botón «+», redondo y de vidrio, al lado de la píldora. Abierto, el «+»
 * gira hasta volverse «×», el botón crece un poco y se aclara.
 */
function BotonMas({ abierto, onPress }: { abierto: boolean; onPress: () => void }) {
  const { c, modo } = useTheme();
  const styles = useStyles();
  const { claras, alMedir } = useTintas(1, modo === 'noche');
  const girar = aperturaPanel.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] });
  const crecer = aperturaPanel.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });
  const aclarar = aperturaPanel.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  return (
    <Pressable
      style={styles.boton}
      accessibilityRole="button"
      accessibilityLabel={abierto ? 'Cerrar catálogos' : 'Más catálogos'}
      accessibilityState={{ expanded: abierto }}
      hitSlop={6}
      onPress={onPress}>
      <Animated.View style={[styles.botonInterior, { transform: [{ scale: crecer }] }]}>
        {vidrioNativoDisponible ? (
          <VidrioNativo
            fuente={FONDO_VIDRIO_EXPLORAR}
            colores={coloresVidrio(c)}
            radio={DIAMETRO_BOTON / 2}
            margen={MARGEN_SOMBRA}
            bisel={16}
            refraccion={13}
            zonas={ZONA_BOTON}
            insetZonas={12}
            onTonoFondo={alMedir}
            style={styles.vidrioNativo}
          />
        ) : (
          <VidrioLiquido radio={DIAMETRO_BOTON / 2} tono={tonoVidrioApp(c)} desenfoque={0} style={StyleSheet.absoluteFill} />
        )}
        <Animated.View pointerEvents="none" style={[styles.botonActivo, { opacity: aclarar }]} />
        <Animated.View style={{ transform: [{ rotate: girar }] }}>
          <Icon name="mas" size={26} color={tinta(c, false, claras[0])} strokeWidth={2.2} />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

/**
 * La lente del catálogo activo: una gota de vidrio teñida del acento (nativa:
 * aumenta lo de atrás como una lupa). Viajando: más grande, con el filo de luz
 * encendido (esmerilada: transparente, con sombra).
 */
function LenteVidrio({ ancho, x }: { ancho: number; x: Animated.AnimatedInterpolation<number> | number }) {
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
      {vidrioNativoDisponible ? (
        <VidrioNativo
          fuente={FONDO_VIDRIO_EXPLORAR}
          colores={coloresVidrio(c, c.vidrioLente)}
          radio={ALTO_PILDORA / 2}
          margen={10}
          bisel={14}
          refraccion={10}
          lupa={0.1}
          style={styles.lenteNativa}
        />
      ) : (
        <>
          <Animated.View style={[styles.capa, styles.lenteViaje, { opacity: viajando }]} />
          <Animated.View style={[styles.capa, styles.lenteQuieta, { opacity: quieta }]} />
          <FiloDeLuz ancho={ancho} alto={ALTO_PILDORA} radio={ALTO_PILDORA / 2} luz={c.vidrioReflejo} />
        </>
      )}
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
  clara,
}: {
  lugar: number;
  icono: IconName;
  texto: string;
  clara: boolean;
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
      <Animated.View style={[styles.marcaInterior, { transform: [{ scale: escala }] }]}>
        <View style={styles.icono}>
          <Icon name={icono} size={24} color={tinta(c, false, clara)} strokeWidth={1.9} />
          <Animated.View style={[styles.capa, { opacity: cerca }]}>
            <Icon name={icono} size={24} color={tinta(c, true, clara)} strokeWidth={2.4} />
          </Animated.View>
        </View>
        <View style={styles.nombreCaja}>
          <NombrePestana texto={texto} clara={clara} />
          <Animated.View style={[styles.capa, { opacity: cerca }]}>
            <NombrePestana texto={texto} clara={clara} activa />
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
}

/**
 * El nombre debajo del ícono, para quien no reconoce los íconos solos. Una
 * sola línea: en un teléfono angosto la letra se achica un poco antes de cortarse.
 */
function NombrePestana({ texto, activa, clara }: { texto: string; activa?: boolean; clara?: boolean }) {
  const styles = useStyles();
  return (
    <Text
      style={estiloNombre(styles, activa, clara)}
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
  zona: {
    position: 'absolute',
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SEPARACION_BOTON,
  },
  // La píldora (y el panel que crece de ella hacia arriba).
  columna: { flex: 1, maxWidth: 360 - DIAMETRO_BOTON - SEPARACION_BOTON, height: ALTO_BARRA_CATALOGO },
  columnaSola: { maxWidth: 360 },
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  // El vidrio nativo sobresale por todos lados: ahí dibuja su sombra.
  vidrioNativo: {
    position: 'absolute',
    top: -MARGEN_SOMBRA,
    right: -MARGEN_SOMBRA,
    bottom: -MARGEN_SOMBRA,
    left: -MARGEN_SOMBRA,
  },
  pildoraEsmerilada: { position: 'absolute', left: 0, right: 0, bottom: 0, height: ALTO_BARRA_CATALOGO },
  capaPildora: { position: 'absolute', left: 0, right: 0, bottom: 0, height: ALTO_BARRA_CATALOGO },
  pildora: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ALTO_BARRA_CATALOGO,
    paddingHorizontal: RELLENO_BARRA,
  },
  pestana: { flex: 1, alignItems: 'center', justifyContent: 'center', height: '100%' },
  // La rejilla del panel: filas de tres casillas iguales.
  rejilla: { ...StyleSheet.absoluteFill, padding: RELLENO_PANEL, gap: ESPACIO_CASILLAS },
  filaPanel: { flexDirection: 'row', height: ALTO_CASILLA, gap: ESPACIO_CASILLAS },
  huecoPanel: { flex: 1 },
  casilla: {
    flex: 1,
    minWidth: 0,
    height: ALTO_CASILLA,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
  },
  casillaPresionada: { transform: [{ scale: 0.96 }] },
  casillaFondo: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.vidrioReflejo,
    backgroundColor: c.vidrioCasilla,
  },
  casillaFondoActiva: { backgroundColor: c.vidrioLente, borderColor: c.vidrioLuz },
  visible: { opacity: 1 },
  oculto: { opacity: 0 },
  // Botón «+».
  casillaBoton: { width: DIAMETRO_BOTON, height: DIAMETRO_BOTON },
  boton: { width: DIAMETRO_BOTON, height: DIAMETRO_BOTON },
  botonInterior: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  botonActivo: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: DIAMETRO_BOTON / 2,
    backgroundColor: c.vidrioBotonActivo,
  },
  // La lente del catálogo activo: una sola, que se desliza (radio = mitad del alto).
  lente: {
    position: 'absolute',
    left: 0,
    top: (ALTO_BARRA_CATALOGO - ALTO_PILDORA) / 2,
    height: ALTO_PILDORA,
  },
  lenteNativa: { position: 'absolute', top: -10, right: -10, bottom: -10, left: -10 },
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
  icono: { width: 24, height: 24 },
  // Ícono y nombre, del ancho de la lente (o de la casilla si es más angosta).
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
  // Con un halo suave: el vidrio deja ver fotos oscuras o claras por detrás.
  nombre: {
    color: c.vidrioTinta,
    fontFamily: font.semibold,
    fontSize: 12,
    lineHeight: 15,
    textAlign: 'center',
    textShadowColor: c.vidrioTintaHalo,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 6,
  },
  nombreActivo: { color: c.vidrioTintaActiva },
  nombreClaro: { color: c.vidrioTintaClara, textShadowColor: c.vidrioTintaClaraHalo },
  nombreClaroActivo: { color: c.vidrioTintaClaraActiva },
}));
