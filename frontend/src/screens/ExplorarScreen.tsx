import ImagenConCarga from '../components/ImagenConCarga';
import CargaMascota from '../components/mascota/CargaMascota';
import AvisoPedidoEnCurso from '../components/AvisoPedidoEnCurso';
import AvisoCotizacion from '../components/AvisoCotizacion';
import AvisoConsulta from '../components/AvisoConsulta';
import { useLectura } from '../useLectura';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { HeaderHeightContext } from '@react-navigation/elements';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { getCategoriasCatalogo, getNegocios, getTiposNegocio, imagenUrl, Negocio, TarjetaNegocio } from '../api';
import { adelantarTienda } from '../abrirTienda';
import { useRefrescarPaginas } from '../refrescarPaginas';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import { BordeDestello, useRelojDestello } from '../components/BordeDestello';
import BarraCatalogo, {
  ALTO_BARRA_CATALOGO,
  FONDO_VIDRIO_EXPLORAR,
  MARGEN_BARRA_CATALOGO,
  ProveedorDesplazamiento,
  SECCIONES,
  useDesplazarCatalogo,
} from '../components/BarraCatalogo';
import { ALTO_PILA_CLIENTE, MARGEN_BARRA_CLIENTE } from '../components/BarraCliente';
import { FilaCruce, useCruceLista } from '../components/CruceLista';
import ErrorCarga from '../components/ErrorCarga';
import ExplorarActividades from '../components/ExplorarActividades';
import ExplorarEmpleos from '../components/ExplorarEmpleos';
import ExplorarPropiedades from '../components/ExplorarPropiedades';
import ExplorarTransporte from '../components/ExplorarTransporte';
import { useReducirMovimiento } from '../components/escaparate/movimiento';
import { FotoOrigen } from '../components/FotoViajera';
import Icon from '../components/Icon';
import PaseSecciones from '../components/PaseSecciones';
import { PuntajeResenas } from '../components/Resenas';
import { SinResultados } from '../components/ResultadosBusqueda';
import ServiciosMasPedidos from '../components/ServiciosMasPedidos';
import { ICONO_TIENDA, useFotoFuera, volarPortada } from '../components/VueloPortada';
import { avisarDesplazamiento } from '../encogerAlDesplazar';
import { seccionVisible, useModulos } from '../modulos';
import { RootStackParamList, SeccionCatalogo } from '../navTypes';
import { useEstadoPantalla } from '../recordarPantallas';
import { font, makeStyles, radius, useTheme } from '../theme';
import { REFRESCO_NEGOCIOS, usePolling } from '../usePolling';
import { Objetivo } from '../tutorial/Objetivo';
import { messageFromError } from '../formErrors';

type Props = NativeStackScreenProps<RootStackParamList, 'Explorar'>;

type Fila =
  | { tipo: 'titulo'; key: string; texto: string }
  | { tipo: 'negocio'; key: string; negocio: TarjetaNegocio };

const titulo = (texto: string): Fila => ({ tipo: 'titulo', key: `titulo-${texto}`, texto });

/** Listado normal: la API trae primero los abiertos. */
function filasListado(negocios: TarjetaNegocio[]): Fila[] {
  const fila = (negocio: TarjetaNegocio): Fila => ({ tipo: 'negocio', key: `n-${negocio.id}`, negocio });
  const abiertos = negocios.filter(n => n.abierto);
  const almorzando = negocios.filter(n => !n.abierto && n.estado_texto === 'Almorzando');
  const cerrados = negocios.filter(n => !n.abierto && n.estado_texto !== 'Almorzando');
  return [
    ...(abiertos.length ? [titulo('Abiertos ahora')] : []),
    ...abiertos.map(fila),
    ...(almorzando.length ? [titulo('En descanso de almuerzo')] : []),
    ...almorzando.map(fila),
    ...(cerrados.length ? [titulo('Cerrados por ahora')] : []),
    ...cerrados.map(fila),
  ];
}

/** El orden de los botones de la barra: dice hacia qué lado se desliza la vista. */
const ORDEN_SECCIONES = SECCIONES.map(s => s.valor);

/**
 * Explorar del cliente: el catálogo elegido en la barra inferior.
 * Productos y Servicios listan negocios; Propiedades, casas y patios;
 * Actividades, planes para reunirse; Transporte, pedir viajes al estilo
 * «propón tu precio»; y Empleos, vacantes de trabajo para postularse.
 * Al cambiar de catálogo la vista se desliza hacia el lado de su botón.
 */
