import CargaMascota from '../components/mascota/CargaMascota';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  FlatList,
  Keyboard,
  RefreshControl,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  buscarProductos,
  FiltrosBusqueda,
  getCategoriasCatalogo,
  getNegocios,
  getTiposNegocio,
  imagenUrl,
  NegocioLista,
  ProductoConNegocio,
} from '../api';
import { adelantarTienda, previaTienda } from '../abrirTienda';
import { useAuth } from '../AuthContext';
import { PressableScale } from '../components/anim';
import { useTecladoPropio } from '../components/EspacioTeclado';
import { useReducirMovimiento } from '../components/escaparate/movimiento';
import { FotoOrigen } from '../components/FotoViajera';
import { ALTO_CONTENIDO_HEADER } from '../components/HeaderVitrina';
import Icon from '../components/Icon';
import { BordeDestello } from '../components/BordeDestello';
import MenuDesplegable, { OpcionesUnaSola } from '../components/MenuDesplegable';
import {
  ICONO_TIENDA_HALLADA,
  metaNegocio,
  normalizar,
  RADIO_FOTO_HALLADA,
  SinResultados,
  TarjetaNegocio,
  TarjetaProducto,
} from '../components/ResultadosBusqueda';
import { messageFromError } from '../formErrors';
import SelectorSegmentos, { OpcionSegmento } from '../components/SelectorSegmentos';
import VistaPreviaProducto from '../components/VistaPreviaProducto';
import { volarPortada } from '../components/VueloPortada';
import { RootStackParamList } from '../navTypes';
import { useEstadoPantalla } from '../recordarPantallas';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useLectura } from '../useLectura';
import { REFRESCO_NEGOCIOS, usePolling } from '../usePolling';

type Props = NativeStackScreenProps<RootStackParamList, 'Buscar'>;

/** Espera tras dejar de teclear antes de buscar (ms). */
const ESPERA_BUSQUEDA = 350;

/** Qué se busca con los botones bajo la barra: todo, solo negocios o solo productos. */
type Modo = 'todo' | 'negocios' | 'productos';

const OPCIONES_MODO: OpcionSegmento<Modo>[] = [
  { valor: 'todo', texto: 'Todo', ayuda: 'Negocios y productos' },
  { valor: 'negocios', texto: 'Negocios', icono: 'tienda', ayuda: 'Solo negocios con ese nombre o parecido' },
  { valor: 'productos', texto: 'Productos', icono: 'caja', ayuda: 'Solo productos' },
];

const OPCIONES_ABIERTOS: OpcionSegmento<boolean>[] = [
  { valor: true, texto: 'Solo abiertos', icono: 'reloj', ayuda: 'Solo los negocios abiertos ahora' },
  { valor: false, texto: 'Abiertos y cerrados' },
];

/** Una categoría para filtrar: global (Productos) o tipo de negocio (Servicios). */
type Opcion = { id: number; nombre: string };

/** La categoría cuando no hay ninguna puesta. */
const TODAS = 'Todas';

type Fila =
  | { tipo: 'titulo'; key: string; texto: string; cantidad: number }
  | { tipo: 'negocio'; key: string; negocio: NegocioLista }
  // Los productos van de a dos por fila (cuadrícula).
  | { tipo: 'productos'; key: string; productos: ProductoConNegocio[] };

type Plan = { negocios: boolean; productos: boolean; porNombre: boolean; todosProductos: boolean };

/** Qué pedir a la API. null = nada escrito ni elegido: se muestra una pista. */
function planBusqueda(
  seccion: 'productos' | 'servicios',
  modo: Modo,
  texto: string,
  filtroId: number | null,
  soloAbiertos: boolean,
): Plan | null {
  if (!texto && filtroId == null && !soloAbiertos && modo === 'todo') return null;
  if (seccion === 'servicios') return { negocios: true, productos: false, porNombre: false, todosProductos: false };
  if (modo === 'negocios') return { negocios: true, productos: false, porNombre: true, todosProductos: false };
  if (modo === 'productos') {
    return { negocios: false, productos: true, porNombre: false, todosProductos: !texto && filtroId == null };
  }
  return { negocios: true, productos: !!texto || filtroId != null, porNombre: false, todosProductos: false };
}

