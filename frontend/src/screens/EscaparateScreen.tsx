/**
 * Vitrina pública: lo primero que ve quien abre la app sin cuenta. Pocas
 * palabras y mucho catálogo:
 *
 *  1. Saludo con una frase que va cambiando (comida, tiendas, casas…) y la
 *     búsqueda.
 *  2. Atajos a cada parte de la app (solo los módulos encendidos).
 *  3. Destacados: tarjetas grandes con foto que avanzan solas.
 *  4. Lo más pedido (lista con puestos), para antojarse y para descubrir.
 *  5. Las tiendas, como círculos con su foto (anillo verde si están abiertas).
 *  6. «También en Vitrina»: propiedades, empleos, planes y servicios en un
 *     solo bloque con pestañas, para no alargar la pantalla.
 *  7. Cómo funciona en tres pasos y la invitación a crear la cuenta.
 *
 * Solo se mira: tocar algo abre su detalle (que también se ve sin cuenta) y
 * para pedir, agendar o publicar está «Iniciar sesión o registrarse», arriba a
 * la derecha en la barra (al lado del logo).
 */
import ImagenConCarga from '../components/ImagenConCarga';
import CargaMascota from '../components/mascota/CargaMascota';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  PixelRatio,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ActividadResumen,
  EmpleoResumen,
  Escaparate,
  getEscaparate,
  imagenUrl,
  NegocioEscaparate,
  ProductoConNegocio,
  PropiedadResumen,
  ServicioEscaparate,
} from '../api';
import { precioTexto, proximaTexto, tipoActividad } from '../actividades';
import { PressableScale } from '../components/anim';
import CarruselAnuncios from '../components/escaparate/CarruselAnuncios';
import { Degradado, Revelar, useReducirMovimiento } from '../components/escaparate/movimiento';
import ErrorCarga from '../components/ErrorCarga';
import Icon, { IconName } from '../components/Icon';
import { BordeDestello } from '../components/BordeDestello';
import LucesVidrio, { Luz } from '../components/LucesVidrio';
import { marca } from '../components/Logo';
import SuperficieVidrio from '../components/SuperficieVidrio';
import { areaEmpleo, jornadaTexto, salarioTexto } from '../empleos';
import { ANUNCIO_BIENVENIDA, Anuncio, armarAnuncios, DestinoAnuncio, escaparateVacio } from '../escaparate';
import { messageFromError } from '../formErrors';
import { useModulos } from '../modulos';
import { RootStackParamList, SeccionCatalogo } from '../navTypes';
import { datosClave, periodoPrecio, precioCorto, tipoPropiedad } from '../propiedades';
import { font, makeStyles, radius, useTheme } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Escaparate'>;

/** nativeID de las luces de atrás: lo que se ve a través de los accesos de vidrio. */
const FONDO_VIDRIO_ATAJOS = 'fondo-vidrio-atajos';
const LUCES_ATAJOS: Luz[] = [
  { x: 0.2, y: 0.42, rx: 0.2, ry: 0.4, tono: 'acento' },
  { x: 0.55, y: 0.42, rx: 0.34, ry: 0.4, tono: 'frio' },
  { x: 0.8, y: 0.6, rx: 0.2, ry: 0.38, tono: 'acento' },
  { x: 0.32, y: 0.64, rx: 0.3, ry: 0.34, tono: 'frio' },
];
/** Espacio entre los accesos: deja ver la sombra del vidrio. */
const ESPACIO_ATAJOS = 10;

/** Atajos a cada parte de la app (en el orden de la barra de Explorar). */
const ATAJOS: { seccion: SeccionCatalogo; texto: string; icono: IconName }[] = [
  { seccion: 'productos', texto: 'Productos', icono: 'bolsa' },
  { seccion: 'servicios', texto: 'Servicios', icono: 'herramientas' },
  { seccion: 'propiedades', texto: 'Propiedades', icono: 'casa' },
  { seccion: 'empleos', texto: 'Empleos', icono: 'maletin' },
  { seccion: 'actividades', texto: 'Planes', icono: 'correr' },
  { seccion: 'transporte', texto: 'Viajes', icono: 'carro' },
];

/** Lo que va cambiando en el saludo, por módulo. */
const PALABRAS: { seccion: SeccionCatalogo; texto: string }[] = [
  { seccion: 'productos', texto: 'algo rico.' },
  { seccion: 'productos', texto: 'la tienda del barrio.' },
  { seccion: 'servicios', texto: 'quién te atienda.' },
  { seccion: 'propiedades', texto: 'casa o apartamento.' },
  { seccion: 'empleos', texto: 'trabajo.' },
  { seccion: 'actividades', texto: 'planes para salir.' },
  { seccion: 'transporte', texto: 'quién te lleve.' },
];

type Pestana = 'propiedades' | 'empleos' | 'actividades' | 'servicios';
const PESTANAS: { clave: Pestana; texto: string }[] = [
  { clave: 'propiedades', texto: 'Propiedades' },
  { clave: 'empleos', texto: 'Empleos' },
  { clave: 'actividades', texto: 'Planes' },
  { clave: 'servicios', texto: 'Servicios' },
];

/** Cuántos van en la lista de lo más pedido. */
const MAX_RANKING = 5;

export function saludoPorHora(hora: number): string {
  if (hora >= 5 && hora < 12) return 'Buenos días';
  if (hora >= 12 && hora < 18) return 'Buenas tardes';
  return 'Buenas noches';
}

