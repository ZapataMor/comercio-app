/**
 * Botón redondo de la topbar que, al tocarlo, despliega justo debajo un menú
 * en recuadros pequeños, sin cambiar de pantalla. Lo usan "Mi perfil"
 * (HeaderPerfil), entre otros.
 *
 * La caja entra suave (fundido + escala desde la esquina del ícono) y se
 * despliega hacia abajo mientras sus renglones caen en cascada, uno tras
 * otro; detrás, la app se pone borrosa menos el botón, que queda nítido. Se
 * recoge con la misma animación al revés (tocar fuera, el botón, "atrás" o
 * elegir una opción, que se abre cuando el menú termina de recogerse).
 *
 * Los menús se pintan en CapaMenus, encima de toda la app. En cuanto uno
 * empieza a recogerse deja pasar los toques: se puede tocar enseguida otro
 * botón de la topbar sin esperar a que termine la animación.
 *
 * Con `texto` el botón es una píldora con nombre (los filtros del Mapa; con
 * `enTopbar`, en los colores de la topbar: el catálogo de Explorar), y con
 * OpcionCheck el menú sirve para marcar varias opciones sin cerrarse. Con
 * OpcionesUnaSola se elige una sola: una píldora va hasta la elegida y luego
 * el menú se recoge (la categoría de Buscar).
 *
 * Con `boton` el botón lo dibuja quien lo usa, y con `haciaArriba` el menú se
 * despliega encima de él: "Mi perfil" en la barra inferior de Explorar.
 */
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { navigationRef } from '../RootNavigation';
import { font, makeStyles, radius, useTheme } from '../theme';
import { PressableScale } from './anim';
import { desenfocarApp } from './Desenfoque';
import Icon, { IconName } from './Icon';
import FondoVidrio from './FondoVidrio';
import SuperficieVidrio, { useTintaVidrio } from './SuperficieVidrio';

/** Alto de la píldora de vidrio (su radio es la mitad). */
const ALTO_PILDORA_VIDRIO = 40;

/** Recoge el menú y, cuando termina, corre la acción de la opción elegida. */
export type Elegir = (accion: () => void) => void;

const VidrioContext = createContext(false);
/** Desliza la lista del menú hasta que se vea completo lo que se acaba de abrir. */
const RevelarContext = createContext<(nodo: View | null) => void>(() => {});

type Props = {
  /** Botón y menú de vidrio (Mi perfil; con `texto`, la píldora de los filtros del Mapa). */
  vidrio?: boolean;
  /**
   * nativeID de lo que se ve a través del botón de vidrio (el mapa): con él la
   * píldora usa el vidrio nativo; sin él, el esmerilado.
   */
  fuenteVidrio?: string;
  icono: IconName;
  /** Sin texto visible: el lector de pantalla anuncia esta etiqueta. */
  etiqueta: string;
  /**
   * Renglones del menú, de arriba abajo. Se arman al abrirlo y quedan fijos
   * mientras está abierto (cada uno tiene su valor de cascada).
   */
  renglones: (elegir: Elegir) => React.ReactNode[];
  ancho?: number;
  /** Con texto: píldora clara con nombre y flecha (sobre el mapa), no un ícono de la topbar. */
  texto?: string;
  /** Hacia dónde crece el menú desde el botón (por defecto, hacia la izquierda: bordes derechos alineados). */
  alinear?: 'derecha' | 'izquierda';
  /** Píldora con texto en los colores de la topbar (no clara, como sobre el mapa). */
  enTopbar?: boolean;
  /** Botón propio (en vez del ícono de la topbar); también se dibuja nítido con el menú abierto. */
  boton?: (abierto: boolean, onPress: () => void) => React.ReactNode;
  /** El menú se despliega encima del botón (el botón está abajo en la pantalla). */
  haciaArriba?: boolean;
  /** Estilo de la vista que envuelve el botón (la que se mide). */
  estilo?: StyleProp<ViewStyle>;
};

/**
 * Posición del botón en la ventana: el menú se ancla debajo de él. `n`
 * distingue cada apertura (si se reabre mientras se recoge, es otro menú).
 */
type Ancla = { x: number; y: number; w: number; h: number; n: number };

type Capa = {
  mostrar: (n: number, menu: React.ReactNode) => void;
  quitar: (n: number) => void;
  /** Esquina de la capa en la ventana (las medidas de los botones son de la ventana) y su alto. */
  origen: React.MutableRefObject<{ x: number; y: number; alto: number }>;
};

const CapaContext = createContext<Capa | null>(null);

let aperturas = 0;

/**
 * Capa sobre toda la app donde se pintan los menús abiertos. Va FUERA de la
 * parte que se desenfoca (AppDesenfocable, en App.tsx), así el menú queda
 * nítido. No es un Modal a propósito: el Modal es otra ventana y se traga
 * los toques hasta que el menú termina de recogerse.
 */