export default function ExplorarScreen({ navigation, route }: Props) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  // Si el administrador apagó el catálogo pedido, se ve el primero encendido.
  const modulos = useModulos();
  const seccion = seccionVisible(route.params?.seccion ?? 'productos', modulos);
  const abajo = insets.bottom + MARGEN_BARRA_CATALOGO;
  const desplazamiento = useMemo(
    () => ({ alDesplazar: avisarDesplazamiento, espacioAbajo: abajo + ALTO_BARRA_CATALOGO }),
    [abajo],
  );
  const pintar = useCallback(
    (valor: SeccionCatalogo) => {
      switch (valor) {
        case 'propiedades':
          return <ExplorarPropiedades navigation={navigation} />;
        case 'empleos':
          return <ExplorarEmpleos navigation={navigation} />;
        case 'transporte':
          return <ExplorarTransporte navigation={navigation} />;
        case 'actividades':
          return <ExplorarActividades navigation={navigation} />;
        default:
          return <ExplorarNegocios navigation={navigation} seccion={valor} />;
      }
    },
    [navigation],
  );
  return (
    <ProveedorDesplazamiento value={desplazamiento}>
      <View style={styles.container}>
        {/* Lo que se ve a través del vidrio de la barra (VidrioNativo). */}
        <View nativeID={FONDO_VIDRIO_EXPLORAR} collapsable={false} style={styles.fondoVidrio}>
          <PaseSecciones activa={seccion} orden={ORDEN_SECCIONES} pintar={pintar} />
        </View>
        <BarraCatalogo
          seccion={seccion}
          onCambiar={nueva => navigation.setParams({ seccion: nueva })}
          abajo={abajo}
        />
      </View>
    </ProveedorDesplazamiento>
  );
}

/** Una categoría para filtrar: global (Productos) o tipo de negocio (Servicios). */
type Opcion = { id: number; nombre: string };

/**
 * El catálogo de negocios con sus pestañas de categoría. La barra de búsqueda
 * de arriba no busca aquí: abre la pantalla Buscar (con filtros y resultados
 * en lista), y este catálogo no se ve mientras tanto.
 */