export default function EscaparateScreen({ navigation }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const modulos = useModulos();
  const [datos, setDatos] = useState<Escaparate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recargando, setRecargando] = useState(false);
  const [pestana, setPestana] = useState<Pestana | null>(null);
  // Secciones que ya llegaron a la pantalla (se animan una sola vez).
  const [vistas, setVistas] = useState<Set<string>>(() => new Set());
  const posiciones = useRef<Record<string, number>>({});
  const desplazado = useRef(0);

  const cargar = useCallback(async () => {
    try {
      const d = await getEscaparate();
      setDatos(d);
      setError(null);
    } catch (e) {
      setError(messageFromError(e, 'Revisa tu conexión e inténtalo otra vez.'));
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Bajar para recargar trae otros destacados (el orden es al azar).
  const recargar = useCallback(async () => {
    setRecargando(true);
    await cargar();
    setRecargando(false);
  }, [cargar]);

  // El saludo ya presenta la app: la bienvenida solo va si no hay nada más.
  const anuncios = useMemo(() => {
    if (!datos) return [ANUNCIO_BIENVENIDA];
    const todos = armarAnuncios(datos);
    return todos.length > 1 ? todos.filter(a => a !== ANUNCIO_BIENVENIDA) : todos;
  }, [datos]);

  const abrir = useCallback(
    (destino: DestinoAnuncio) => {
      // Las pantallas de detalle se ven sin cuenta; el resto pide entrar.
      (navigation.navigate as (name: string, params?: object) => void)(destino.name, 'params' in destino ? destino.params : undefined);
    },
    [navigation],
  );
  const abrirAnuncio = useCallback((a: Anuncio) => abrir(a.destino), [abrir]);
  const verTodo = useCallback((seccion: SeccionCatalogo) => navigation.navigate('Explorar', { seccion }), [navigation]);
  const abrirProducto = useCallback(
    (p: ProductoConNegocio) => abrir({ name: 'Negocio', params: { id: p.negocio.id, nombre: p.negocio.nombre, productoId: p.id } }),
    [abrir],
  );
  const entrar = useCallback(() => navigation.navigate('Login'), [navigation]);
  const registrarse = useCallback(() => navigation.navigate('Register'), [navigation]);
  const buscar = useCallback(() => navigation.navigate('Buscar', { seccion: 'productos' }), [navigation]);

  // ¿Qué secciones ya están a la vista? Se revisa al desplazar y al medirlas.
  const revisarVistas = useCallback(() => {
    const limite = desplazado.current + height * 0.92;
    setVistas(prev => {
      const nuevas = Object.entries(posiciones.current).filter(([clave, y]) => y < limite && !prev.has(clave));
      if (nuevas.length === 0) return prev;
      const s = new Set(prev);
      nuevas.forEach(([clave]) => s.add(clave));
      return s;
    });
  }, [height]);

  const alDesplazar = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      desplazado.current = e.nativeEvent.contentOffset.y;
      revisarVistas();
    },
    [revisarVistas],
  );

  const medir = useCallback(
    (clave: string) => (e: LayoutChangeEvent) => {
      posiciones.current[clave] = e.nativeEvent.layout.y;
      revisarVistas();
    },
    [revisarVistas],
  );

  const vacio = datos ? escaparateVacio(datos) : false;
  const atajos = ATAJOS.filter(a => modulos[a.seccion]);
  const palabras = useMemo(() => PALABRAS.filter(p => modulos[p.seccion]).map(p => p.texto), [modulos]);

  // Lo más pedido va con su puesto; lo demás de los destacados, a «Para descubrir».
  const { ranking, descubrir } = useMemo(() => {
    if (!datos) return { ranking: [], descubrir: [] };
    const top = datos.destacados.productos.slice(0, Math.min(datos.destacados.vendidos, MAX_RANKING));
    const usados = new Set([...top.map(p => p.id), ...datos.comidas.map(p => p.id)]);
    return { ranking: top, descubrir: datos.destacados.productos.filter(p => !usados.has(p.id)) };
  }, [datos]);

  // Pestañas de «También en Vitrina»: solo las que tienen algo y están encendidas.
  const pestanas = datos
    ? PESTANAS.filter(p => modulos[p.clave] && datos[p.clave].length > 0)
    : [];
  const pestanaActiva = pestanas.find(p => p.clave === pestana)?.clave ?? pestanas[0]?.clave ?? null;

  return (
    <View style={styles.raiz}>
      <ScrollView
        onScroll={alDesplazar}
        scrollEventThrottle={48}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={recargando} onRefresh={recargar} colors={[c.accent]} tintColor={c.accent} />}>
        <Saludo palabras={palabras} onBuscar={modulos.productos ? buscar : undefined} />

        {atajos.length > 1 && (
          <View style={styles.atajos}>
            <LucesVidrio id={FONDO_VIDRIO_ATAJOS} luces={LUCES_ATAJOS} style={styles.atajosLuces} />
            {atajos.map(a => (
              <Atajo key={a.seccion} texto={a.texto} icono={a.icono} columnas={atajos.length > 4 ? 3 : atajos.length} ancho={width} onPress={() => verTodo(a.seccion)} />
            ))}
          </View>
        )}

        {!datos && !error && <CargaMascota accion="pintar" texto="Preparando la vitrina" />}
        {!datos && !!error && (
          <View style={styles.bloque}>
            <ErrorCarga titulo="No pudimos cargar la vitrina" mensaje={error} reintentar={cargar} />
          </View>
        )}

        {datos && (
          <>
            <View style={styles.destacados}>
              <CarruselAnuncios anuncios={anuncios} ancho={width} altoMax={height * 0.56} onAbrir={abrirAnuncio} />
            </View>

            {ranking.length > 0 && (
              <Seccion clave="ranking" visible={vistas.has('ranking')} onLayout={medir('ranking')} titulo="Lo más pedido" onVerTodo={() => verTodo('productos')}>
                <View style={styles.ranking}>
                  {ranking.map((p, i) => (
                    <Revelar key={p.id} visible={vistas.has('ranking')} delay={i * 80}>
                      <FilaRanking producto={p} puesto={i + 1} ultimo={i === ranking.length - 1} onPress={() => abrirProducto(p)} />
                    </Revelar>
                  ))}
                </View>
              </Seccion>
            )}

            {datos.comidas.length > 0 && (
              <Seccion clave="comidas" visible={vistas.has('comidas')} onLayout={medir('comidas')} titulo="Para antojarse" onVerTodo={() => verTodo('productos')}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fila} snapToInterval={ANCHO_COMIDA + 12} decelerationRate="fast">
                  {datos.comidas.map((p, i) => (
                    <Revelar key={p.id} visible={vistas.has('comidas')} delay={i * 90} desde="derecha">
                      <TarjetaComida producto={p} onPress={() => abrirProducto(p)} />
                    </Revelar>
                  ))}
                </ScrollView>
              </Seccion>
            )}

            {descubrir.length > 0 && (
              <Seccion clave="descubrir" visible={vistas.has('descubrir')} onLayout={medir('descubrir')} titulo="Para descubrir" onVerTodo={() => verTodo('productos')}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fila}>
                  {descubrir.map((p, i) => (
                    <Revelar key={p.id} visible={vistas.has('descubrir')} delay={i * 80} desde="derecha">
                      <TarjetaProducto producto={p} onPress={() => abrirProducto(p)} />
                    </Revelar>
                  ))}
                </ScrollView>
              </Seccion>
            )}

            {datos.negocios.length > 0 && (
              <Seccion
                clave="negocios"
                visible={vistas.has('negocios')}
                onLayout={medir('negocios')}
                titulo="Tiendas"
                nota={abiertasTexto(datos.negocios)}
                onVerTodo={() => verTodo(modulos.productos ? 'productos' : 'servicios')}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.fila, styles.filaTiendas]}>
                  {datos.negocios.map((n, i) => (
                    <Revelar key={n.id} visible={vistas.has('negocios')} delay={i * 60} desde="derecha">
                      <Tienda negocio={n} onPress={() => abrir({ name: 'Negocio', params: { id: n.id, nombre: n.nombre } })} />
                    </Revelar>
                  ))}
                </ScrollView>
              </Seccion>
            )}

            {pestanaActiva && (
              <Seccion
                clave="tambien"
                visible={vistas.has('tambien')}
                onLayout={medir('tambien')}
                titulo="También en Vitrina"
                etiquetaVerTodo={`Ver todo: ${PESTANAS.find(p => p.clave === pestanaActiva)?.texto}`}
                onVerTodo={() => verTodo(pestanaActiva)}>
                {pestanas.length > 1 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pestanas}>
                    {pestanas.map(p => (
                      <Chip key={p.clave} texto={p.texto} activo={p.clave === pestanaActiva} onPress={() => setPestana(p.clave)} />
                    ))}
                  </ScrollView>
                )}
                {/* La key la vuelve a montar al cambiar de pestaña: entra de nuevo. */}
                <Revelar key={pestanaActiva} visible={vistas.has('tambien')} desde="derecha">
                  <ContenidoPestana pestana={pestanaActiva} datos={datos} ancho={width} abrir={abrir} />
                </Revelar>
              </Seccion>
            )}
          </>
        )}

        <View onLayout={medir('pasos')} style={styles.bloqueGrande}>
          <Revelar visible={vistas.has('pasos')}>
            <Pasos />
          </Revelar>
        </View>

        {/* Cierre: invitación a crear la cuenta y a vender. */}
        <View onLayout={medir('cierre')} style={styles.bloque}>
          <Revelar visible={vistas.has('cierre')}>
            <Cierre onEntrar={entrar} onRegistrarse={registrarse} />
            <PressableScale onPress={registrarse} style={styles.vender} accessibilityRole="button" accessibilityLabel="¿Tienes un negocio? Vende en Vitrina, sin comisiones">
              <View style={styles.venderIcono}>
                <Icon name="tienda" size={20} color={c.goldText} />
              </View>
              <View style={styles.venderTextos}>
                <Text style={styles.venderTitulo}>{vacio ? 'Sé de los primeros negocios' : '¿Tienes un negocio?'}</Text>
                <Text style={styles.venderTexto}>Vende en Vitrina, sin comisiones</Text>
              </View>
              <Icon name="chevron" size={18} color={c.chevron} />
            </PressableScale>
          </Revelar>
        </View>
      </ScrollView>
    </View>
  );
}