export function CapaMenus({ children }: { children: React.ReactNode }) {
  const [menus, setMenus] = useState<{ n: number; menu: React.ReactNode }[]>([]);
  const capa = useRef<View>(null);
  const origen = useRef({ x: 0, y: 0, alto: 0 });
  const api = useMemo<Capa>(
    () => ({
      mostrar: (n, menu) => setMenus(lista => [...lista, { n, menu }]),
      quitar: n => setMenus(lista => lista.filter(m => m.n !== n)),
      origen,
    }),
    [],
  );

  function medir() {
    capa.current?.measureInWindow((x, y, _ancho, alto) => {
      if (Number.isFinite(x) && Number.isFinite(y)) {
        origen.current = { x, y, alto: Number.isFinite(alto) ? alto : 0 };
      }
    });
  }

  return (
    <CapaContext.Provider value={api}>
      {children}
      <View ref={capa} style={StyleSheet.absoluteFill} pointerEvents="box-none" collapsable={false} onLayout={medir}>
        {menus.map(m => (
          <React.Fragment key={m.n}>{m.menu}</React.Fragment>
        ))}
      </View>
    </CapaContext.Provider>
  );
}

export default function MenuDesplegable(props: Props) {
  const { icono, etiqueta } = props;
  const { width } = useWindowDimensions();
  const capa = useContext(CapaContext);
  const boton = useRef<View>(null);
  const [ancla, setAncla] = useState<Ancla | null>(null);
  // Los renglones se arman al abrir, con los datos de ese momento.
  const ultimas = useRef(props);
  ultimas.current = props;

  // Abre al apoyar el dedo (no al soltarlo): armar el menú lleva unos cientos
  // de ms y así no se suman a lo que dura el toque. El onPress de ese mismo
  // toque ya no lo vuelve a abrir; sin onPressIn (lector de pantalla), abre
  // el onPress.
  const abiertoAlApoyar = useRef(false);
  function alApoyar() {
    abiertoAlApoyar.current = true;
    abrir();
  }
  function alTocar() {
    if (abiertoAlApoyar.current) {
      abiertoAlApoyar.current = false;
      return;
    }
    abrir();
  }

  function abrir() {
    const n = ++aperturas;
    const nodo = boton.current;
    // Sin medida (p. ej. en pruebas): esquina superior derecha.
    const respaldo = { x: width - 46, y: 10, w: 34, h: 34, n };
    if (!nodo) {
      setAncla(respaldo);
      return;
    }
    nodo.measureInWindow((x, y, w, h) =>
      setAncla(Number.isFinite(x) && Number.isFinite(y) && w > 0 ? { x, y, w, h, n } : respaldo),
    );
  }

  // El menú abierto vive en la capa mientras haya ancla.
  useEffect(() => {
    if (!ancla || !capa) {
      return;
    }
    const actuales = ultimas.current;
    capa.mostrar(
      ancla.n,
      <Menu
        ancla={ancla}
        vidrio={actuales.vidrio}
        fuenteVidrio={actuales.fuenteVidrio}
        icono={actuales.icono}
        etiqueta={actuales.etiqueta}
        renglones={actuales.renglones}
        ancho={actuales.ancho ?? 240}
        texto={actuales.texto}
        alinear={actuales.alinear}
        enTopbar={actuales.enTopbar}
        boton={actuales.boton}
        haciaArriba={actuales.haciaArriba}
        // Solo si sigue siendo este menú (no otro abierto mientras se recogía).
        onCerrado={() => setAncla(a => (a === ancla ? null : a))}
      />,
    );
    return () => capa.quitar(ancla.n);
  }, [ancla, capa]);

  return (
    // PressableScale no reenvía la ref: este View es el que se mide.
    <View ref={boton} collapsable={false} style={props.estilo}>
      {props.boton ? (
        props.boton(!!ancla, abrir)
      ) : (
        <BotonMenu vidrio={props.vidrio} fuenteVidrio={props.fuenteVidrio} icono={icono} etiqueta={etiqueta} texto={props.texto} enTopbar={props.enTopbar} abierto={!!ancla} onPressIn={alApoyar} onPress={alTocar} />
      )}
    </View>
  );
}