function ExplorarNegocios({ navigation, seccion }: { navigation: Props['navigation']; seccion: 'productos' | 'servicios' }) {
  const { c } = useTheme();
  const styles = useStyles();
  // Un solo reloj para el destello de la barra de búsqueda y el del mapa.
  const relojDestello = useRelojDestello();
  const { auth } = useAuth();
  // Sin cuenta también se explora (vacío = petición sin sesión).
  const token = auth?.token ?? '';
  const { alDesplazar, espacioAbajo } = useDesplazarCatalogo();
  const [negocios, setNegocios] = useState<TarjetaNegocio[]>([]);
  const refrescarPaginas = useRefrescarPaginas();
  // Categorías de las pestañas: las globales en Productos, los tipos de negocio en Servicios.
  const [opciones, setOpciones] = useState<Opcion[]>([]);
  // La pestaña elegida sobrevive a una recarga de la app de desarrollo.
  const [filtroId, setFiltroId] = useEstadoPantalla<number | null>(`filtro-${seccion}`, null);
  const [cargando, setCargando] = useState(true);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Deslizar para refrescar también vuelve a pedir los servicios más pedidos.
  const [recarga, setRecarga] = useState(0);
  // Paginación del listado de negocios (50 por página).
  const [pagina, setPagina] = useState(1);
  const [ultimaPagina, setUltimaPagina] = useState(1);
  const cargandoMasRef = useRef(false);
  const paginaRef = useRef(pagina);
  paginaRef.current = pagina;
  // Solo vale la respuesta de la última petición: una lista vieja que llegue
  // tarde no puede pisar la nueva.
  const ultimaPeticion = useRef(0);

  const opcionElegida = opciones.find(o => o.id === filtroId) ?? null;
  const filas = useMemo(() => filasListado(negocios), [negocios]);

  const altoBarra = useContext(HeaderHeightContext) ?? 0;
  const reducido = useReducirMovimiento();
  const abrirNegocio = useCallback(
    (n: TarjetaNegocio, foto: FotoOrigen) => {
      adelantarTienda(token, n.id, seccion);
      const abrir = (vuelo: boolean) =>
        navigation.navigate('Negocio', { id: n.id, nombre: n.nombre, imagen: n.imagen, seccion, previa: previaTienda(n), ...(vuelo && { vuelo }) });
      if (reducido) abrir(false);
      else volarPortada({ id: n.id, uri: imagenUrl(n.imagen), icono: ICONO_TIENDA, foto, altoBarra, abrir });
    },
    [navigation, seccion, token, altoBarra, reducido],
  );
  const pintarFila = (fila: Fila, index: number) =>
    fila.tipo === 'titulo' ? (
      <Text style={styles.seccion}>{fila.texto}</Text>
    ) : (
      <CardNegocio item={fila.negocio} index={index} onAbrir={abrirNegocio} />
    );
  // Entre categorías las listas se cruzan (crossfade).
  const { salir, entrar, ...cruce } = useCruceLista<Fila>({ pintar: pintarFila, alDesplazar });

  useLectura(() => {
    let vigente = true;
    setOpciones([]);
    const peticion: Promise<Opcion[]> =
      seccion === 'productos' ? getCategoriasCatalogo(token, 'filtro') : getTiposNegocio(token, seccion);
    peticion.then(o => { if (vigente) setOpciones(o); }).catch(() => {});
    return () => { vigente = false; };
  }, [token, seccion]);

  /** Una página del catálogo con la pestaña elegida. */
  const pedirPagina = useCallback(
    (n: number) =>
      getNegocios(
        token,
        undefined,
        n,
        seccion === 'servicios' ? filtroId : null,
        seccion,
        { abierto: false, categoriaCatalogoId: seccion === 'productos' ? filtroId : null, porNombre: false },
        'tarjetas',
      ),
    [token, seccion, filtroId],
  );

  const cargar = useCallback(
    (refresco = false) => {
      refresco ? setRefrescando(true) : setCargando(true);
      setError(null);
      const turno = ++ultimaPeticion.current;
      pedirPagina(1)
        .then(p => {
          if (turno !== ultimaPeticion.current) return;
          entrar();
          setNegocios(p.negocios);
          setPagina(p.pagina);
          setUltimaPagina(p.ultimaPagina);
        })
        .catch(e => {
          if (turno !== ultimaPeticion.current) return;
          // Lo que quedaba a la vista es de la otra categoría.
          if (entrar()) setNegocios([]);
          setError(messageFromError(e));
        })
        .finally(() => {
          if (turno !== ultimaPeticion.current) return;
          setCargando(false);
          setRefrescando(false);
        });
    },
    [pedirPagina, entrar],
  );

  // Carga la siguiente página de negocios al llegar al final del listado.
  const cargarMas = useCallback(() => {
    if (cargando || refrescando || cargandoMasRef.current || pagina >= ultimaPagina) return;
    cargandoMasRef.current = true;
    setCargandoMas(true);
    const turno = ultimaPeticion.current;
    pedirPagina(pagina + 1)
      .then(p => {
        if (turno !== ultimaPeticion.current) return;
        setNegocios(prev => {
          // Evita duplicados si una página se repite (p. ej. tras un refresco).
          const vistos = new Set(prev.map(n => n.id));
          return [...prev, ...p.negocios.filter(n => !vistos.has(n.id))];
        });
        setPagina(p.pagina);
        setUltimaPagina(p.ultimaPagina);
      })
      .catch(e => setError(messageFromError(e)))
      .finally(() => {
        cargandoMasRef.current = false;
        setCargandoMas(false);
      });
  }, [cargando, refrescando, pagina, ultimaPagina, pedirPagina]);

  // Trae de nuevo lo que hay en pantalla, sin indicadores ni avisos de error, para
  // que un negocio que abre o cierra cambie solo. Son todas las páginas cargadas:
  // con solo la primera, la lista se recortaría bajo el dedo del cliente.
  usePolling(() => {
    if (cargando || refrescando || cargandoMasRef.current) return;
    const turno = ultimaPeticion.current;
    const paginaVista = pagina;
    refrescarPaginas(paginaVista, pedirPagina,
      () => turno === ultimaPeticion.current && !cargandoMasRef.current && paginaRef.current === paginaVista,
      respuestas => {
        // Un negocio puede salir en dos páginas si cambió de lugar entre peticiones.
        const porId = new Map(respuestas.flatMap(p => p.negocios).map(n => [n.id, n]));
        setNegocios(prev => {
          const nuevos = Array.from(porId.values(), (n, i) => {
            const a = prev[i];
            // Conservar las referencias impide redibujar fotos y estrellas sin cambios.
            return a && a.id === n.id && a.nombre === n.nombre && a.imagen === n.imagen
              && a.abierto === n.abierto && a.estado_texto === n.estado_texto && a.abre_texto === n.abre_texto
              && a.resenas?.total === n.resenas?.total && a.resenas?.promedio === n.resenas?.promedio ? a : n;
          });
          return nuevos.length === prev.length && nuevos.every((n, i) => n === prev[i]) ? prev : nuevos;
        });
        setUltimaPagina(respuestas[0]?.ultimaPagina ?? 1);
      });
  }, REFRESCO_NEGOCIOS, ['negocio', 'catalogo', 'resenas']);

  // Poner primero el listado en la cola, antes de los avisos secundarios.
  useLayoutEffect(() => {
    cargar();
  }, [cargar]);

  function elegirFiltro(id: number | null) {
    if (id === filtroId) return;
    // La lista anterior espera a la nueva para cruzarse con ella.
    salir(filas, () => setNegocios([]));
    setCargando(true);
    setFiltroId(id);
  }

  const nombre = auth?.user.name.trim().split(/\s+/)[0];
  // El tutorial señala el primer negocio de la lista.
  const primerNegocio = filas.findIndex(f => f.tipo === 'negocio');
  const placeholder = seccion === 'servicios' ? 'Busca negocios o servicios' : 'Busca negocios o productos';

  return (
    <FlatList<Fila>
      style={styles.container}
      // Al abrirse, la barrita se veía como una línea en la unión de las dos vistas.
      showsVerticalScrollIndicator={false}
      data={filas}
      initialNumToRender={4}
      maxToRenderPerBatch={3}
      windowSize={5}
      keyExtractor={fila => fila.key}
      // Aire abajo para la barra de catálogos y, encima, los botones
      // flotantes (Carrito / Mis pedidos).
      contentContainerStyle={[{ paddingBottom: espacioAbajo + MARGEN_BARRA_CLIENTE + ALTO_PILA_CLIENTE + 16 }, cruce.piso]}
      onLayout={cruce.alMedir}
      onScroll={cruce.alDesplazar}
      scrollEventThrottle={16}
      refreshControl={
        <RefreshControl
          refreshing={refrescando}
          onRefresh={() => {
            setRecarga(v => v + 1);
            cargar(true);
          }}
          colors={[c.accent]}
          tintColor={c.accent}
        />
      }
      ListHeaderComponent={
        <View>
          {/* Carrito y Mis pedidos son los botones redondos de abajo; salir de
              la cuenta se hace desde "Mi perfil". */}
          <View style={styles.cabecera}>
            {!!nombre && <Text style={styles.saludo}>Hola, {nombre}</Text>}
            <Text style={styles.titular}>¿Qué necesitas hoy?</Text>

            <View style={styles.buscadorFila}>
              {/* Se ve como la barra, pero abre la pantalla de búsqueda. */}
              {/* Los dos llevan un destello que recorre el borde (BordeDestello),
                  con el mismo reloj: las dos luces giran juntas. */}
              <Objetivo id="explorar.buscador" style={styles.buscadorObjetivo}>
                <BordeDestello radio={24} reloj={relojDestello} style={styles.buscador}>
                  <Pressable
                    style={styles.buscadorToque}
                    accessibilityRole="search"
                    accessibilityLabel={placeholder}
                    onPress={() => navigation.navigate('Buscar', { seccion, filtroId })}>
                    <Icon name="lupa" size={18} color={c.muted} />
                    <Text style={styles.buscadorTexto} numberOfLines={1}>{placeholder}</Text>
                  </Pressable>
                </BordeDestello>
              </Objetivo>
              {/* Los negocios en el mapa de Maicao. */}
              <Objetivo id="explorar.mapa">
              <PressableScale
                style={styles.botonMapa}
                scaleTo={0.92}
                onPress={() => navigation.navigate('Mapa')}
                accessibilityLabel="Ver negocios en el mapa">
                <BordeDestello radio={24} reloj={relojDestello} style={styles.botonMapaBorde} contenidoStyle={styles.botonMapaCentro}>
                  <Icon name="mapa" size={20} color={c.textStrong} />
                </BordeDestello>
              </PressableScale>
              </Objetivo>
            </View>

            {/* Servicios: los más pedidos en Maicao (los elige el administrador en la web). */}
            {seccion === 'servicios' && (
              <ServiciosMasPedidos
                onElegir={s => navigation.navigate('ServiciosSeccion', { id: s.id, nombre: s.nombre, buscar: s.buscar })}
                onMas={() => navigation.navigate('MasServicios')}
                recarga={recarga}
              />
            )}

            {/* Si tiene un pedido que aún no llega, lo ve aquí y vuelve a él de un toque. */}
            <View style={styles.pedidoEnCurso}>
              <AvisoPedidoEnCurso />
              <AvisoCotizacion />
              {/* Pregúntale a las droguerías (y mis consultas abiertas): con lo que vende, no con servicios. */}
              {seccion === 'productos' && <AvisoConsulta />}
            </View>
          </View>

          {opciones.length > 0 && (
            <Objetivo id="explorar.tipos">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pestanas}>
              <Pestana texto="Todos" activa={filtroId == null} onPress={() => elegirFiltro(null)} />
              {opciones.map(o => (
                <Pestana
                  key={o.id}
                  texto={o.nombre}
                  activa={o.id === filtroId}
                  // Tocar la categoría activa vuelve a mostrar todos.
                  onPress={() => elegirFiltro(o.id === filtroId ? null : o.id)}
                />
              ))}
            </ScrollView>
            </Objetivo>
          )}

          {cruce.capa}
          {cargando && filas.length === 0 && <CargaMascota accion="buscar" texto="Buscando negocios" />}
          {error ? <ErrorCarga titulo="No pudimos cargar los negocios" mensaje={error} reintentar={() => cargar()} /> : null}
        </View>
      }
      onEndReached={cargarMas}
      onEndReachedThreshold={0.4}
      ListFooterComponent={cargandoMas ? <ActivityIndicator color={c.accent} style={styles.pieCarga} /> : null}
      ListEmptyComponent={
        !cargando && !error ? (
          <FilaCruce cruce={cruce}>
            <SinResultados
              titulo={opcionElegida ? `Aún no hay negocios en ${opcionElegida.nombre}` : 'Aún no hay negocios'}
              accion={opcionElegida ? 'Ver todas las categorías' : null}
              onAccion={() => elegirFiltro(null)}
            />
          </FilaCruce>
        ) : null
      }
      renderItem={({ item, index }) => (
        <FilaCruce cruce={cruce}>
          {index === primerNegocio ? (
            <Objetivo id="explorar.negocio">{pintarFila(item, index)}</Objetivo>
          ) : (
            pintarFila(item, index)
          )}
        </FilaCruce>
      )}
    />
  );
}