function abiertasTexto(negocios: NegocioEscaparate[]): string | null {
  const n = negocios.filter(x => x.abierto).length;
  if (n === 0) return null;
  return n === 1 ? '1 abierta ahora' : `${n} abiertas ahora`;
}

// ---------------------------------------------------------------------------
// Saludo

/** Saludo según la hora y una frase cuya última parte va cambiando. */
function Saludo({ palabras, onBuscar }: { palabras: string[]; onBuscar?: () => void }) {
  const styles = useStyles();
  const { c } = useTheme();
  const reducido = useReducirMovimiento();
  const [i, setI] = useState(0);
  // -1: abajo (entrando), 0: a la vista, 1: arriba (saliendo).
  const v = useRef(new Animated.Value(0)).current;
  const cuantas = palabras.length;

  useEffect(() => {
    if (reducido || cuantas < 2) return;
    let vivo = true;
    const t = setInterval(() => {
      Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => {
        if (!vivo) return;
        setI(x => (x + 1) % cuantas);
        v.setValue(-1);
        Animated.timing(v, { toValue: 0, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      });
    }, 2600);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [reducido, cuantas, v]);

  const palabra = palabras[i % Math.max(cuantas, 1)] ?? 'lo que buscas.';
  const y = v.interpolate({ inputRange: [-1, 0, 1], outputRange: [14, 0, -14] });
  const opacidad = v.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] });

  return (
    <View style={styles.saludo}>
      <Text style={styles.saludoHola} maxFontSizeMultiplier={1.3}>
        {`${saludoPorHora(new Date().getHours())} · Maicao`}
      </Text>
      <Text style={styles.saludoFrase} accessibilityRole="header" maxFontSizeMultiplier={1.2}>
        Aquí encuentras
      </Text>
      <View style={styles.saludoPalabraCaja} accessibilityLiveRegion="none">
        <Animated.Text
          style={[styles.saludoFrase, styles.saludoPalabra, { opacity: opacidad, transform: [{ translateY: y }] }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.2}>
          {palabra}
        </Animated.Text>
      </View>
      <Text style={styles.saludoTexto} maxFontSizeMultiplier={1.3}>
        Mira todo sin cuenta. Pides y le pagas directo al negocio, en efectivo o por transferencia.
      </Text>
      {onBuscar && (
        <BordeDestello radio={25} style={styles.buscar}>
          <Pressable onPress={onBuscar} style={styles.buscarToque} accessibilityRole="search" accessibilityLabel="Buscar productos o negocios">
            <Icon name="lupa" size={18} color={c.muted} strokeWidth={2} />
            <Text style={styles.buscarTexto} numberOfLines={1}>
              Busca arepas, droguerías, ropa…
            </Text>
          </Pressable>
        </BordeDestello>
      )}
    </View>
  );
}