/**
 * Filas de resultados. La API también devuelve los negocios que venden lo
 * buscado, pero esos ya salen en "Productos": en "Negocios" van solo los que
 * coinciden por su nombre o su tipo. Con «Negocios» elegido, o en Servicios
 * (lo buscado puede ser un servicio), van todos los que llegaron.
 */
function filasResultados(
  negocios: NegocioLista[],
  productos: ProductoConNegocio[],
  consulta: string,
  todosLosNegocios: boolean,
): Fila[] {
  const texto = normalizar(consulta);
  // La API dice si coincide aun con errores de ortografía ("poyo" → "Pollos
  // Juancho"); la comparación local queda para una API sin ese dato.
  const hallados = todosLosNegocios
    ? negocios
    : negocios.filter(n => n.coincide_nombre ?? [n.nombre, ...n.categorias].some(v => normalizar(v).includes(texto)));
  const titulo = (t: string, cantidad: number): Fila => ({ tipo: 'titulo', key: `titulo-${t}`, texto: t, cantidad });
  const pares: Fila[] = [];
  for (let i = 0; i < productos.length; i += 2) {
    const par = productos.slice(i, i + 2);
    pares.push({ tipo: 'productos', key: `p-${par.map(p => p.id).join('-')}`, productos: par });
  }
  return [
    ...(hallados.length ? [titulo('Negocios', hallados.length)] : []),
    ...hallados.map((negocio): Fila => ({ tipo: 'negocio', key: `n-${negocio.id}`, negocio })),
    ...(productos.length ? [titulo('Productos', productos.length)] : []),
    ...pares,
  ];
}

/**
 * Búsqueda del cliente, en una pantalla aparte: arriba la flecha para volver y
 * la barra; debajo los filtros (Negocios / Productos, Abierto ahora / Todos y
 * las categorías) y los resultados en lista. El catálogo de Explorar no se ve.
 */