function Pestana({ texto, activa, onPress }: { texto: string; activa: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      style={styles.pestana}
      hitSlop={{ top: 6, bottom: 6 }}
      accessibilityRole="tab"
      accessibilityLabel={texto}
      accessibilityState={{ selected: activa }}
      onPress={onPress}>
      <Text style={[styles.pestanaTxt, activa && styles.pestanaTxtActiva]}>{texto}</Text>
      <View style={[styles.pestanaMarca, activa && styles.pestanaMarcaActiva]} />
    </Pressable>
  );
}

/** Negocio del listado: la foto manda y un toque lleva a su catálogo. */
/** Lo que la tarjeta ya sabe de la tienda, para que abra con sus datos puestos. */
function previaTienda({ abierto, ...n }: TarjetaNegocio): Negocio | undefined {
  // Un servidor anterior solo manda la tarjeta.
  if (n.descripcion === undefined || !n.categorias) return undefined;
  return {
    ...n,
    descripcion: n.descripcion,
    categorias: n.categorias,
    categoria: n.categoria ?? null,
    direccion: n.direccion ?? null,
    telefono: null,
    activo: abierto,
    estado_texto: n.estado_texto as Negocio['estado_texto'],
    imagen_tarjeta: n.imagen,
  };
}

const CardNegocio = React.memo(function CardNegocio({
  item,
  index,
  onAbrir,
}: {
  item: TarjetaNegocio;
  index: number;
  /** `foto`: dónde está la suya, que viaja hasta la cabecera de la tienda. */
  onAbrir: (n: TarjetaNegocio, foto: FotoOrigen) => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const img = imagenUrl(item.imagen);
  const portada = useRef<View>(null);
  const aspecto = useRef<number | null>(null);
  const fotoFuera = useFotoFuera(item.id);
  const foto = (): FotoOrigen => ({
    medir: listo => portada.current?.measureInWindow((x, y, ancho, alto) => ancho > 0 && listo({ x, y, ancho, alto })),
    aspecto: aspecto.current,
    opacidad: 1,
  });

  return (
    <FadeInView delay={index < 4 ? index * 20 : 0} duration={180} style={styles.negocio}>
      <PressableScale
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityLabel={item.abierto ? item.nombre : `${item.nombre}, ${(item.estado_texto ?? 'Cerrado').toLowerCase()}`}
        onPress={() => onAbrir(item, foto())}>
        <View ref={portada} collapsable={false} style={[styles.portada, { opacity: fotoFuera ? 0 : 1 }]}>
          {img ? (
            <ImagenConCarga
              source={{ uri: img }}
              resizeMethod="resize"
              style={styles.portadaImagen}
              resizeMode="cover"
              onLoad={e => {
                const { width, height } = e.nativeEvent?.source ?? {};
                if (width && height) aspecto.current = width / height;
              }}
            />
          ) : (
            <Icon name={ICONO_TIENDA.nombre} size={ICONO_TIENDA.tarjeta} color={c.mutedSoft} />
          )}
          {/* Cerrado: se ve en la foto, sin tener que entrar a la tienda. */}
          {!item.abierto && (
            <View style={styles.cerrado}>
              <Text style={styles.cerradoTitulo}>
                {item.estado_texto === 'Almorzando' ? 'Almorzando' : 'Cerrado'}
              </Text>
              {!!item.abre_texto && <Text style={styles.cerradoAbre}>{item.abre_texto}</Text>}
            </View>
          )}
        </View>

        <View style={styles.negocioCabecera}>
          <Text style={styles.negocioNombre} numberOfLines={1}>{item.nombre}</Text>
        </View>
        <PuntajeResenas resenas={item.resenas} style={styles.puntaje} />
      </PressableScale>
    </FadeInView>
  );
});

const useStyles = makeStyles(c => ({
  container: { flex: 1, backgroundColor: c.bg },
  fondoVidrio: { flex: 1 },
  cabecera: { paddingHorizontal: 20, paddingTop: 22 },
  saludo: { color: c.muted, fontFamily: font.medium, fontSize: 14, marginBottom: 2 },
  titular: { color: c.textStrong, fontFamily: font.display, fontSize: 26, lineHeight: 33 },
  pedidoEnCurso: { marginTop: 16, marginBottom: -16 },
  buscadorFila: { flexDirection: 'row', gap: 10, marginTop: 16 },
  buscadorObjetivo: { flex: 1 },
  // El borde y el fondo los pone BordeDestello.
  buscador: { height: 48 },
  buscadorToque: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 15,
  },
  buscadorTexto: { flex: 1, fontSize: 15, color: c.mutedSoft, fontFamily: font.regular },
  botonMapa: { width: 48, height: 48 },
  botonMapaBorde: { flex: 1 },
  botonMapaCentro: { alignItems: 'center', justifyContent: 'center' },
  // De borde a borde: las categorías se deslizan por debajo del margen.
  pestanas: { gap: 22, paddingHorizontal: 20, marginTop: 14 },
  pestana: { paddingTop: 8 },
  pestanaTxt: { color: c.muted, fontFamily: font.medium, fontSize: 14 },
  pestanaTxtActiva: { color: c.textStrong, fontFamily: font.semibold },
  pestanaMarca: { height: 2, marginTop: 7, borderRadius: radius.pill },
  pestanaMarcaActiva: { backgroundColor: c.accent },
  seccion: {
    color: c.textStrong,
    fontFamily: font.displaySemi,
    fontSize: 17,
    paddingHorizontal: 20,
    marginTop: 20,
    marginBottom: 14,
  },
  negocio: { marginHorizontal: 20, marginBottom: 24 },
  portada: {
    aspectRatio: 2,
    borderRadius: radius.lg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface2,
  },
  portadaImagen: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  // Sobre la foto: colores fijos para que se lea sobre cualquier imagen.
  cerrado: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.md,
    backgroundColor: 'rgba(20,16,12,0.78)',
  },
  cerradoTitulo: { color: '#FFFFFF', fontFamily: font.bold, fontSize: 14 },
  cerradoAbre: { color: '#FFFFFF', fontFamily: font.medium, fontSize: 13, marginTop: 1 },
  negocioCabecera: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  negocioNombre: { flex: 1, color: c.textStrong, fontFamily: font.displaySemi, fontSize: 16, lineHeight: 22 },
  puntaje: { marginTop: 3 },
  pieCarga: { marginVertical: 16 },
  error: {
    color: c.danger,
    backgroundColor: c.dangerSoft,
    padding: 12,
    borderRadius: radius.sm,
    marginHorizontal: 20,
    marginTop: 16,
    fontFamily: font.medium,
  },
}));