/** El botón que abre el menú: ícono redondo de la topbar, o píldora con texto. */
function BotonMenu({
  vidrio,
  fuenteVidrio,
  icono,
  etiqueta,
  texto,
  enTopbar,
  abierto,
  onPress,
  onPressIn,
}: {
  icono: IconName;
  etiqueta: string;
  texto?: string;
  enTopbar?: boolean;
  vidrio?: boolean;
  fuenteVidrio?: string;
  abierto: boolean;
  onPress: () => void;
  /** Al apoyar el dedo (el botón de la topbar abre el menú ahí). */
  onPressIn?: () => void;
}) {
  const { c, modo } = useTheme();
  const styles = useStyles();
  const tinta = useTintaVidrio();
  if (texto && vidrio && !enTopbar) {
    // Píldora de vidrio (los filtros del Mapa): sin fondo ni sombra propios.
    return (
      <PressableScale
        style={styles.pildoraVidrio}
        accessibilityRole="button"
        accessibilityLabel={etiqueta}
        accessibilityState={{ expanded: abierto }}
        onPressIn={onPressIn}
        onPress={onPress}>
        <SuperficieVidrio fuente={fuenteVidrio} radio={ALTO_PILDORA_VIDRIO / 2} />
        <Icon name={icono} size={16} color={tinta} strokeWidth={2} />
        <Text style={[styles.pildoraTxt, { color: tinta }]} numberOfLines={1}>
          {texto}
        </Text>
        <View style={abierto ? styles.flechaArriba : styles.flechaAbajo}>
          <Icon name="chevron" size={14} color={tinta} strokeWidth={2.2} />
        </View>
      </PressableScale>
    );
  }
  if (texto && enTopbar) {
    return (
      <PressableScale
        style={styles.pildoraTopbar}
        scaleTo={0.94}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={etiqueta}
        accessibilityState={{ expanded: abierto }}
        onPressIn={onPressIn}
        onPress={onPress}>
        <Icon name={icono} size={15} color={c.onHeader} strokeWidth={2} />
        <Text style={styles.pildoraTopbarTxt} numberOfLines={1}>
          {texto}
        </Text>
        <View style={abierto ? styles.flechaArriba : styles.flechaAbajo}>
          <Icon name="chevron" size={12} color={c.onHeader} strokeWidth={2.4} />
        </View>
      </PressableScale>
    );
  }
  if (texto) {
    return (
      <PressableScale
        style={styles.pildora}
        accessibilityRole="button"
        accessibilityLabel={etiqueta}
        accessibilityState={{ expanded: abierto }}
        onPressIn={onPressIn}
        onPress={onPress}>
        <Icon name={icono} size={16} color={c.goldText} strokeWidth={2} />
        <Text style={styles.pildoraTxt} numberOfLines={1}>
          {texto}
        </Text>
        <View style={abierto ? styles.flechaArriba : styles.flechaAbajo}>
          <Icon name="chevron" size={14} color={c.muted} strokeWidth={2.2} />
        </View>
      </PressableScale>
    );
  }
  if (vidrio) {
    // El área táctil forma parte del layout: hitSlop se recorta en los
    // límites del contenedor que mide el botón en la barra superior.
    return (
      <PressableScale
        style={styles.areaPerfil}
        pointerEvents="box-only"
        accessibilityRole="button"
        accessibilityLabel={etiqueta}
        accessibilityState={{ expanded: abierto }}
        onPressIn={onPressIn}
        onPress={onPress}>
        <View style={[styles.boton, styles.sinFondo]}>
          <FondoVidrio radio={17} />
          <Icon name={icono} size={18} color={modo === 'noche' ? c.vidrioTintaClara : c.vidrioTinta} strokeWidth={2} />
        </View>
      </PressableScale>
    );
  }
  return (
    <PressableScale
      style={styles.boton}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ expanded: abierto }}
      onPressIn={onPressIn}
      onPress={onPress}>
      <Icon name={icono} size={18} color={c.onHeader} strokeWidth={2} />
    </PressableScale>
  );
}

type MenuProps = Omit<Props, 'ancho'> & { ancho: number; ancla: Ancla; onCerrado: () => void };