function Atajo({ texto, icono, columnas, ancho, onPress }: { texto: string; icono: IconName; columnas: number; ancho: number; onPress: () => void }) {
  const styles = useStyles();
  const { c } = useTheme();
  // Hacia abajo al píxel: con un decimal de más, el último de la fila salta a la siguiente.
  const px = PixelRatio.get();
  const w = Math.floor(((ancho - 40 - (columnas - 1) * ESPACIO_ATAJOS) / columnas) * px) / px;
  return (
    <PressableScale onPress={onPress} style={[styles.atajo, { width: w }]} accessibilityRole="button" accessibilityLabel={`Ver ${texto}`}>
      <SuperficieVidrio fuente={FONDO_VIDRIO_ATAJOS} radio={radius.md} />
      <Icon name={icono} size={20} color={c.goldText} strokeWidth={1.8} />
      <Text style={styles.atajoTexto} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {texto}
      </Text>
    </PressableScale>
  );
}

// ---------------------------------------------------------------------------
// Secciones y tarjetas

type SeccionProps = {
  clave: string;
  visible: boolean;
  onLayout: (e: LayoutChangeEvent) => void;
  titulo: string;
  /** Un dato corto junto al título («3 abiertas ahora»). */
  nota?: string | null;
  etiquetaVerTodo?: string;
  onVerTodo: () => void;
  children: React.ReactNode;
};

/** Título de una línea, «Ver todo» y su contenido (aparece al llegar). */
function Seccion({ clave, visible, onLayout, titulo, nota, etiquetaVerTodo, onVerTodo, children }: SeccionProps) {
  const styles = useStyles();
  const { c } = useTheme();
  return (
    <View onLayout={onLayout} style={styles.seccion} testID={`seccion-${clave}`}>
      <Revelar visible={visible} style={styles.encabezado}>
        <View style={styles.encabezadoTextos}>
          <Text style={styles.titulo} accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {titulo}
          </Text>
          {!!nota && (
            <View style={styles.nota}>
              <View style={[styles.punto, { backgroundColor: c.success }]} />
              <Text style={styles.notaTexto} numberOfLines={1} maxFontSizeMultiplier={1.2}>{nota}</Text>
            </View>
          )}
        </View>
        <PressableScale onPress={onVerTodo} hitSlop={10} style={styles.verTodo} accessibilityRole="button" accessibilityLabel={etiquetaVerTodo ?? `Ver todo: ${titulo}`}>
          <Text style={styles.verTodoTexto} maxFontSizeMultiplier={1.2}>Ver todo</Text>
          <Icon name="chevron" size={14} color={c.goldText} strokeWidth={2.2} />
        </PressableScale>
      </Revelar>
      {children}
    </View>
  );
}

/** Foto (o, sin foto, un ícono sobre fondo suave). */
function Foto({ ruta, icono, style, tamanoIcono = 30 }: { ruta: string | null | undefined; icono: IconName; style: object; tamanoIcono?: number }) {
  const { c } = useTheme();
  const styles = useStyles();
  const [fallo, setFallo] = useState(false);
  const uri = fallo ? undefined : imagenUrl(ruta);
  // resizeMethod="resize": en Android la foto se decodifica al tamaño de la
  // tarjeta y no completa. Con todas a tamaño completo pasan del caché de
  // texturas y Android las vuelve a subir a la GPU en cada cuadro (~15 fps).
  if (uri) return <ImagenConCarga source={{ uri }} style={style} resizeMode="cover" resizeMethod="resize" onError={() => setFallo(true)} />;
  return (
    <View style={[style, styles.sinFoto]}>
      <Icon name={icono} size={tamanoIcono} color={c.chevron} />
    </View>
  );
}