export default function BuscarScreen({ navigation, route }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { auth } = useAuth();
  // Sin cuenta también se busca (vacío = petición sin sesión).
  const token = auth?.token ?? '';
  const seccion = route.params?.seccion ?? 'productos';

  // Al tocar un servicio de «Servicios más pedidos» llega ya escrito.
  const consultaInicial = route.params?.consulta ?? '';
  // Lo escrito y los filtros sobreviven a una recarga de la app de desarrollo.
  const [busqueda, setBusqueda] = useEstadoPantalla('busqueda', consultaInicial);
  const [negocios, setNegocios] = useState<NegocioLista[]>([]);
  const [productos, setProductos] = useState<ProductoConNegocio[]>([]);
  // Lo que está en pantalla: con qué texto y plan se pidió. Va aparte de
  // `busqueda`, que cambia con cada tecla antes de que lleguen los resultados.
  const [vista, setVista] = useState<{ consulta: string; plan: Plan | null }>({ consulta: '', plan: null });
  const [opciones, setOpciones] = useState<Opcion[]>([]);
  // La categoría elegida en Explorar llega ya puesta.
  const [filtroId, setFiltroId] = useEstadoPantalla<number | null>('filtroId', route.params?.filtroId ?? null);
  const [modo, setModo] = useEstadoPantalla<Modo>('modo', 'todo');
  const [abiertosElegido, setSoloAbiertos] = useEstadoPantalla('soloAbiertos', false);
  // Quién está abierto solo se ve con la sesión iniciada.
  const soloAbiertos = !!auth && abiertosElegido;
  const [cargando, setCargando] = useState(false);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const buscadorRef = useRef<TextInput>(null);
  // El teclado lo maneja esta pantalla: solo la lista deja su espacio abajo.
  useTecladoPropio();
  const [altoTeclado, setAltoTeclado] = useState(0);
  useEffect(() => {
    const abre = Keyboard.addListener('keyboardDidShow', e => setAltoTeclado(e.endCoordinates.height));
    const cierra = Keyboard.addListener('keyboardDidHide', () => setAltoTeclado(0));
    return () => {
      abre.remove();
      cierra.remove();
    };
  }, []);
  // Solo vale la respuesta de la última petición: una búsqueda vieja que llegue
  // tarde no puede pisar los resultados de la nueva.
  const ultimaPeticion = useRef(0);
  const ultimaBusqueda = useRef(consultaInicial);

  const filas = useMemo(
    () =>
      vista.plan
        ? filasResultados(negocios, productos, vista.consulta, seccion === 'servicios' || vista.plan.porNombre)
        : [],
    [negocios, productos, vista, seccion],
  );

  useLectura(() => {
    let vigente = true;
    const peticion: Promise<Opcion[]> =
      seccion === 'productos' ? getCategoriasCatalogo(token, 'filtro') : getTiposNegocio(token, seccion);
    peticion.then(o => { if (vigente) setOpciones(o); }).catch(() => {});
    return () => { vigente = false; };
  }, [token, seccion]);

  // El teclado sale cuando la pantalla ya está puesta: abrirlo mientras se
  // monta cambia el alto de toda la app a la vez y se trababa. Si llegó un
  // servicio ya escrito, no: lo primero es ver los resultados.
  useEffect(() => {
    if (consultaInicial) return;
    const t = setTimeout(() => buscadorRef.current?.focus(), 80);
    return () => clearTimeout(t);
  }, [consultaInicial]);

  /** Salir: primero baja el teclado y luego vuelve, para no hacer las dos cosas a la vez. */
  const salir = useCallback(() => {
    if (!Keyboard.isVisible()) {
      navigation.goBack();
      return;
    }
    let salio = false;
    const volver = () => {
      if (salio) return;
      salio = true;
      sub.remove();
      clearTimeout(respaldo);
      navigation.goBack();
    };
    const sub = Keyboard.addListener('keyboardDidHide', volver);
    // Si el aviso no llega, no se queda trabada la flecha.
    const respaldo = setTimeout(volver, 400);
    Keyboard.dismiss();
  }, [navigation]);

  // El botón atrás de Android hace lo mismo que la flecha. Con el teclado
  // abierto, Android lo usa primero para bajarlo.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      salir();
      return true;
    });
    return () => sub.remove();
  }, [salir]);

  /** Lo que se le pide a la API para un texto, con los filtros de ahora. */
  const pedir = useCallback(
    (texto: string) => {
      const plan = planBusqueda(seccion, modo, texto, filtroId, soloAbiertos);
      if (!plan) return Promise.resolve({ plan, negocios: [] as NegocioLista[], hallados: [] as ProductoConNegocio[] });
      const filtros: FiltrosBusqueda = {
        abierto: soloAbiertos,
        categoriaCatalogoId: seccion === 'productos' ? filtroId : null,
        porNombre: plan.porNombre,
      };
      const tipoId = seccion === 'servicios' ? filtroId : null;
      return Promise.all([
        plan.negocios
          ? getNegocios(token, texto || undefined, 1, tipoId, seccion, filtros).then(p => p.negocios)
          : Promise.resolve([] as NegocioLista[]),
        plan.productos
          ? buscarProductos(token, texto, null, plan.todosProductos, filtros)
          : Promise.resolve([] as ProductoConNegocio[]),
      ]).then(([halladosNegocios, hallados]) => ({ plan, negocios: halladosNegocios, hallados }));
    },
    [token, seccion, modo, filtroId, soloAbiertos],
  );

  const cargar = useCallback(
    (texto: string, refresco = false) => {
      const t = texto.trim();
      const turno = ++ultimaPeticion.current;
      refresco ? setRefrescando(true) : setCargando(true);
      setError(null);
      pedir(t)
        .then(r => {
          if (turno !== ultimaPeticion.current) return;
          setNegocios(r.negocios);
          setProductos(r.hallados);
          setVista({ consulta: t, plan: r.plan });
        })
        .catch(e => {
          if (turno === ultimaPeticion.current) setError(messageFromError(e));
        })
        .finally(() => {
          if (turno !== ultimaPeticion.current) return;
          setCargando(false);
          setRefrescando(false);
        });
    },
    [pedir],
  );

  // Trae de nuevo los resultados en pantalla, sin indicadores ni avisos de
  // error, para que un negocio que abre o cierra cambie solo.
  usePolling(() => {
    if (cargando || refrescando || !vista.plan) return;
    const turno = ultimaPeticion.current;
    pedir(vista.consulta)
      .then(r => {
        if (turno !== ultimaPeticion.current) return;
        setNegocios(r.negocios);
        setProductos(r.hallados);
      })
      .catch(() => {});
  }, REFRESCO_NEGOCIOS, ['negocio', 'catalogo', 'resenas']);

  // Solo el teclado espera a que dejen de escribir; los filtros son inmediatos.
  useLectura(() => {
    const espera = busqueda === ultimaBusqueda.current ? 0 : ESPERA_BUSQUEDA;
    ultimaBusqueda.current = busqueda;
    const t = setTimeout(() => cargar(busqueda), espera);
    return () => clearTimeout(t);
  }, [busqueda, cargar]);

  /** Otro filtro es otra lista: no se deja ver la anterior mientras llega. */
  function alCambiarFiltro() {
    setNegocios([]);
    setProductos([]);
  }

  function elegirFiltro(id: number | null) {
    alCambiarFiltro();
    setFiltroId(id);
  }

  // «Todo», «Negocios» o «Productos»: siempre uno elegido, como un selector.
  function elegirModo(nuevo: Modo) {
    if (nuevo === modo) return;
    alCambiarFiltro();
    setModo(nuevo);
  }

  function elegirAbiertos(valor: boolean) {
    if (valor === soloAbiertos) return;
    alCambiarFiltro();
    setSoloAbiertos(valor);
  }

  function quitarFiltros() {
    alCambiarFiltro();
    setFiltroId(null);
    setModo('todo');
    setSoloAbiertos(false);
  }

  const reducido = useReducirMovimiento();
  // Dónde termina la cabecera: por debajo de ella pasan los resultados.
  const altoCabecera = useRef(0);
  // La tienda no maneja el teclado como esta pantalla: se baja antes de ir.
  const abrirNegocio = (n: NegocioLista, foto: FotoOrigen) => {
    Keyboard.dismiss();
    adelantarTienda(token, n.id, seccion);
    const abrir = (vuelo: boolean) =>
      navigation.navigate('Negocio', { id: n.id, nombre: n.nombre, imagen: n.imagen, seccion, previa: previaTienda(n), ...(vuelo && { vuelo }) });
    if (reducido) {
      abrir(false);
      return;
    }
    volarPortada({
      id: n.id,
      uri: imagenUrl(n.imagen),
      icono: ICONO_TIENDA_HALLADA,
      foto,
      altoBarra: insets.top + ALTO_CONTENIDO_HEADER,
      tapaLista: insets.top + altoCabecera.current,
      radio: RADIO_FOTO_HALLADA,
      remedir: true,
      abrir,
    });
  };

  /** Un producto abre su vista previa en un modal (solo para mirar), no la tienda entera. */
  const [previa, setPrevia] = useState<{ producto: ProductoConNegocio; foto: FotoOrigen } | null>(null);
  // La foto de la tarjeta tocada está en el modal: viaja hasta él y regresa al cerrarlo.
  const [fotoFuera, setFotoFuera] = useState(false);
  const abrirProducto = (producto: ProductoConNegocio, foto: FotoOrigen) => {
    Keyboard.dismiss();
    setPrevia({ producto, foto });
  };
  const cerrarPrevia = () => {
    setPrevia(null);
    setFotoFuera(false);
  };
  /**
   * Desde la vista previa, a la tienda con el producto resaltado. El modal se
   * cierra antes: si no, su botón atrás seguiría atento encima de la tienda.
   */
  const pedirEnTienda = (n: { id: number; nombre: string }, productoId: number) => {
    cerrarPrevia();
    navigation.navigate('Negocio', { id: n.id, nombre: n.nombre, productoId, seccion: 'productos' });
  };

  const filtrosPuestos = modo !== 'todo' || soloAbiertos || filtroId != null;
  const nombreFiltro = (filtroId != null && opciones.find(o => o.id === filtroId)?.nombre) || TODAS;
  const botonCategoria = (abierto: boolean, onPress: () => void) => (
    <PildoraCategoria texto={nombreFiltro} activa={filtroId != null} abierto={abierto} onPress={onPress} />
  );
  const opcionElegida = opciones.find(o => o.id === filtroId) ?? null;
  const placeholder =
    seccion === 'servicios'
      ? 'Busca negocios o servicios'
      : modo === 'negocios'
        ? 'Busca negocios por su nombre'
        : modo === 'productos'
          ? 'Busca productos'
          : 'Busca negocios o productos';

  function vacio() {
    if (!vista.plan) {
      return {
        titulo: '¿Qué buscas?',
        detalle: seccion === 'servicios'
          ? 'Escribe el nombre de un negocio o un servicio, o elige un filtro.'
          : 'Escribe el nombre de un negocio o un producto, o elige un filtro.',
      };
    }
    if (vista.consulta) {
      return {
        titulo: `No encontramos "${vista.consulta}"`,
        detalle: filtrosPuestos ? 'Prueba con otro nombre o quita algún filtro.' : 'Prueba con otro nombre o producto.',
      };
    }
    const que = modo === 'productos' ? 'productos' : 'negocios';
    if (soloAbiertos) {
      return { titulo: `No hay ${que} abiertos ahora${opcionElegida ? ` en ${opcionElegida.nombre}` : ''}`, detalle: null };
    }
    return { titulo: opcionElegida ? `Aún no hay ${que} en ${opcionElegida.nombre}` : `Aún no hay ${que}`, detalle: null };
  }
  const aviso = vacio();

  return (
    <View style={styles.container}>
      {/* Bajo la hora y la batería, el color de la barra de la app: así los
          íconos claros se leen también de día. */}
      <View style={[styles.franjaEstado, { height: insets.top }]} />

      <View
        style={styles.cabecera}
        onLayout={e => {
          altoCabecera.current = e.nativeEvent.layout.height;
        }}>
        <PressableScale
          style={styles.atras}
          scaleTo={0.9}
          onPress={salir}
          accessibilityRole="button"
          accessibilityLabel="Volver">
          <Icon name="atras" size={22} color={c.textStrong} />
        </PressableScale>
        <BordeDestello radio={24} style={styles.buscador} contenidoStyle={styles.buscadorContenido}>
          <Icon name="lupa" size={18} color={c.muted} />
          <TextInput
            ref={buscadorRef}
            style={styles.buscadorTexto}
            value={busqueda}
            onChangeText={setBusqueda}
            placeholder={placeholder}
            placeholderTextColor={c.mutedSoft}
            autoCapitalize="none"
            returnKeyType="search"
          />
          {busqueda.length > 0 && (
            <TouchableOpacity onPress={() => setBusqueda('')} hitSlop={10} accessibilityLabel="Borrar búsqueda">
              <Icon name="cerrar" size={16} color={c.muted} />
            </TouchableOpacity>
          )}
        </BordeDestello>
      </View>

      <FlatList<Fila>
        style={styles.lista}
        data={filas}
        keyExtractor={fila => fila.key}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        // Lo que tapa el teclado, menos la barra de navegación que la
        // pantalla ya deja libre.
        contentContainerStyle={{ paddingBottom: 24 + Math.max(0, altoTeclado - insets.bottom) }}
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={() => cargar(busqueda, true)}
            colors={[c.accent]}
            tintColor={c.accent}
          />
        }
        ListHeaderComponent={
          <View>
            {/* Cada grupo en su fila, con su título: qué buscar y qué mostrar. */}
            {seccion === 'productos' && (
              <FilaFiltros titulo="Buscar">
                <SelectorSegmentos opciones={OPCIONES_MODO} valor={modo} onCambiar={elegirModo} />
              </FilaFiltros>
            )}
            {!!auth && (
              <FilaFiltros titulo="Mostrar">
                <SelectorSegmentos opciones={OPCIONES_ABIERTOS} valor={soloAbiertos} onCambiar={elegirAbiertos} />
              </FilaFiltros>
            )}
            {opciones.length > 0 && (
              // Una sola píldora: abre la lista, la píldora de la lista baja hasta
              // la categoría tocada, se recoge y aquí queda la elegida.
              <FilaFiltros titulo="Categorías">
                <MenuDesplegable
                  icono="etiqueta"
                  etiqueta={`Categoría: ${nombreFiltro}`}
                  ancho={260}
                  alinear="izquierda"
                  estilo={styles.menuCategoria}
                  boton={botonCategoria}
                  renglones={elegir => [
                    <OpcionesUnaSola<number | null>
                      elegir={elegir}
                      opciones={[{ valor: null, titulo: TODAS }, ...opciones.map(o => ({ valor: o.id, titulo: o.nombre }))]}
                      elegida={filtroId}
                      onElegir={elegirFiltro}
                    />,
                  ]}
                />
              </FilaFiltros>
            )}
            {cargando && filas.length === 0 && <CargaMascota accion="buscar" texto="Buscando resultados" compacto />}
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </View>
        }
        ListEmptyComponent={
          !cargando && !error ? (
            <SinResultados
              titulo={aviso.titulo}
              detalle={aviso.detalle}
              accion={vista.plan && filtrosPuestos ? 'Quitar filtros' : null}
              onAccion={quitarFiltros}
            />
          ) : null
        }
        renderItem={({ item, index }) => {
          switch (item.tipo) {
            case 'titulo':
              return (
                <View style={styles.seccionFila}>
                  <Text style={styles.seccion}>{item.texto}</Text>
                  <View style={styles.cuenta}>
                    <Text style={styles.cuentaTxt}>{item.cantidad}</Text>
                  </View>
                </View>
              );
            case 'negocio':
              return (
                <TarjetaNegocio
                  id={item.negocio.id}
                  imagen={item.negocio.imagen}
                  nombre={item.negocio.nombre}
                  linea={metaNegocio(item.negocio, seccion === 'productos')}
                  detalle={item.negocio.abierto || item.negocio.limitado
                    ? null
                    : [item.negocio.estado_texto ?? 'Cerrado', item.negocio.abre_texto].filter(Boolean).join(' · ')}
                  abierto={item.negocio.abierto}
                  resenas={item.negocio.resenas}
                  index={index}
                  onPress={foto => abrirNegocio(item.negocio, foto)}
                />
              );
            case 'productos':
              return (
                <View style={styles.filaGrid}>
                  {item.productos.map(p => (
                    <TarjetaProducto
                      key={p.id}
                      producto={p}
                      tienda={p.negocio.abierto || p.limitado ? p.negocio.nombre : `${p.negocio.nombre} · ${p.negocio.estado_texto ?? 'Cerrado'}`}
                      cerrada={!p.negocio.abierto && !p.limitado}
                      index={index}
                      fotoFuera={fotoFuera && previa?.producto.id === p.id}
                      onPress={foto => abrirProducto(p, foto)}
                    />
                  ))}
                  {item.productos.length < 2 && <View style={styles.celdaVacia} />}
                </View>
              );
          }
        }}
      />
      {previa && (
        <VistaPreviaProducto
          key={previa.producto.id}
          producto={previa.producto}
          foto={previa.foto}
          onFotoFuera={setFotoFuera}
          onCerrar={cerrarPrevia}
          onIrATienda={pedirEnTienda}
        />
      )}
    </View>
  );
}