function Menu({ ancla, vidrio = false, fuenteVidrio, icono, etiqueta, renglones, ancho, texto, alinear, enTopbar, boton, haciaArriba, onCerrado }: MenuProps) {
  const styles = useStyles();
  const { width, height } = useWindowDimensions();
  const capa = useContext(CapaContext);
  // Fijos mientras el menú está abierto.
  const [contenido] = useState(() => renglones(elegir).filter(Boolean));
  const a = useRef(new Animated.Value(0)).current;
  // Alto real de la lista (medido, hasta altoMax) y cuánto lleva desplegada la
  // caja. El alto va en un valor animado y no en el estado: guardarlo
  // re-renderizaba el menú entero justo cuando arranca la animación (~50 ms
  // de tirón en los primeros cuadros).
  const altoLista = useRef(new Animated.Value(0)).current;
  const despliegue = useRef(new Animated.Value(0)).current;
  const altoVisible = useMemo(() => Animated.multiply(despliegue, altoLista), [despliegue, altoLista]);
  // Solo una lista más alta que la pantalla (los tipos de negocio) se desliza.
  const [desliza, setDesliza] = useState(false);
  // Cuánto se ha deslizado: un grupo que se abre abajo se sube hasta verse entero.
  const lista = useRef<ScrollView>(null);
  const caja = useRef<View>(null);
  const deslizado = useRef(0);
  const revelar = useRef((nodo: View | null) => {
    caja.current?.measureInWindow((_x, arriba, _w, alto) =>
      nodo?.measureInWindow((_nx, y, _nw, h) => {
        // Nunca tanto que se pierda su título por arriba.
        const falta = Math.min(y + h - (arriba + alto), y - arriba);
        if (falta > 0) lista.current?.scrollTo({ y: deslizado.current + falta, animated: true });
      }),
    );
  }).current;
  // Un valor por renglón para la cascada.
  const filas = useRef(contenido.map(() => new Animated.Value(0))).current;
  const empezado = useRef(false);
  const cerrando = useRef(false);
  // Al recogerse deja pasar los toques a la app (y a los otros botones).
  const [saliendo, setSaliendo] = useState(false);

  // Si el menú desaparece de golpe (p. ej. al cerrar sesión), la app no
  // queda borrosa. Si ya se estaba recogiendo no se toca: quizá ya se abrió
  // otro menú, que es el que la tiene borrosa.
  useEffect(
    () => () => {
      if (!cerrando.current) {
        desenfocarApp(false);
      }
    },
    [],
  );

  // "Atrás" recoge el menú; si ya se está recogiendo, sigue la navegación.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (cerrando.current) {
        return false;
      }
      cerrar();
      return true;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Entrada: arranca cuando ya se conoce el alto, para desplegar sin saltos. */
  function entrar() {
    const suave = Easing.out(Easing.cubic);
    desenfocarApp(true);
    Animated.parallel([
      // La caja asoma rápido, aún pequeña, y luego se despliega hacia abajo
      // al ritmo de los renglones. `height` no admite el driver nativo.
      Animated.timing(a, { toValue: 1, duration: 160, easing: suave, useNativeDriver: true }),
      Animated.timing(despliegue, {
        toValue: 1,
        duration: 360,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }),
      // Los renglones arrancan cuando la caja ya asoma, uno tras otro (hacia
      // arriba, desde el más cercano al botón). La cascada entera dura lo
      // mismo con 3 renglones que con 13: con 60 ms fijos, Mi perfil tardaba
      // más de un segundo en mostrar el último.
      Animated.sequence([
        Animated.delay(60),
        Animated.stagger(
          pasoCascada(filas.length, 60, 240),
          (haciaArriba ? [...filas].reverse() : filas).map(v =>
            Animated.timing(v, { toValue: 1, duration: 240, easing: suave, useNativeDriver: true }),
          ),
        ),
      ]),
    ]).start();
  }

  /**
   * Salida: la entrada al revés y algo más rápida. Los renglones suben y se
   * desvanecen de abajo hacia arriba mientras la caja se recoge hacia el
   * ícono, y al final se desvanece la franja que queda. Luego corre `despues`.
   * Desde el primer momento deja pasar los toques.
   */
  function cerrar(despues?: () => void) {
    if (cerrando.current) return;
    cerrando.current = true;
    setSaliendo(true);
    desenfocarApp(false);
    const rapido = Easing.in(Easing.cubic);
    // Un solo renglón (una lista de OpcionesUnaSola) se va al ritmo de la caja:
    // si se desvaneciera antes, la caja quedaría vacía mientras se recoge.
    const unico = filas.length === 1;
    Animated.parallel([
      Animated.stagger(
        pasoCascada(filas.length, 40, 120),
        (haciaArriba ? filas : [...filas].reverse()).map(v =>
          Animated.timing(v, {
            toValue: 0,
            duration: unico ? 320 : 180,
            easing: unico ? Easing.inOut(Easing.cubic) : rapido,
            useNativeDriver: true,
          }),
        ),
      ),
      Animated.timing(despliegue, {
        toValue: 0,
        duration: 320,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.sequence([
        Animated.delay(240),
        Animated.timing(a, { toValue: 0, duration: 110, easing: rapido, useNativeDriver: true }),
      ]),
    ]).start(() => {
      onCerrado();
      despues?.();
    });
  }

  /** Recoge el menú y, al terminar, abre la opción. */
  function elegir(accion: () => void) {
    if (cerrando.current || !navigationRef.isReady()) return;
    cerrar(accion);
  }

  // Del botón medido en la ventana a la capa.
  const origen = capa?.origen.current ?? { x: 0, y: 0 };
  const x = ancla.x - origen.x;
  const y = ancla.y - origen.y;
  const anchoMenu = Math.min(ancho, width - 24);
  // Un borde del menú alineado con el del botón; el pico apunta a su centro.
  let borde: { left: number } | { right: number };
  let pico: { left: number } | { right: number };
  if (alinear === 'izquierda') {
    const izquierda = Math.max(12, Math.min(x, width - 12 - anchoMenu));
    borde = { left: izquierda };
    pico = { left: Math.max(14, x + ancla.w / 2 - izquierda - 7) };
  } else {
    const derecha = Math.max(12, width - (x + ancla.w));
    borde = { right: derecha };
    pico = { right: Math.max(14, width - (x + ancla.w / 2) - derecha - 7) };
  }
  const top = y + ancla.h + 10;
  // Hacia arriba, el borde de abajo del menú queda 10 sobre el botón.
  const altoCapa = capa?.origen.current.alto || height;
  const vertical = haciaArriba ? { bottom: altoCapa - y + 10 } : { top };
  // Una lista larga (los tipos de negocio) no se sale de la pantalla: se desliza.
  const altoMax = Math.max(120, haciaArriba ? y - 90 : height - top - 40);
  const translateY = a.interpolate({ inputRange: [0, 1], outputRange: [haciaArriba ? 8 : -8, 0] });
  const scale = a.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={saliendo ? 'none' : 'box-none'}>
      {/* Tocar fuera del menú lo cierra (el fondo no se oscurece: se desenfoca). */}
      <Pressable style={StyleSheet.absoluteFill} onPress={() => cerrar()} accessibilityLabel="Cerrar menú" />
      {/* El desenfoque alcanza toda la app, botón incluido: encima va una
          copia nítida en el mismo sitio, sobre un círculo del color de la
          topbar que tapa al original (su fondo es translúcido). */}
      <View
        style={[
          styles.botonNitido,
          vidrio || (texto && !enTopbar) || boton ? styles.sinFondo : null,
          { left: x, top: y, width: ancla.w, height: ancla.h },
        ]}>
        {boton ? (
          boton(true, () => cerrar())
        ) : (
          <BotonMenu vidrio={vidrio} fuenteVidrio={fuenteVidrio} icono={icono} etiqueta={etiqueta} texto={texto} enTopbar={enTopbar} abierto onPress={() => cerrar()} />
        )}
      </View>
      <Animated.View
        style={[
          styles.menu,
          alinear === 'izquierda' && styles.menuIzquierda,
          haciaArriba && (alinear === 'izquierda' ? styles.menuArribaIzquierda : styles.menuArriba),
          {
            ...vertical,
            ...borde,
            width: anchoMenu,
            opacity: a,
            transform: [{ translateY }, { scale }],
          },
        ]}>
        {!vidrio && <View style={[styles.pico, haciaArriba && styles.picoAbajo, pico]} />}
        <View style={vidrio ? styles.cajaVidrio : styles.caja}>
          {vidrio && <FondoVidrio radio={radius.lg} />}
          {/* La lista se mide en una capa absoluta y la caja crece hasta su
              alto (o hasta altoMax: entonces se desliza). */}
          <Animated.View ref={caja} collapsable={false} style={[styles.lista, { height: altoVisible }]}>
            <ScrollView
              ref={lista}
              scrollEventThrottle={16}
              onScroll={e => {
                deslizado.current = e.nativeEvent.contentOffset.y;
              }}
              style={[styles.listaScroll, haciaArriba && styles.listaScrollAbajo, { maxHeight: altoMax }]}
              contentContainerStyle={styles.listaContenido}
              scrollEnabled={desliza}
              showsVerticalScrollIndicator={desliza}
              onContentSizeChange={(_, h) => {
                altoLista.setValue(Math.min(h, altoMax));
                if (h > altoMax !== desliza) {
                  setDesliza(h > altoMax);
                }
                // Si se cerró antes de medirse, ya no entra.
                if (h > 0 && !empezado.current && !cerrando.current) {
                  empezado.current = true;
                  entrar();
                }
              }}>
              <VidrioContext.Provider value={vidrio}>
                <RevelarContext.Provider value={revelar}>
                  {contenido.map((renglon, i) => (
                    <Cascada key={i} v={filas[i]} desde={haciaArriba ? 12 : -12} vidrio={vidrio}>
                      {renglon}
                    </Cascada>
                  ))}
                </RevelarContext.Provider>
              </VidrioContext.Provider>
            </ScrollView>
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
}

/**
 * Espera entre renglones de la cascada: `maximo` ms con pocos renglones y
 * menos con muchos, para que la cascada entera no pase de `total` ms.
 */
function pasoCascada(renglones: number, maximo: number, total: number): number {
  return renglones > 1 ? Math.min(maximo, total / (renglones - 1)) : 0;
}

/**
 * Renglón del menú que cae a su lugar con un fundido (entrada en cascada).
 * Memorizado: los renglones se arman una vez al abrir y no se vuelven a
 * dibujar cuando el menú cambia de estado (al medirse o al recogerse).
 */
const Cascada = React.memo(function CascadaRenglon({
  v,
  desde,
  vidrio,
  children,
}: {
  v: Animated.Value;
  desde: number;
  vidrio: boolean;
  children: React.ReactNode;
}) {
  const translateY = useMemo(() => v.interpolate({ inputRange: [0, 1], outputRange: [desde, 0] }), [v, desde]);
  return (
    <Animated.View style={{ opacity: v, transform: [{ translateY }] }}>
      {vidrio && <FondoVidrio radio={radius.md} sinSombra ligero />}
      {children}
    </Animated.View>
  );
});

type OpcionProps = {
  icono: IconName;
  titulo: string;
  /** Línea pequeña bajo el título. */
  detalle?: string;
  /**
   * `destacado`: una invitación, en el color de la marca ("Ser domiciliario").
   * `peligro`: cierra la lista, en rojo ("Cerrar sesión").
   */
  variante?: 'destacado' | 'peligro';
  /** La opción vigente (p. ej. el negocio que se gestiona): borde y check. */
  activa?: boolean;
  onPress: () => void;
};

/** Un recuadro del menú: ícono, título y, si hace falta, una línea de detalle. */
export function OpcionMenu({ icono, titulo, detalle, variante, activa, onPress }: OpcionProps) {
  const { c } = useTheme();
  const styles = useStyles();
  const vidrio = useContext(VidrioContext);
  const destacado = variante === 'destacado';
  const peligro = variante === 'peligro';
  return (
    <PressableScale
      style={[styles.opcion, destacado && styles.destacado, peligro && styles.peligro, activa && styles.activa, vidrio && styles.opcionVidrio]}
      accessibilityRole="button"
      accessibilityHint={detalle}
      accessibilityState={{ selected: !!activa }}
      onPress={onPress}>
      <View style={[styles.opcionIcono, destacado && styles.destacadoIcono, peligro && styles.peligroIcono]}>
        <Icon
          name={icono}
          size={18}
          color={peligro ? c.danger : destacado ? c.onAccent : c.goldText}
          strokeWidth={2}
        />
      </View>
      <View style={styles.opcionTexto}>
        <Text style={[styles.opcionTxt, peligro && styles.peligroTxt]} numberOfLines={vidrio ? undefined : 1}>
          {titulo}
        </Text>
        {!!detalle && <Text style={styles.opcionDetalle}>{detalle}</Text>}
      </View>
      {activa && <Icon name="check" size={18} color={c.success} strokeWidth={2} />}
    </PressableScale>
  );
}

/**
 * Un renglón que guarda otros: al tocarlo se abre ahí mismo, sin cambiar de
 * pantalla ni recoger el menú, y al tocarlo de nuevo los esconde.
 */
export function GrupoMenu({ icono, titulo, detalle, children }: { icono: IconName; titulo: string; detalle?: string; children: React.ReactNode }) {
  const { c } = useTheme();
  const styles = useStyles();
  const vidrio = useContext(VidrioContext);
  const revelar = useContext(RevelarContext);
  const [abierto, setAbierto] = useState(false);
  // Lo de adentro se arma la primera vez que se abre.
  const [armado, setArmado] = useState(false);
  const grupo = useRef<View>(null);
  const alto = useRef(0);
  const v = useRef(new Animated.Value(0)).current;
  const altura = useRef(new Animated.Value(0)).current;
  const visible = useMemo(() => Animated.multiply(v, altura), [v, altura]);
  const giro = useMemo(() => v.interpolate({ inputRange: [0, 1], outputRange: ['90deg', '-90deg'] }), [v]);

  function mover(abrir: boolean) {
    // `height` no admite el driver nativo.
    Animated.timing(v, { toValue: abrir ? 1 : 0, duration: 240, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start(
      ({ finished }) => finished && abrir && revelar(grupo.current),
    );
  }

  return (
    <View ref={grupo} collapsable={false}>
      <PressableScale
        style={[styles.opcion, vidrio && styles.opcionVidrio]}
        accessibilityRole="button"
        accessibilityLabel={titulo}
        accessibilityHint={detalle}
        accessibilityState={{ expanded: abierto }}
        onPress={() => {
          setAbierto(!abierto);
          setArmado(true);
          if (alto.current > 0) mover(!abierto);
        }}>
        <View style={styles.opcionIcono}>
          <Icon name={icono} size={18} color={c.goldText} strokeWidth={2} />
        </View>
        <View style={styles.opcionTexto}>
          <Text style={styles.opcionTxt}>{titulo}</Text>
          {!!detalle && <Text style={styles.opcionDetalle}>{detalle}</Text>}
        </View>
        <Animated.View style={{ transform: [{ rotate: giro }] }}>
          <Icon name="chevron" size={16} color={c.chevron} strokeWidth={2.2} />
        </Animated.View>
      </PressableScale>
      <Animated.View
        style={[styles.grupo, { height: visible }]}
        pointerEvents={abierto ? 'auto' : 'none'}
        accessibilityElementsHidden={!abierto}
        importantForAccessibility={abierto ? 'auto' : 'no-hide-descendants'}>
        {armado && (
          <View
            style={styles.grupoContenido}
            onLayout={e => {
              const primera = alto.current === 0;
              alto.current = e.nativeEvent.layout.height;
              altura.setValue(alto.current);
              if (primera && abierto) mover(true);
            }}>
            {children}
          </View>
        )}
      </Animated.View>
    </View>
  );
}

/**
 * Valor compartido entre la pantalla y un menú abierto. Los renglones se
 * arman una sola vez al abrir: los que cambian mientras está abierto (los
 * checks) leen de aquí con useAlmacen.
 */
export type Almacen<T> = { get(): T; set(v: T): void; subscribe(f: () => void): () => void };

export function crearAlmacen<T>(inicial: T): Almacen<T> {
  let valor = inicial;
  const oyentes = new Set<() => void>();
  return {
    get: () => valor,
    set: v => {
      valor = v;
      oyentes.forEach(f => f());
    },
    subscribe: f => {
      oyentes.add(f);
      return () => {
        oyentes.delete(f);
      };
    },
  };
}

export function useAlmacen<T>(almacen: Almacen<T>): T {
  return useSyncExternalStore(almacen.subscribe, almacen.get);
}

/** Alto de cada opción de OpcionesUnaSola y espacio entre ellas. */
const ALTO_UNA = 44;
const PASO_UNA = ALTO_UNA + 4;

/**
 * Lista de la que se elige una sola opción (va como un único renglón del menú).
 * Una píldora marca la vigente; al tocar otra baja (o sube) hasta ella, se
 * asienta, y entonces el menú se recoge y se aplica la elección.
 *
 * Dentro de la píldora va una copia clara de la lista que se corre al revés que
 * ella (como en SelectorSegmentos): cada letra se ve clara justo donde la tapa,
 * y el check viaja con la píldora. La copia solo aparece medida: en las pruebas
 * cada texto sale una vez.
 */
export function OpcionesUnaSola<T extends string | number | null>({
  opciones,
  elegida,
  onElegir,
  elegir,
}: {
  opciones: { valor: T; titulo: string }[];
  elegida: T;
  onElegir: (valor: T) => void;
  /** El `elegir` que recibe `renglones`: recoge el menú y luego aplica. */
  elegir: Elegir;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const inicial = Math.max(0, opciones.findIndex(o => o.valor === elegida));
  const [marcada, setMarcada] = useState(inicial);
  const y = useRef(new Animated.Value(inicial * PASO_UNA)).current;
  const contraY = useMemo(() => Animated.multiply(y, -1), [y]);
  const [medida, setMedida] = useState(false);
  const ocupado = useRef(false);

  function tocar(i: number) {
    if (ocupado.current) return;
    const o = opciones[i];
    if (i === marcada) {
      elegir(() => {});
      return;
    }
    ocupado.current = true;
    setMarcada(i);
    Animated.spring(y, {
      toValue: i * PASO_UNA,
      useNativeDriver: true,
      stiffness: 260,
      damping: 26,
      mass: 1,
      restDisplacementThreshold: 0.5,
      restSpeedThreshold: 0.5,
    }).start(() => {
      // Un instante quieta en su sitio antes de recoger el menú.
      setTimeout(() => {
        ocupado.current = false;
        elegir(() => onElegir(o.valor));
      }, 140);
    });
  }

  const lista = (encima: boolean) =>
    opciones.map(o => (
      <View key={String(o.valor)} style={styles.unaFila}>
        <Text style={[styles.unaTxt, encima && { color: c.onBrand }]} numberOfLines={1}>
          {o.titulo}
        </Text>
        {encima && <Icon name="check" size={16} color={c.onBrand} strokeWidth={2.6} />}
      </View>
    ));

  return (
    <View onLayout={() => setMedida(true)}>
      {opciones.map((o, i) => (
        <Pressable
          key={String(o.valor)}
          style={[styles.unaToque, { top: i * PASO_UNA }]}
          accessibilityRole="button"
          accessibilityLabel={o.titulo}
          accessibilityState={{ selected: i === marcada }}
          onPress={() => tocar(i)}
        />
      ))}
      <View pointerEvents="none" style={styles.unaGrupo}>
        {lista(false)}
      </View>
      {medida && (
        <Animated.View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={[styles.unaPildora, { transform: [{ translateY: y }] }]}>
          <Animated.View style={[styles.unaCopia, { transform: [{ translateY: contraY }] }]}>
            {lista(true)}
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

/** Renglón con casilla: se marca y desmarca sin cerrar el menú. */
export function OpcionCheck({ titulo, marcada, onPress }: { titulo: string; marcada: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  const vidrio = useContext(VidrioContext);
  return (
    <PressableScale
      // En el menú de vidrio el borde se queda (transparente o del acento): no se quita ni se pone.
      style={[styles.opcion, styles.opcionCheck, vidrio && styles.opcionVidrio, marcada && styles.activa]}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: marcada }}
      onPress={onPress}>
      <View style={[styles.casilla, marcada && styles.casillaMarcada]}>
        {marcada && <Icon name="check" size={14} color={c.onAccent} strokeWidth={3} />}
      </View>
      <Text style={[styles.opcionTxt, styles.opcionTexto]} numberOfLines={1}>
        {titulo}
      </Text>
    </PressableScale>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  areaPerfil: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  boton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  botonNitido: { position: 'absolute', borderRadius: radius.pill, backgroundColor: c.header },
  sinFondo: { backgroundColor: 'transparent' },
  pildora: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: radius.pill,
    backgroundColor: c.surface,
    paddingHorizontal: 14,
    paddingVertical: 9,
    ...shadow.card,
  },
  pildoraTxt: { color: c.textStrong, fontFamily: font.semibold, fontSize: 13.5, maxWidth: 160 },
  pildoraVidrio: {
    height: ALTO_PILDORA_VIDRIO,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 16,
  },
  pildoraTopbar: {
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  pildoraTopbarTxt: { color: c.onHeader, fontFamily: font.semibold, fontSize: 13 },
  flechaAbajo: { transform: [{ rotate: '90deg' }] },
  flechaArriba: { transform: [{ rotate: '-90deg' }] },
  // Crece desde la esquina del ícono.
  menu: { position: 'absolute', transformOrigin: 'top right' },
  menuIzquierda: { transformOrigin: 'top left' },
  menuArriba: { transformOrigin: 'bottom right' },
  menuArribaIzquierda: { transformOrigin: 'bottom left' },
  // Pico que une el menú con el ícono (queda medio oculto tras la caja).
  pico: {
    position: 'absolute', top: -6, width: 14, height: 14, borderRadius: 3,
    backgroundColor: c.surface, transform: [{ rotate: '45deg' }],
  },
  picoAbajo: { top: undefined, bottom: -6 },
  cajaVidrio: { padding: 10 },
  opcionVidrio: { backgroundColor: 'transparent', borderColor: 'transparent', marginTop: 0 },
  caja: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 10, ...shadow.card },
  lista: { overflow: 'hidden' },
  listaScroll: { position: 'absolute', top: 0, left: 0, right: 0 },
  // Hacia arriba la caja crece desde abajo: se descubre primero lo de abajo.
  listaScrollAbajo: { top: undefined, bottom: 0 },
  listaContenido: { gap: 8 },
  opcion: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10,
    borderRadius: radius.md, backgroundColor: c.bg, borderWidth: 1, borderColor: c.border,
  },
  opcionIcono: {
    width: 30, height: 30, borderRadius: radius.sm, backgroundColor: c.accentSoft,
    alignItems: 'center', justifyContent: 'center',
  },
  opcionTexto: { flex: 1 },
  opcionTxt: { fontSize: 14, fontFamily: font.semibold, color: c.textStrong },
  opcionDetalle: { fontSize: 11.5, lineHeight: 15, fontFamily: font.regular, color: c.muted, marginTop: 1 },
  grupo: { overflow: 'hidden' },
  grupoContenido: { position: 'absolute', top: 0, left: 0, right: 0, gap: 2, paddingTop: 2, paddingBottom: 6, paddingLeft: 10 },
  activa: { borderColor: c.accent },
  opcionCheck: { paddingVertical: 10 },
  casilla: {
    width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: c.borderStrong,
    alignItems: 'center', justifyContent: 'center',
  },
  casillaMarcada: { backgroundColor: c.accent, borderColor: c.accent },
  unaGrupo: { gap: PASO_UNA - ALTO_UNA },
  unaFila: {
    height: ALTO_UNA,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
  },
  unaTxt: { flexShrink: 1, fontSize: 14.5, fontFamily: font.semibold, color: c.textStrong },
  // Los toques van en capas propias, sobre todo, para no depender del orden de dibujo.
  unaToque: { position: 'absolute', left: 0, right: 0, height: ALTO_UNA, zIndex: 2, borderRadius: ALTO_UNA / 2 },
  unaPildora: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: ALTO_UNA,
    borderRadius: ALTO_UNA / 2,
    backgroundColor: c.brand,
    overflow: 'hidden',
    ...shadow.soft,
  },
  unaCopia: { position: 'absolute', top: 0, left: 0, right: 0, gap: PASO_UNA - ALTO_UNA },
  destacado: { backgroundColor: c.accentSoft, borderColor: c.accent, marginTop: 4 },
  destacadoIcono: { backgroundColor: c.accent },
  peligro: { backgroundColor: c.dangerSoft, borderColor: c.dangerSoft, marginTop: 4 },
  peligroIcono: { backgroundColor: c.surface },
  peligroTxt: { color: c.danger, fontFamily: font.bold },
}));