function FilaRanking({ producto: p, puesto, ultimo, onPress }: { producto: ProductoConNegocio; puesto: number; ultimo: boolean; onPress: () => void }) {
  const styles = useStyles();
  const { c } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      style={[styles.filaRanking, !ultimo && styles.filaRankingLinea]}
      accessibilityRole="button"
      accessibilityLabel={`Número ${puesto} en ventas. ${p.nombre}, ${p.precio_formateado ?? ''}, en ${p.negocio.nombre}`}>
      <Text style={[styles.puesto, puesto === 1 && styles.puestoPrimero]} maxFontSizeMultiplier={1.1}>
        {String(puesto)}
      </Text>
      <Foto ruta={p.imagen} icono="bolsa" style={styles.rankingFoto} tamanoIcono={22} />
      <View style={styles.rankingTextos}>
        <Text style={styles.rankingNombre} numberOfLines={1}>{p.nombre}</Text>
        <Text style={styles.rankingTienda} numberOfLines={1}>
          {!!p.precio_formateado && <Text style={styles.rankingPrecio}>{`${p.precio_formateado}  `}</Text>}
          {p.negocio.nombre}
        </Text>
      </View>
      <Icon name="chevron" size={16} color={c.chevron} />
    </PressableScale>
  );
}

const ANCHO_COMIDA = 200;

function TarjetaComida({ producto: p, onPress }: { producto: ProductoConNegocio; onPress: () => void }) {
  const styles = useStyles();
  return (
    <PressableScale onPress={onPress} style={styles.comida} accessibilityRole="button" accessibilityLabel={`${p.nombre}, ${p.precio_formateado ?? ''}, en ${p.negocio.nombre}`}>
      <Foto ruta={p.imagen} icono="bolsa" style={StyleSheet.absoluteFill} />
      <Degradado arriba="rgba(10,8,6,0)" abajo="rgba(10,8,6,0.86)" medio={0.42} />
      <View style={styles.comidaTextos}>
        <Text style={styles.comidaNombre} numberOfLines={2}>{p.nombre}</Text>
        <Text style={styles.comidaTienda} numberOfLines={1}>{p.negocio.nombre}</Text>
        {!!p.precio_formateado && <Text style={styles.comidaPrecio} numberOfLines={1}>{p.precio_formateado}</Text>}
      </View>
    </PressableScale>
  );
}

function TarjetaProducto({ producto: p, onPress }: { producto: ProductoConNegocio; onPress: () => void }) {
  const styles = useStyles();
  return (
    <PressableScale onPress={onPress} style={styles.producto} accessibilityRole="button" accessibilityLabel={`${p.nombre}, ${p.precio_formateado ?? ''}, en ${p.negocio.nombre}`}>
      <Foto ruta={p.imagen} icono="bolsa" style={styles.productoFoto} />
      <Text style={styles.productoNombre} numberOfLines={2}>{p.nombre}</Text>
      <Text style={styles.productoTienda} numberOfLines={1}>{p.negocio.nombre}</Text>
      {!!p.precio_formateado && <Text style={styles.productoPrecio} numberOfLines={1}>{p.precio_formateado}</Text>}
    </PressableScale>
  );
}

/** Una tienda como círculo con su foto; el anillo es verde si está abierta. */
function Tienda({ negocio: n, onPress }: { negocio: NegocioEscaparate; onPress: () => void }) {
  const styles = useStyles();
  const { c } = useTheme();
  const calificacion = n.resenas && n.resenas.total > 0 ? n.resenas.promedio : null;
  return (
    <PressableScale onPress={onPress} style={styles.tienda} accessibilityRole="button" accessibilityLabel={`${n.nombre}${n.categoria ? `, ${n.categoria}` : ''}${n.abierto ? ', abierto ahora' : ''}${calificacion != null ? `, ${calificacion.toFixed(1)} estrellas` : ''}`}>
      <View style={[styles.tiendaAnillo, { borderColor: n.abierto ? c.success : c.border }]}>
        <Foto ruta={n.imagen} icono="tienda" style={styles.tiendaFoto} tamanoIcono={26} />
      </View>
      <Text style={styles.tiendaNombre} numberOfLines={2}>{n.nombre}</Text>
      <Text style={styles.tiendaDato} numberOfLines={1}>
        {calificacion != null ? `★ ${calificacion.toFixed(1)}` : n.categoria ?? ''}
      </Text>
    </PressableScale>
  );
}

function Chip({ texto, activo, onPress }: { texto: string; activo: boolean; onPress: () => void }) {
  const styles = useStyles();
  const { c } = useTheme();
  return (
    <PressableScale
      // La key de afuera no basta: con esta, el fondo nunca cambia en una vista viva.
      key={String(activo)}
      onPress={onPress}
      style={[styles.chip, activo ? { backgroundColor: c.brand, borderColor: c.brand } : styles.chipApagado]}
      accessibilityRole="tab"
      accessibilityState={{ selected: activo }}>
      <Text style={[styles.chipTexto, { color: activo ? c.onBrand : c.text }]} maxFontSizeMultiplier={1.2}>{texto}</Text>
    </PressableScale>
  );
}