/**
 * Botón de la categoría: dice cuál está puesta («Todas» si ninguna) y se
 * oscurece cuando hay una. El fondo oscuro va en una vista siempre montada que
 * solo cambia de opacidad (Android deja sin esquinas un fondo agregado después).
 */
function PildoraCategoria({
  texto,
  activa,
  abierto,
  onPress,
}: {
  texto: string;
  activa: boolean;
  abierto: boolean;
  onPress: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const tinta = activa ? c.onBrand : c.textStrong;
  return (
    <PressableScale
      style={styles.pildoraCategoria}
      scaleTo={0.95}
      hitSlop={{ top: 4, bottom: 4 }}
      accessibilityRole="button"
      accessibilityLabel={`Categoría: ${texto}`}
      accessibilityState={{ expanded: abierto }}
      onPress={onPress}>
      <View pointerEvents="none" style={[styles.pildoraCategoriaFondo, { opacity: activa ? 1 : 0 }]} />
      <Icon name="etiqueta" size={15} color={activa ? c.onBrand : c.muted} strokeWidth={2} />
      <Text style={[styles.pildoraCategoriaTxt, { color: tinta }]} numberOfLines={1}>
        {texto}
      </Text>
      <View style={abierto ? styles.flechaArriba : styles.flechaAbajo}>
        <Icon name="chevron" size={13} color={activa ? c.onBrand : c.muted} strokeWidth={2.4} />
      </View>
    </PressableScale>
  );
}

/** Un grupo de filtros: el título pequeño encima y el control a todo el ancho. */
function FilaFiltros({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.filaFiltros}>
      <Text style={styles.filaTitulo}>{titulo}</Text>
      {children}
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  franjaEstado: { backgroundColor: c.header },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 10, paddingRight: 20, paddingVertical: 12 },
  atras: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  // El borde y el fondo los pone BordeDestello.
  buscador: { flex: 1, height: 48 },
  buscadorContenido: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 15 },
  buscadorTexto: {
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    fontSize: 15,
    color: c.textStrong,
    fontFamily: font.regular,
  },
  lista: { flex: 1 },
  filaFiltros: { paddingHorizontal: 20, marginBottom: 14 },
  filaTitulo: { color: c.muted, fontFamily: font.semibold, fontSize: 13, marginBottom: 7 },
  // El botón medido abraza la píldora: el menú se ancla a ella, no a la fila.
  menuCategoria: { alignSelf: 'flex-start', maxWidth: '100%' },
  pildoraCategoria: {
    height: 42,
    maxWidth: '100%',
    borderRadius: 21,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    overflow: 'hidden',
    ...shadow.low,
  },
  pildoraCategoriaFondo: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 21,
    backgroundColor: c.brand,
  },
  pildoraCategoriaTxt: { flexShrink: 1, fontFamily: font.semibold, fontSize: 14 },
  flechaAbajo: { transform: [{ rotate: '90deg' }] },
  flechaArriba: { transform: [{ rotate: '-90deg' }] },
  seccionFila: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, marginTop: 20, marginBottom: 14 },
  seccion: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 18 },
  cuenta: {
    minWidth: 24,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 7,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface2,
  },
  cuentaTxt: { color: c.muted, fontFamily: font.semibold, fontSize: 12 },
  filaGrid: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, marginBottom: 12 },
  celdaVacia: { flex: 1 },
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