function ContenidoPestana({ pestana, datos, ancho, abrir }: { pestana: Pestana; datos: Escaparate; ancho: number; abrir: (d: DestinoAnuncio) => void }) {
  const styles = useStyles();
  if (pestana === 'empleos') {
    return (
      <View style={styles.columna}>
        {datos.empleos.slice(0, 3).map(v => (
          <TarjetaEmpleo key={v.id} empleo={v} onPress={() => abrir({ name: 'Empleo', params: { id: v.id, titulo: v.titulo } })} />
        ))}
      </View>
    );
  }
  if (pestana === 'propiedades') {
    const w = Math.round(ancho * 0.78);
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fila} snapToInterval={w + 12} decelerationRate="fast">
        {datos.propiedades.map(p => (
          <TarjetaPropiedad key={p.id} propiedad={p} ancho={w} onPress={() => abrir({ name: 'Propiedad', params: { id: p.id, titulo: p.titulo } })} />
        ))}
      </ScrollView>
    );
  }
  if (pestana === 'actividades') {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fila}>
        {datos.actividades.map(a => (
          <TarjetaActividad key={a.id} actividad={a} onPress={() => abrir({ name: 'Actividad', params: { id: a.id, titulo: a.titulo } })} />
        ))}
      </ScrollView>
    );
  }
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fila}>
      {datos.servicios.map(s => (
        <TarjetaServicio key={s.id} servicio={s} onPress={() => abrir({ name: 'Negocio', params: { id: s.negocio.id, nombre: s.negocio.nombre, seccion: 'servicios' } })} />
      ))}
    </ScrollView>
  );
}

function TarjetaPropiedad({ propiedad: p, ancho, onPress }: { propiedad: PropiedadResumen; ancho: number; onPress: () => void }) {
  const styles = useStyles();
  const tipo = tipoPropiedad(p.tipo);
  const datos = datosClave(p);
  return (
    <PressableScale onPress={onPress} style={{ width: ancho }} accessibilityRole="button" accessibilityLabel={`${tipo.texto}: ${p.titulo}, ${precioCorto(p.precio)}${periodoPrecio(p.tipo)}, ${p.barrio}`}>
      <View>
        <Foto ruta={p.foto} icono={tipo.icono} style={styles.propiedadFoto} tamanoIcono={40} />
        <View style={styles.propiedadTipo}>
          <Text style={styles.propiedadTipoTexto}>{tipo.corto}</Text>
        </View>
      </View>
      <View style={styles.propiedadFila}>
        <Text style={styles.propiedadTitulo} numberOfLines={1}>{p.titulo}</Text>
        <Text style={styles.propiedadPrecio} numberOfLines={1}>
          {precioCorto(p.precio)}
          <Text style={styles.propiedadPeriodo}>{periodoPrecio(p.tipo)}</Text>
        </Text>
      </View>
      <Text style={styles.secundario} numberOfLines={1}>{[datos, p.barrio].filter(Boolean).join(' · ')}</Text>
    </PressableScale>
  );
}

function TarjetaEmpleo({ empleo: v, onPress }: { empleo: EmpleoResumen; onPress: () => void }) {
  const styles = useStyles();
  const { c } = useTheme();
  const area = areaEmpleo(v.area);
  return (
    <PressableScale onPress={onPress} scaleTo={0.98} style={styles.empleo} accessibilityRole="button" accessibilityLabel={`${v.titulo} en ${v.empresa}, ${salarioTexto(v)}, ${jornadaTexto(v.jornada)}`}>
      {v.logo ? (
        <Foto ruta={v.logo} icono={area.icono} style={styles.empleoIcono} />
      ) : (
        <View style={[styles.empleoIcono, { backgroundColor: c.surface2 }]}>
          <Icon name={area.icono} size={22} color={c.goldText} />
        </View>
      )}
      <View style={styles.empleoTextos}>
        <Text style={styles.empleoTitulo} numberOfLines={1}>{v.titulo}</Text>
        <Text style={styles.secundario} numberOfLines={1}>{[v.empresa, jornadaTexto(v.jornada)].filter(Boolean).join(' · ')}</Text>
      </View>
      <Text style={styles.empleoSalario} numberOfLines={1}>{salarioTexto(v)}</Text>
    </PressableScale>
  );
}

function TarjetaActividad({ actividad: a, onPress }: { actividad: ActividadResumen; onPress: () => void }) {
  const styles = useStyles();
  const tipo = tipoActividad(a.tipo);
  const cuando = proximaTexto(a.proxima);
  return (
    <PressableScale onPress={onPress} style={styles.actividad} accessibilityRole="button" accessibilityLabel={`${tipo.texto}: ${a.titulo}${cuando ? `, ${cuando}` : ''}, ${precioTexto(a.precio)}`}>
      <Foto ruta={a.foto} icono={tipo.icono} style={styles.actividadFoto} />
      <Text style={styles.actividadTipo} numberOfLines={1}>{[tipo.texto, cuando].filter(Boolean).join(' · ')}</Text>
      <Text style={styles.actividadTitulo} numberOfLines={2}>{a.titulo}</Text>
      <Text style={styles.secundario} numberOfLines={1}>{[a.lugar, precioTexto(a.precio)].filter(Boolean).join(' · ')}</Text>
    </PressableScale>
  );
}

function TarjetaServicio({ servicio: s, onPress }: { servicio: ServicioEscaparate; onPress: () => void }) {
  const styles = useStyles();
  return (
    <PressableScale onPress={onPress} style={styles.producto} accessibilityRole="button" accessibilityLabel={`${s.nombre}, en ${s.negocio.nombre}`}>
      <Foto ruta={s.imagen} icono="herramientas" style={styles.productoFoto} />
      <Text style={styles.productoNombre} numberOfLines={2}>{s.nombre}</Text>
      <Text style={styles.productoTienda} numberOfLines={1}>{s.negocio.nombre}</Text>
      {!!s.precio && <Text style={styles.productoPrecio} numberOfLines={1}>{`Desde ${precioTexto(s.precio)}`}</Text>}
    </PressableScale>
  );
}

/** Cómo funciona, en tres pasos y pocas palabras. */
function Pasos() {
  const styles = useStyles();
  const pasos = [
    { titulo: 'Elige', texto: 'Mira los catálogos de los negocios de tu ciudad.' },
    { titulo: 'Pide', texto: 'El negocio confirma y te lo lleva, o pasas a recogerlo.' },
    { titulo: 'Paga directo', texto: 'Al negocio, en efectivo o por transferencia. Sin comisiones.' },
  ];
  return (
    <View>
      <Text style={styles.titulo} accessibilityRole="header">Así de fácil</Text>
      <View style={styles.pasos}>
        {pasos.map((p, i) => (
          <View key={p.titulo} style={styles.paso}>
            <Text style={styles.pasoNumero}>{`0${i + 1}`}</Text>
            <View style={styles.pasoTextos}>
              <Text style={styles.pasoTitulo}>{p.titulo}</Text>
              <Text style={styles.pasoTexto}>{p.texto}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function Cierre({ onEntrar, onRegistrarse }: { onEntrar: () => void; onRegistrarse: () => void }) {
  const styles = useStyles();
  const { c } = useTheme();
  return (
    <View style={[styles.cierre, { backgroundColor: c.header }]}>
      <Text style={[styles.cierreFrase, { color: c.onHeader }]}>Pide, agenda y publica con tu cuenta</Text>
      <Text style={[styles.cierreTexto, { color: c.onHeader }]}>Es gratis. Entras con tu celular o con Google en un minuto.</Text>
      <PressableScale onPress={onRegistrarse} style={[styles.cierreBoton, { backgroundColor: c.accent }]} accessibilityRole="button">
        <Text style={[styles.cierreBotonTexto, { color: c.onAccent }]}>Crear cuenta</Text>
      </PressableScale>
      <PressableScale onPress={onEntrar} style={[styles.cierreBoton, styles.cierreBotonBorde]} accessibilityRole="button">
        <Text style={[styles.cierreBotonTexto, { color: c.onHeader }]}>Ya tengo cuenta: iniciar sesión</Text>
      </PressableScale>
    </View>
  );
}

const ALTO_CHIP = 36;
const ALTO_TIPO = 24;
const ANILLO = 74;

const useStyles = makeStyles(c => ({
  raiz: { flex: 1, backgroundColor: c.bg },
  bloque: { paddingHorizontal: 20, marginTop: 28 },
  bloqueGrande: { paddingHorizontal: 20, marginTop: 44 },
  seccion: { marginTop: 40 },
  encabezado: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, marginBottom: 14, gap: 12 },
  encabezadoTextos: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  titulo: { fontFamily: font.display, fontSize: 21, lineHeight: 27, letterSpacing: -0.3, color: c.textStrong, flexShrink: 1 },
  nota: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  punto: { width: 7, height: 7, borderRadius: 3.5 },
  notaTexto: { fontFamily: font.medium, fontSize: 12.5, color: c.muted },
  verTodo: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 4 },
  verTodoTexto: { fontFamily: font.semibold, fontSize: 13.5, color: c.goldText },
  fila: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingBottom: 4 },
  columna: { paddingHorizontal: 20 },
  sinFoto: { backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' },
  secundario: { fontFamily: font.regular, fontSize: 13, color: c.muted, marginTop: 2 },

  // Saludo
  saludo: { paddingHorizontal: 20, paddingTop: 18 },
  saludoHola: { fontFamily: font.medium, fontSize: 13.5, color: c.muted, marginBottom: 10 },
  saludoFrase: { fontFamily: font.display, fontSize: 33, lineHeight: 40, letterSpacing: -0.9, color: c.textStrong },
  saludoPalabraCaja: { height: 42, overflow: 'hidden', justifyContent: 'center' },
  saludoPalabra: { color: c.goldText },
  saludoTexto: { fontFamily: font.regular, fontSize: 14.5, lineHeight: 21, color: c.text, marginTop: 10, maxWidth: 340 },
  // El borde y el fondo los pone BordeDestello.
  buscar: { height: 50, marginTop: 20 },
  buscarToque: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 17 },
  buscarTexto: { flex: 1, fontFamily: font.regular, fontSize: 15, color: c.mutedSoft },

  atajos: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACIO_ATAJOS, paddingHorizontal: 20, marginTop: 16 },
  // Más alta que los accesos, para que las luces se apaguen sin cortarse.
  atajosLuces: { top: -28, bottom: -28 },
  // Sin fondo ni sombra propios: los pone SuperficieVidrio.
  atajo: { height: 64, alignItems: 'center', justifyContent: 'center', gap: 6 },
  atajoTexto: { fontFamily: font.semibold, fontSize: 12.5, color: c.textStrong },

  destacados: { marginTop: 28 },

  // Lo más pedido
  ranking: { marginHorizontal: 20, borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, paddingHorizontal: 14 },
  filaRanking: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  filaRankingLinea: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
  puesto: { width: 22, fontFamily: font.display, fontSize: 20, color: c.mutedSoft, textAlign: 'center' },
  puestoPrimero: { color: c.goldText },
  rankingFoto: { width: 52, height: 52, borderRadius: radius.sm },
  rankingTextos: { flex: 1 },
  rankingNombre: { fontFamily: font.semibold, fontSize: 14.5, color: c.textStrong },
  rankingTienda: { fontFamily: font.regular, fontSize: 12.5, color: c.muted, marginTop: 3 },
  rankingPrecio: { fontFamily: font.bold, fontSize: 13.5, color: c.textStrong },

  // Comidas
  comida: { width: ANCHO_COMIDA, height: 250, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: c.surface2 },
  comidaTextos: { position: 'absolute', left: 14, right: 14, bottom: 14 },
  comidaNombre: { fontFamily: font.display, fontSize: 17, lineHeight: 22, color: '#FFFFFF' },
  comidaTienda: { fontFamily: font.regular, fontSize: 12.5, color: 'rgba(255,255,255,0.78)', marginTop: 2 },
  comidaPrecio: { fontFamily: font.bold, fontSize: 14.5, color: marca.arena, marginTop: 8 },

  // Productos y servicios
  producto: { width: 148 },
  productoFoto: { width: 148, height: 148, borderRadius: radius.md },
  productoNombre: { fontFamily: font.semibold, fontSize: 14, lineHeight: 18, color: c.textStrong, marginTop: 9 },
  productoTienda: { fontFamily: font.regular, fontSize: 12.5, color: c.muted, marginTop: 2 },
  productoPrecio: { fontFamily: font.bold, fontSize: 14, color: c.textStrong, marginTop: 5 },

  // Tiendas
  filaTiendas: { gap: 14 },
  tienda: { width: 84, alignItems: 'center' },
  tiendaAnillo: { width: ANILLO, height: ANILLO, borderRadius: ANILLO / 2, borderWidth: 2, padding: 3 },
  tiendaFoto: { width: ANILLO - 10, height: ANILLO - 10, borderRadius: (ANILLO - 10) / 2 },
  tiendaNombre: { fontFamily: font.semibold, fontSize: 12.5, lineHeight: 16, color: c.textStrong, textAlign: 'center', marginTop: 8 },
  tiendaDato: { fontFamily: font.regular, fontSize: 11.5, color: c.muted, textAlign: 'center', marginTop: 2 },

  // También en Vitrina
  pestanas: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, marginBottom: 16 },
  chip: { height: ALTO_CHIP, borderRadius: ALTO_CHIP / 2, paddingHorizontal: 16, justifyContent: 'center', borderWidth: 1 },
  chipApagado: { backgroundColor: 'transparent', borderColor: c.borderStrong },
  chipTexto: { fontFamily: font.semibold, fontSize: 13.5 },
  propiedadFoto: { width: '100%', height: 180, borderRadius: radius.lg },
  propiedadTipo: { position: 'absolute', top: 12, left: 12, height: ALTO_TIPO, borderRadius: ALTO_TIPO / 2, paddingHorizontal: 10, justifyContent: 'center', backgroundColor: marca.arena },
  propiedadTipoTexto: { fontFamily: font.bold, fontSize: 11.5, color: marca.indigo },
  propiedadFila: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 10 },
  propiedadTitulo: { flex: 1, fontFamily: font.semibold, fontSize: 15, color: c.textStrong },
  propiedadPrecio: { fontFamily: font.bold, fontSize: 15, color: c.textStrong },
  propiedadPeriodo: { fontFamily: font.regular, fontSize: 12.5, color: c.muted },
  empleo: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
  empleoIcono: { width: 46, height: 46, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  empleoTextos: { flex: 1 },
  empleoTitulo: { fontFamily: font.semibold, fontSize: 14.5, color: c.textStrong },
  empleoSalario: { fontFamily: font.bold, fontSize: 13, color: c.success, maxWidth: 130, textAlign: 'right' },
  actividad: { width: 200 },
  actividadFoto: { width: 200, height: 128, borderRadius: radius.md },
  actividadTipo: { fontFamily: font.semibold, fontSize: 12, color: c.goldText, marginTop: 9 },
  actividadTitulo: { fontFamily: font.semibold, fontSize: 14.5, lineHeight: 19, color: c.textStrong, marginTop: 2 },

  // Pasos
  pasos: { marginTop: 16, gap: 18 },
  paso: { flexDirection: 'row', gap: 16 },
  pasoNumero: { width: 30, fontFamily: font.display, fontSize: 15, color: c.goldText, marginTop: 1 },
  pasoTextos: { flex: 1, paddingBottom: 18, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
  pasoTitulo: { fontFamily: font.semibold, fontSize: 15.5, color: c.textStrong },
  pasoTexto: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: c.muted, marginTop: 3 },

  // Cierre
  cierre: { borderRadius: radius.xl, padding: 22 },
  cierreFrase: { fontFamily: font.display, fontSize: 23, lineHeight: 29, letterSpacing: -0.3 },
  cierreTexto: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, marginTop: 8, marginBottom: 18, opacity: 0.8 },
  cierreBoton: { height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', marginTop: 10, borderWidth: 1, borderColor: 'transparent' },
  cierreBotonBorde: { borderColor: c.headerTrack },
  cierreBotonTexto: { fontFamily: font.bold, fontSize: 15 },
  vender: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12, padding: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border },
  venderIcono: { width: 40, height: 40, borderRadius: 20, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  venderTextos: { flex: 1 },
  venderTitulo: { fontFamily: font.semibold, fontSize: 14.5, color: c.textStrong },
  venderTexto: { fontFamily: font.regular, fontSize: 13, color: c.muted, marginTop: 1 },
}));
