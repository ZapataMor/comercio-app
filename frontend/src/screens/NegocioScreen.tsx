import ImagenConCarga from '../components/ImagenConCarga';
import { abrirTienda } from '../abrirTienda';
import CargaMascota from '../components/mascota/CargaMascota';
import { useLectura } from '../useLectura';
import ErrorCarga from '../components/ErrorCarga';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { HeaderHeightContext } from '@react-navigation/elements';
import { EdgeInsets, SafeAreaInsetsContext } from 'react-native-safe-area-context';
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  GestureResponderEvent,
  Modal,
  ScrollView,
  Text,
  View,
} from 'react-native';
import {
  direccionConBarrio,
  getCatalogo,
  getEstadoNegocio,
  getRecetasPreferidas,
  imagenTarjetaUrl,
  imagenUrl,
  Negocio,
  PaginacionCatalogo,
  Producto,
  RecetaPreferida,
  registrarVisita,
  SeccionTienda,
  Servicio,
} from '../api';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import FichaProducto from '../components/FichaProducto';
import { MedirTarjeta, useFlyToCart } from '../components/FlyToCart';
import { FotoOrigen } from '../components/FotoViajera';
import Icon from '../components/Icon';
import BotonesContacto from '../components/BotonesContacto';
import RecetasPreferidas from '../components/RecetasPreferidas';
import { PuntajeResenas } from '../components/Resenas';
import { BordeSuperiorDestello } from '../components/BordeSuperiorDestello';
import { DatoFicha, datoResenas, Descripcion, Etiquetas, FichaDatos, TituloSeccion } from '../components/FichaDatos';
import { avisarDesplazamiento } from '../encogerAlDesplazar';
import { RootStackParamList } from '../navTypes';
import { cop, precioDe, sePersonaliza } from '../opcionesProducto';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { messageFromError } from '../formErrors';
import { Objetivo } from '../tutorial/Objetivo';
import { useAgregarAlCarrito } from '../useAgregarAlCarrito';
import { useExigirCuenta } from '../useExigirCuenta';
import { useTarifaDomicilio } from '../useTarifaDomicilio';
import { FONDO_VIDRIO_NEGOCIO } from '../fondosVidrio';
import { VeloBarraEstado } from '../components/BarraVidrioNegocio';
import {
  ALTO_PORTADA,
  avisarPortada,
  avisarTiendaAparece,
  EscenaTienda,
  HOJA_SOBRE_PORTADA,
  olvidarPortada,
  regresarPortada,
  SeVaAlVolver,
  useEscenaEnMovimiento,
  usePortadaEnVuelo,
  useTiendaCerrando,
} from '../components/VueloPortada';
import { REFRESCO_NEGOCIOS, temasDelNegocio, useEnVivo, usePolling } from '../usePolling';
import { EspacioTecladoModal } from '../components/EspacioTeclado';
import { textoDuracion } from '../duracion';

type Props = NativeStackScreenProps<RootStackParamList, 'Negocio'>;

const COLUMNAS = 2;
/** En Jest el módulo está simulado sin contexto. */
const SIN_INSETS = React.createContext<EdgeInsets | null>(null);

type CatalogoFila =
  | { tipo: 'categoria'; key: string; nombre: string; cantidad: number }
  | { tipo: 'productos'; key: string; productos: Producto[] }
  | { tipo: 'servicios'; key: string; servicios: Servicio[] };

function categoriasNegocio(negocio: Negocio) {
  return negocio.categorias?.length ? negocio.categorias : negocio.categoria ? [negocio.categoria] : [];
}

/**
 * Agrupa por sección lo que ya se cargó. El servidor manda los productos
 * ordenados por sección, así que las páginas que llegan después siguen la
 * misma sección o empiezan la siguiente. `secciones` trae el total de cada
 * una: el título lo dice aunque falten páginas por cargar.
 */
function construirCatalogo(productos: Producto[], secciones: SeccionTienda[] | null): CatalogoFila[] {
  const grupos = new Map<string, Producto[]>();
  productos.forEach(producto => {
    const categoria = producto.categoria?.nombre?.trim() || 'Sin categoría';
    const grupo = grupos.get(categoria);
    if (grupo) grupo.push(producto);
    else grupos.set(categoria, [producto]);
  });
  const totales = new Map((secciones ?? []).map(sec => [sec.nombre?.trim() || 'Sin categoría', sec.cantidad]));
  // Un negocio sin categorías no necesita un título "Sin categoría".
  const sinTitulos = secciones
    ? secciones.length === 1 && !secciones[0].nombre
    : grupos.size === 1 && grupos.has('Sin categoría');

  return Array.from(grupos.entries()).flatMap(([categoria, items]) => {
    const filas: CatalogoFila[] = [];
    if (!sinTitulos) {
      filas.push({ tipo: 'categoria', key: `cat-${categoria}`, nombre: categoria, cantidad: totales.get(categoria) ?? items.length });
    }
    for (let i = 0; i < items.length; i += COLUMNAS) {
      const fila = items.slice(i, i + COLUMNAS);
      filas.push({ tipo: 'productos', key: `fila-${fila[0].id}`, productos: fila });
    }
    return filas;
  });
}

function anexar<T extends { id: number }>(actuales: T[], siguientes: T[]) {
  const vistos = new Set(actuales.map(item => item.id));
  return [...actuales, ...siguientes.filter(item => !vistos.has(item.id))];
}

type TarjetaProps = {
  producto: Producto;
  destacado: boolean;
  /** La tienda está abierta: si no, el botón dice `textoCerrado`. */
  abierto: boolean;
  /** «Cerrado» o «Almorzando». */
  textoCerrado: string;
  /** Su foto está en la ficha (useVueloFoto): aquí queda el puesto vacío. */
  fotoFuera: boolean;
  /** Abre la ficha: ahí se ve todo y se elige lo que tenga. `foto` viaja hasta ella. */
  onVer: (medir: MedirTarjeta, foto: FotoOrigen) => void;
  /**
   * «Agregar»: directo al carrito, o a la ficha si hay algo que elegir.
   * `medir` da la posición de la tarjeta: el muñequito aparece a su lado.
   */
  onAgregar: (e: GestureResponderEvent, medir: MedirTarjeta, foto: FotoOrigen) => void;
};

function TarjetaProducto({ producto, destacado, abierto, textoCerrado, fotoFuera, onVer, onAgregar }: TarjetaProps) {
  const { c } = useTheme();
  const styles = useStyles();
  const uri = imagenTarjetaUrl(producto);
  const tarjetaRef = useRef<View>(null);
  const medir = useCallback<MedirTarjeta>(cb => {
    const vista = tarjetaRef.current;
    if (!vista) {
      cb(null);
      return;
    }
    vista.measureInWindow((x, y, w, h) => cb(Number.isFinite(x) ? { x, y, w, h } : null));
  }, []);
  const fotoRef = useRef<View>(null);
  const aspecto = useRef<number | null>(null);
  const foto = (): FotoOrigen => ({
    medir: listo => fotoRef.current?.measureInWindow((x, y, ancho, alto) => ancho > 0 && listo({ x, y, ancho, alto })),
    aspecto: aspecto.current,
    opacidad: 1,
  });

  return (
    // El borde siempre puesto (Android): el resaltado solo cambia su color.
    <View ref={tarjetaRef} style={[styles.tarjeta, destacado && styles.tarjetaDestacada]} collapsable={false}>
      <PressableScale
        style={styles.tarjetaToque}
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityLabel={`Ver ${producto.nombre}`}
        onPress={() => onVer(medir, foto())}>
        <View ref={fotoRef} collapsable={false} style={styles.foto}>
          {uri ? (
            <ImagenConCarga
              source={{ uri }}
              resizeMethod="resize"
              style={[styles.fotoImagen, { opacity: fotoFuera ? 0 : 1 }]}
              resizeMode="cover"
              onLoad={e => {
                const { width, height } = e.nativeEvent?.source ?? {};
                if (width && height) aspecto.current = width / height;
              }}
            />
          ) : (
            <View style={{ opacity: fotoFuera ? 0 : 1 }}>
              <Icon name="caja" size={30} color={c.mutedSoft} />
            </View>
          )}
          {destacado ? (
            <View style={[styles.sello, styles.selloBuscado]}>
              <Icon name="lupa" size={11} color={c.onBrand} strokeWidth={2.4} />
              <Text style={styles.selloBuscadoTxt}>Lo buscaste</Text>
            </View>
          ) : producto.domicilio === false ? (
            <View style={styles.sello}>
              <Icon name="tienda" size={11} color={c.muted} strokeWidth={2.2} />
              <Text style={styles.selloTxt}>Solo para recoger</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.tarjetaTexto}>
          <Text style={styles.nombre} numberOfLines={2}>{producto.nombre}</Text>
          <Text style={styles.precio} numberOfLines={1}>{precioDe(producto)}</Text>
          <PuntajeResenas resenas={producto.resenas} size={11.5} style={styles.puntaje} />
        </View>
      </PressableScale>
      <PressableScale
        style={[styles.agregar, !abierto && styles.agregarCerrado]}
        scaleTo={0.95}
        accessibilityRole="button"
        accessibilityLabel={abierto ? `Agregar ${producto.nombre} al carrito` : `${producto.nombre}: ${textoCerrado.toLowerCase()}`}
        onPress={e => onAgregar(e, medir, foto())}>
        {abierto ? (
          <>
            <Icon name="mas" size={15} color={c.onAccent} strokeWidth={2.4} />
            <Text style={styles.agregarTxt}>Agregar</Text>
          </>
        ) : (
          <Text style={styles.agregarCerradoTxt}>{textoCerrado}</Text>
        )}
      </PressableScale>
    </View>
  );
}

/** El puesto de los primeros productos mientras llega el catálogo. */
function CatalogoCargando() {
  const styles = useStyles();
  return (
    <View accessible accessibilityLabel="Abriendo el catálogo">
      <View style={[styles.seccion, styles.tituloCargando]} />
      <View style={styles.fila}>
        <View style={[styles.tarjeta, styles.tarjetaCargando]}><View style={styles.foto} /></View>
        <View style={[styles.tarjeta, styles.tarjetaCargando]}><View style={styles.foto} /></View>
      </View>
    </View>
  );
}

export default function NegocioScreen({ navigation, route }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  // La barra es transparente: la portada empieza detrás de ella.
  const altoBarra = useContext(HeaderHeightContext) ?? 0;
  const portadaAlta = { height: ALTO_PORTADA + altoBarra, paddingTop: altoBarra };
  const { auth } = useAuth();
  const { volar } = useFlyToCart();
  const toast = useToast();
  // Sin cuenta también se mira la tienda (vacío = petición sin sesión).
  const token = auth?.token ?? '';
  const { id, nombre, productoId, servicioId, seccion = 'productos' } = route.params;
  const agregar = useAgregarAlCarrito(id, nombre);
  const exigirCuenta = useExigirCuenta();
  const [negocio, setNegocio] = useState<Negocio | null>(route.params.previa ?? null);
  const [productos, setProductos] = useState<Producto[]>([]);
  // La tienda llega de PRODUCTOS_POR_PAGINA en PRODUCTOS_POR_PAGINA: se cargan más al bajar.
  const [paginacion, setPaginacion] = useState<PaginacionCatalogo | null>(null);
  const [secciones, setSecciones] = useState<SeccionTienda[] | null>(null);
  const [cargandoMas, setCargandoMas] = useState(false);
  const cargandoMasRef = useRef(false);
  // Páginas que ya se ven: al refrescar en vivo se traen todas, para que la lista no se recorte.
  const paginasCargadas = useRef(1);
  // Desde la búsqueda, incluye hasta la página de la coincidencia una sola vez.
  const buscar = useRef({ productoId, servicioId });
  const turnoCatalogo = useRef(0);
  const leyendoCatalogo = useRef(false);
  const avisoPendiente = useRef(false);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [servicioSeleccionado, setServicioSeleccionado] = useState<Servicio | null>(null);
  const [recetas, setRecetas] = useState<RecetaPreferida[]>([]);
  // Producto abierto en la ficha (modal). La ficha sigue al catálogo en vivo:
  // si el producto ya no está, se queda con lo último que se vio y lo dice.
  const [ficha, setFicha] = useState<Producto | null>(null);
  // Tarjeta desde la que se abrió la ficha (para lanzar desde su lado).
  const [medirFicha, setMedirFicha] = useState<MedirTarjeta | undefined>(undefined);
  // La foto de esa tarjeta, que viaja a la ficha; `fotoFuera`: ya no está en la tarjeta.
  const [fotoFicha, setFotoFicha] = useState<FotoOrigen | undefined>(undefined);
  const [fotoFuera, setFotoFuera] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Desde Explorar la foto llega volando y, al volver, regresa a su tarjeta (VueloPortada).
  const portadaEnVuelo = usePortadaEnVuelo(id);
  const escenaEnMovimiento = useEscenaEnMovimiento(id);
  // Al volver, los detalles siguen bajando hasta salir de la pantalla y se ve la lista detrás.
  const cerrando = useTiendaCerrando(id);
  const insetAbajo = useContext(SafeAreaInsetsContext ?? SIN_INSETS)?.bottom ?? 0;
  const seCerraba = useRef(false);
  useEffect(() => {
    if (!cerrando && !seCerraba.current) return;
    seCerraba.current = cerrando;
    navigation.setOptions({
      contentStyle: { backgroundColor: cerrando ? 'transparent' : c.bg, paddingBottom: insetAbajo },
    });
  }, [cerrando, navigation, insetAbajo, c.bg]);
  const desplazado = useRef(0);
  const conFicha = useRef(false);
  conFicha.current = !!ficha;
  useEffect(() => {
    const quitar = navigation.addListener?.('beforeRemove', e => {
      const { action } = e.data;
      if (action.type !== 'GO_BACK' || conFicha.current) return;
      // La tienda se cierra un momento después, cuando la foto y los detalles ya van bajando.
      const cerrar = () => navigation.isFocused() && navigation.dispatch(action);
      if (regresarPortada(id, desplazado.current, cerrar)) e.preventDefault();
    });
    const quitarAparece = navigation.addListener?.('transitionStart', e => {
      if (!e.data.closing) avisarTiendaAparece(id);
    });
    return () => {
      quitar?.();
      quitarAparece?.();
      olvidarPortada(id);
    };
  }, [navigation, id]);
  // Sin catálogo no hay cabecera adonde llegar.
  useEffect(() => {
    if (error) olvidarPortada(id);
  }, [id, error]);
  // Con el catálogo, la cabecera carga su foto y releva a la que voló; si no carga, igual sigue.
  const conCabecera = !!negocio;
  const conPortada = !!negocio?.imagen;
  useEffect(() => {
    if (!conCabecera) return;
    const tope = setTimeout(() => avisarPortada(id), conPortada ? 1500 : 0);
    return () => clearTimeout(tope);
  }, [id, conCabecera, conPortada]);
  const catalogo = useMemo<CatalogoFila[]>(() => seccion === 'servicios'
    ? Array.from({ length: Math.ceil(servicios.length / COLUMNAS) }, (_, i) => ({
        tipo: 'servicios',
        key: `servicios-${servicios[i * COLUMNAS].id}`,
        servicios: servicios.slice(i * COLUMNAS, (i + 1) * COLUMNAS),
      }))
    : construirCatalogo(productos, secciones), [productos, servicios, seccion, secciones]);
  // El tutorial señala la primera fila del catálogo.
  const primeraFila = catalogo.findIndex(f => f.tipo !== 'categoria');
  const listaRef = useRef<FlatList<CatalogoFila>>(null);
  const negocioAbierto = negocio?.activo !== false;

  const cargarCatalogo = useCallback(
    () => {
      const turno = ++turnoCatalogo.current;
      leyendoCatalogo.current = true;
      const paginas = paginasCargadas.current;
      return abrirTienda(token, id, { seccion, paginas, ...buscar.current }).then(r => {
        if (turno !== turnoCatalogo.current) return;
        buscar.current = { productoId: undefined, servicioId: undefined };
        paginasCargadas.current = r.paginacion?.pagina ?? 1;
        setServicios(r.servicios ?? []);
        setNegocio(r.negocio);
        setProductos(r.productos);
        setPaginacion(r.paginacion);
        setSecciones(r.secciones);
        setError(null);
      }).finally(() => {
        if (turno === turnoCatalogo.current) leyendoCatalogo.current = false;
      });
    },
    [token, id, seccion],
  );

  /** Al acercarse al final de la lista: la página que sigue. */
  const cargarMas = useCallback(() => {
    if (!paginacion || paginacion.pagina >= paginacion.ultima_pagina || cargandoMasRef.current) return;
    cargandoMasRef.current = true;
    setCargandoMas(true);
    // Si el cliente baja durante un refresco, invalidar esa respuesta corta
    // y repetir el refresco incluyendo la página que acaba de pedir.
    if (leyendoCatalogo.current) avisoPendiente.current = true;
    leyendoCatalogo.current = false;
    const turno = ++turnoCatalogo.current;
    getCatalogo(token, id, { seccion, pagina: paginacion.pagina + 1 })
      .then(r => {
        if (turno !== turnoCatalogo.current) return;
        paginasCargadas.current = r.paginacion?.pagina ?? paginasCargadas.current;
        if (seccion === 'servicios') setServicios(prev => anexar(prev, r.servicios));
        else setProductos(prev => anexar(prev, r.productos));
        setPaginacion(r.paginacion);
        setSecciones(r.secciones);
      })
      .catch(() => {})
      .finally(() => {
        cargandoMasRef.current = false;
        setCargandoMas(false);
      });
  }, [seccion, paginacion, token, id]);

  // Es una recomendación: si no carga, el catálogo sigue igual.
  const cargarRecetas = useCallback(() => {
    if (seccion === 'servicios' || !token) { setRecetas([]); return; }
    getRecetasPreferidas(token, id)
      .then(setRecetas)
      .catch(() => {});
  }, [token, id, seccion]);

  // La primera solicitud debe ser la que desbloquea la pantalla, también
  // al entrar desde la búsqueda o el mapa, sin una petición adelantada.
  useLectura(() => {
    let vigente = true;
    cargarCatalogo()
      .catch(e => {
        if (!vigente) return;
        // Sin catálogo no vale lo que traía la tarjeta: el refresco vuelve a pedirlo todo.
        setNegocio(null);
        setError(messageFromError(e));
      })
      .finally(() => { if (vigente) setCargando(false); });
    cargarRecetas();
    return () => { vigente = false; };
  }, [cargarCatalogo, cargarRecetas]);

  const domicilio = useTarifaDomicilio(seccion === 'productos');

  // Entrar a la tienda cuenta como una visita (la ve su administrador en
  // «Mi tienda»). Una sola vez por entrada: refrescar el catálogo no suma.
  // Sin cuenta no se cuenta: las visitas son de personas distintas.
  useEffect(() => {
    if (!token) return;
    registrarVisita(token, id).catch(() => {});
  }, [token, id]);

  // Si el negocio abre o cierra se nota aquí mismo (al instante con el aviso en
  // vivo; si no, con el respaldo): solo se toca su estado. Si la primera carga
  // falló no hay nada que actualizar: se reintenta hasta lograrla.
  usePolling(() => {
    if (cargando) return;
    if (!negocio) {
      cargarCatalogo()
        .then(cargarRecetas)
        .catch(() => {});
      return;
    }
    getEstadoNegocio(token, id)
      .then(estado => setNegocio(n => {
        if (!n || (n.activo === estado.activo && n.estado_texto === estado.estado_texto
          && n.abre_texto === estado.abre_texto && n.horario_hoy === estado.horario_hoy)) return n;
        return { ...n, ...estado };
      }))
      .catch(() => {});
  }, REFRESCO_NEGOCIOS, temasDelNegocio(['negocio'], id));

  // El negocio cambia un precio, agota un producto o le llega una reseña: el
  // catálogo que mira el cliente se pone al día solo.
  useEnVivo(temasDelNegocio(['catalogo', 'resenas'], id), () => {
    if (cargando || cargandoMasRef.current) {
      avisoPendiente.current = true;
      return;
    }
    cargarCatalogo().catch(() => {});
  });
  useEffect(() => {
    if (cargando || cargandoMas || !avisoPendiente.current) return;
    avisoPendiente.current = false;
    cargarCatalogo().catch(() => {});
  }, [cargando, cargandoMas, cargarCatalogo]);

  // Si llegamos desde una búsqueda de producto (o la lista de una sección de
  // servicios), hacemos scroll hasta él una vez
  // que el catálogo cargó, para mostrarlo resaltado dentro de la lista. Solo la
  // primera vez: si el catálogo se actualiza en vivo, la lista no salta.
  const yaResaltado = useRef(false);
  useEffect(() => {
    if ((productoId == null && servicioId == null) || catalogo.length === 0 || yaResaltado.current) return;
    const indice = catalogo.findIndex(
      fila =>
        (fila.tipo === 'productos' && fila.productos.some(p => p.id === productoId)) ||
        (fila.tipo === 'servicios' && fila.servicios.some(s => s.id === servicioId)),
    );
    if (indice < 0) return;
    const t = setTimeout(() => {
      yaResaltado.current = true;
      listaRef.current?.scrollToIndex({ index: indice, viewPosition: 0.3, animated: true });
    }, 350);
    return () => clearTimeout(t);
  }, [productoId, servicioId, catalogo]);

  function verProducto(p: Producto, medir?: MedirTarjeta, foto?: FotoOrigen) {
    setMedirFicha(() => medir);
    setFotoFicha(foto);
    setFotoFuera(false);
    setFicha(p);
  }

  /** Lo que se le dice al cliente si quiere pedir con la tienda cerrada. */
  function avisarCerrado() {
    toast.info(
      negocio?.estado_texto === 'Almorzando' ? 'La tienda está almorzando' : 'La tienda está cerrada',
      `${negocio?.abre_texto ? `${negocio.abre_texto}. ` : ''}Puedes mirar los productos, pero aún no puedes pedir.`,
    );
  }

  /**
   * «Agregar» desde la tarjeta: si el producto no tiene nada que elegir entra
   * directo (con el paquetito que vuela al carrito); si tiene (talla, peso,
   * ingredientes, extras), se abre su ficha para elegir.
   */
  function agregarDesdeTarjeta(p: Producto, e: GestureResponderEvent, medir: MedirTarjeta, foto: FotoOrigen) {
    if (!negocioAbierto) {
      avisarCerrado();
      return;
    }
    if (sePersonaliza(p)) {
      verProducto(p, medir, foto);
      return;
    }
    const desde = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
    agregar(p, { alAgregar: () => volar(desde, imagenTarjetaUrl(p), { medirTarjeta: medir }) });
  }

  /**
   * Una receta preferida ya trae lo suyo elegido y entra directo al carrito.
   * Los productos del catálogo se agregan desde su ficha.
   */
  function agregarReceta(receta: RecetaPreferida, e: GestureResponderEvent) {
    if (!negocioAbierto) {
      avisarCerrado();
      return;
    }
    // Desde el punto del toque salta el paquetito que vuela hasta Carrito.
    const desde = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
    agregar(receta.producto, { opciones: receta.opciones, alAgregar: () => volar(desde, imagenUrl(receta.producto.imagen)) });
  }

  /** La foto y los detalles, y lo que se ve a través de la barra de arriba y de los botones flotantes (vidrio). */
  const escena = (detalles: React.ReactElement) => (
    <View nativeID={FONDO_VIDRIO_NEGOCIO} collapsable={false} style={[styles.container, cerrando && styles.sinFondo]}>
      <EscenaTienda id={id}>{detalles}</EscenaTienda>
    </View>
  );

  // Desde Explorar ya se sabe lo de la cabecera: la tienda sale completa y solo faltan sus productos.
  if (cargando && !negocio) {
    const previa = imagenUrl(route.params.imagen);
    if (!previa) {
      return (
        <View style={[styles.container, { paddingTop: altoBarra }]}>
          <Text style={[styles.titulo, styles.nombrePrevio]} numberOfLines={2}>{nombre}</Text>
          <CargaMascota accion="buscar" texto="Abriendo el catálogo" compacto />
        </View>
      );
    }
    return (
      <>
        {escena(
          <View>
            <View style={[styles.portada, portadaAlta, portadaEnVuelo && styles.sinFondo]}>
              {!portadaEnVuelo && (
                <ImagenConCarga source={{ uri: previa }} resizeMethod="resize" style={styles.portadaImagen} resizeMode="cover" />
              )}
            </View>
            <BordeSuperiorDestello radio={HOJA_SOBRE_PORTADA} style={styles.hoja}>
              <Text style={[styles.titulo, styles.nombreCargando]} numberOfLines={2}>{nombre}</Text>
              <CargaMascota accion="buscar" texto="Abriendo el catálogo" compacto />
            </BordeSuperiorDestello>
          </View>,
        )}
        <SeVaAlVolver style={styles.velo}><VeloBarraEstado /></SeVaAlVolver>
      </>
    );
  }
  if (error) {
    return (
      <View style={[styles.container, { paddingTop: altoBarra }]}>
        <ErrorCarga titulo="No pudimos abrir la tienda" mensaje={error} />
      </View>
    );
  }

  const portada = imagenTarjetaUrl(negocio);
  const fichaVigente = ficha ? productos.find(p => p.id === ficha.id) : undefined;

  /** La ficha de la tienda: cuánto tarda, cómo llega y qué tal está (las reseñas se tocan). */
  function datosTienda(n: Negocio): DatoFicha[] {
    const datos: DatoFicha[] = [];
    if (seccion === 'productos') {
      if (n.tiempo_preparacion) {
        datos.push({ icono: 'reloj', valor: `~${n.tiempo_preparacion} min`, rotulo: 'Preparación' });
      }
      if (n.hace_domicilios === false) {
        datos.push({ icono: 'tienda', valor: 'Recoger', rotulo: 'Sin domicilios' });
      } else if (domicilio != null) {
        datos.push({ icono: 'moto', valor: domicilio === 0 ? 'Gratis' : cop(domicilio), rotulo: 'Domicilio' });
      }
    }
    const resenas = datoResenas(
      n.resenas,
      () => navigation.navigate('Resenas', { negocioId: id, titulo: n.nombre }),
      'negocio.resenas',
    );
    if (resenas) datos.push(resenas);
    return datos;
  }

  return (
    <>
    {escena(
    <FlatList
      ref={listaRef}
      style={[styles.container, escenaEnMovimiento && styles.sinFondo]}
      data={catalogo}
      initialNumToRender={4}
      maxToRenderPerBatch={3}
      windowSize={5}
      keyExtractor={fila => fila.key}
      // Aire abajo para los botones flotantes (Carrito / Mis pedidos), que
      // se encogen mientras la lista se desplaza.
      contentContainerStyle={styles.contenido}
      onScroll={e => {
        desplazado.current = e.nativeEvent.contentOffset.y;
        avisarDesplazamiento();
      }}
      scrollEventThrottle={16}
      onEndReached={cargarMas}
      onEndReachedThreshold={0.6}
      ListFooterComponent={cargandoMas ? <ActivityIndicator color={c.accent} style={styles.cargandoMas} /> : null}
      // El scroll a un índice puede fallar si aún no se midió: reintentamos por
      // offset aproximado y luego al índice exacto.
      onScrollToIndexFailed={info => {
        listaRef.current?.scrollToOffset({
          offset: info.averageItemLength * info.index,
          animated: true,
        });
        setTimeout(() => {
          listaRef.current?.scrollToIndex({
            index: info.index,
            viewPosition: 0.3,
            animated: true,
          });
        }, 300);
      }}
      ListHeaderComponent={
        negocio ? (
          <View>
            <View style={[styles.portada, portadaAlta, escenaEnMovimiento && styles.sinFondo]}>
              {portada ? (
                <ImagenConCarga
                  source={{ uri: portada }}
                  resizeMethod="resize"
                  fadeDuration={route.params.vuelo ? 0 : 100}
                  style={[styles.portadaImagen, { opacity: portadaEnVuelo ? 0 : 1 }]}
                  resizeMode="cover"
                  onLoad={() => avisarPortada(id)}
                  onError={() => avisarPortada(id)}
                />
              ) : (
                <Icon name="tienda" size={44} color={c.mutedSoft} />
              )}
            </View>
            {/* Borde de arriba con el destello de la barra de búsqueda. */}
            <BordeSuperiorDestello radio={HOJA_SOBRE_PORTADA} style={styles.hoja}>
              {!negocio.activo && (
                <View style={styles.cerrado} accessibilityRole="alert">
                  <View style={styles.cerradoIcono}>
                    <Icon name="reloj" size={22} color={c.danger} />
                  </View>
                  <View style={styles.cerradoTextos}>
                    <Text style={styles.cerradoTitulo}>
                      {negocio.estado_texto === 'Almorzando' ? 'La tienda está almorzando' : 'Esta tienda está cerrada'}
                    </Text>
                    <Text style={styles.cerradoAbre}>{negocio.abre_texto ?? 'Vuelve a abrir más tarde'}</Text>
                    <Text style={styles.cerradoTexto}>Puedes mirar los productos, pero aún no puedes pedir.</Text>
                  </View>
                </View>
              )}
              <Etiquetas textos={categoriasNegocio(negocio)} />
              <Text style={styles.titulo} numberOfLines={2}>{negocio.nombre}</Text>
              <Objetivo id="negocio.estado" style={styles.estadoFila}>
                {/* Cambia la key al abrir o cerrar: el fondo nuevo conserva las esquinas (Android). */}
                <View
                  key={negocio.activo ? 'abierto' : 'cerrado'}
                  style={[styles.estadoPildora, negocio.activo ? styles.estadoPildoraAbierta : styles.estadoPildoraCerrada]}>
                  <View style={[styles.punto, negocio.activo ? styles.puntoAbierto : styles.puntoCerrado]} />
                  <Text style={[styles.estado, !negocio.activo && styles.estadoCerrado]}>
                    {negocio.estado_texto ?? (negocio.activo ? 'Abierto' : 'Cerrado')}
                  </Text>
                </View>
              </Objetivo>

              <FichaDatos datos={datosTienda(negocio)} style={styles.ficha} />

              {(!!negocio.horario_hoy || !!direccionConBarrio(negocio)) && (
                <View style={styles.infoLista}>
                  {!!negocio.horario_hoy && (
                    <View style={styles.infoFila}>
                      <View style={styles.infoIcono}>
                        <Icon name="calendario" size={15} color={c.muted} strokeWidth={2} />
                      </View>
                      <Text style={styles.infoTxt}>{negocio.horario_hoy}</Text>
                    </View>
                  )}
                  {!!direccionConBarrio(negocio) && (
                    <View style={styles.infoFila}>
                      <View style={styles.infoIcono}>
                        <Icon name="ubicacion" size={15} color={c.muted} strokeWidth={2} />
                      </View>
                      <Text style={styles.infoTxt} numberOfLines={2}>{direccionConBarrio(negocio)}</Text>
                    </View>
                  )}
                </View>
              )}

              {!!negocio.descripcion && (
                <View style={styles.sobre}>
                  <TituloSeccion texto="Sobre la tienda" style={styles.sobreTitulo} />
                  <Descripcion texto={negocio.descripcion} lineas={4} />
                </View>
              )}
              {/* Cliente preferencial de esta tienda: el descuento sale en el pago. */}
              {!!negocio.mi_descuento && (
                <View style={styles.miDescuento} accessibilityRole="text">
                  <Text style={styles.miDescuentoTxt}>{negocio.mi_descuento.texto}</Text>
                  <Text style={styles.miDescuentoAyuda}>Se rebaja al pagar.</Text>
                </View>
              )}
            </BordeSuperiorDestello>
            {seccion === 'productos' && <RecetasPreferidas
              recetas={recetas}
              abierto={negocioAbierto}
              onAgregar={agregarReceta}
            />}
          </View>
        ) : null
      }
      ListEmptyComponent={cargando ? <CatalogoCargando /> : <Text style={styles.vacio}>{seccion === 'servicios' ? 'Este negocio no tiene servicios disponibles.' : 'Este negocio no tiene productos disponibles.'}</Text>}
      renderItem={({ item, index }) =>
        item.tipo === 'servicios' ? (
          <Objetivo id="negocio.producto" activo={index === primeraFila}>
          <FadeInView delay={index < 4 ? index * 20 : 0} duration={180} style={styles.fila}>
            {item.servicios.map(servicio => (
              <PressableScale key={servicio.id} style={[styles.tarjeta, servicio.id === servicioId && styles.tarjetaDestacada]} scaleTo={0.98}
                accessibilityLabel={`Ver servicio ${servicio.nombre}`}
                onPress={() => setServicioSeleccionado(servicio)}>
                <View style={styles.foto}>
                  {servicio.galeria?.[0] ? (
                    <ImagenConCarga source={{ uri: imagenUrl(servicio.galeria[0])! }} resizeMethod="resize" style={styles.fotoImagen} resizeMode="cover" />
                  ) : <Icon name="tienda" size={30} color={c.mutedSoft} />}
                  {servicio.id === servicioId && (
                    <View style={[styles.sello, styles.selloBuscado]}>
                      <Icon name="lupa" size={11} color={c.onBrand} strokeWidth={2.4} />
                      <Text style={styles.selloBuscadoTxt}>Lo buscaste</Text>
                    </View>
                  )}
                </View>
                <View style={styles.tarjetaTexto}>
                  <Text style={styles.nombre} numberOfLines={2}>{servicio.nombre}</Text>
                  {!!servicio.descripcion && <Text style={styles.servicioDescripcion} numberOfLines={2}>{servicio.descripcion}</Text>}
                  <Text style={styles.precio}>{servicio.precio == null ? 'Consultar precio' : `$${servicio.precio.toLocaleString('es-CO')}`}</Text>
                  <Text style={styles.dato}>{textoDuracion(servicio.duracion_minutos)}</Text>
                </View>
              </PressableScale>
            ))}
            {item.servicios.length < COLUMNAS && <View style={styles.hueco} />}
          </FadeInView>
          </Objetivo>
        ) : item.tipo === 'categoria' ? (
          <TituloSeccion texto={item.nombre} cantidad={item.cantidad} style={styles.seccion} />
        ) : (
          <Objetivo id="negocio.producto" activo={index === primeraFila}>
          <FadeInView delay={index < 4 ? index * 20 : 0} duration={180} style={styles.fila}>
            {item.productos.map(p => (
              <TarjetaProducto
                key={p.id}
                producto={p}
                destacado={p.id === productoId}
                abierto={negocioAbierto}
                textoCerrado={negocio?.estado_texto === 'Almorzando' ? 'Almorzando' : 'Cerrado'}
                fotoFuera={fotoFuera && ficha?.id === p.id}
                onVer={(medir, foto) => verProducto(p, medir, foto)}
                onAgregar={(e, medir, foto) => agregarDesdeTarjeta(p, e, medir, foto)}
              />
            ))}
            {/* Fila incompleta: el hueco conserva el ancho de la columna. */}
            {item.productos.length < COLUMNAS && <View style={styles.hueco} />}
          </FadeInView>
          </Objetivo>
        )
      }
    />,
    )}
    {/* Detrás de la barra (transparente): velo para que la barra de estado se lea sobre la foto. */}
    <SeVaAlVolver style={styles.velo}><VeloBarraEstado /></SeVaAlVolver>
    {ficha && (
      <FichaProducto
        key={ficha.id}
        producto={fichaVigente ?? ficha}
        retirado={!fichaVigente}
        abierto={negocioAbierto}
        negocioId={id}
        negocioNombre={nombre}
        onCerrar={() => {
          setFicha(null);
          setFotoFuera(false);
        }}
        medirOrigen={medirFicha}
        foto={fotoFicha}
        onFotoFuera={setFotoFuera}
        tarifaDomicilio={domicilio}
        haceDomicilios={negocio?.hace_domicilios !== false}
        minutosTienda={negocio?.tiempo_preparacion}
        onVerResenas={() => navigation.navigate('Resenas', { negocioId: id, productoId: ficha.id, titulo: ficha.nombre })}
      />
    )}
    <Modal visible={!!servicioSeleccionado} transparent animationType="slide" onRequestClose={() => setServicioSeleccionado(null)}>
      <EspacioTecladoModal style={styles.fondoDetalle}>
        <ScrollView style={styles.detalleServicio} contentContainerStyle={styles.detalleContenido}>
          {servicioSeleccionado && <>
            <View style={styles.cabeceraDetalle}>
              <Text style={[styles.titulo, styles.tituloDetalle]}>{servicioSeleccionado.nombre}</Text>
              <PressableScale style={styles.cerrarDetalle} accessibilityRole="button" accessibilityLabel="Cerrar detalle del servicio" onPress={() => setServicioSeleccionado(null)}>
                <Icon name="cerrar" size={24} color={c.textStrong} />
              </PressableScale>
            </View>
            {!!servicioSeleccionado.galeria?.length && <ScrollView horizontal contentContainerStyle={styles.galeriaServicio}>
              {servicioSeleccionado.galeria.map((uri, i) => <ImagenConCarga key={`${uri}-${i}`} accessibilityLabel={`${servicioSeleccionado.nombre}, trabajo ${i + 1}`} source={{ uri: imagenUrl(uri)! }} resizeMethod="resize" style={styles.fotoTrabajo} resizeMode="cover" />)}
            </ScrollView>}
            <Text style={styles.precio}>{servicioSeleccionado.precio == null ? 'Consultar precio' : `$${servicioSeleccionado.precio.toLocaleString('es-CO')}`}</Text>
            <Text style={styles.dato}>{textoDuracion(servicioSeleccionado.duracion_minutos)}</Text>
            <Text style={styles.descripcion}>{servicioSeleccionado.descripcion}</Text>
            {servicioSeleccionado.permite_citas !== false && <PressableScale style={styles.solicitarCita} onPress={() => {
              setServicioSeleccionado(null);
              if (!exigirCuenta('Para solicitar una cita entra con tu celular o crea tu cuenta. Es gratis y tarda un minuto.')) return;
              navigation.navigate('AgendarCita', { negocioId: id, negocioNombre: nombre, servicio: servicioSeleccionado });
            }}>
              <Text style={styles.solicitarTexto}>Solicitar cita</Text>
            </PressableScale>}
            <BotonesContacto telefono={negocio?.telefono} mensaje={`Hola, quisiera información sobre ${servicioSeleccionado.nombre}.`} />
          </>}
        </ScrollView>
      </EspacioTecladoModal>
    </Modal>
    </>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  solicitarCita: { backgroundColor: c.accent, borderRadius: radius.md, padding: 14, marginTop: 12, alignItems: 'center' },
  solicitarTexto: { color: c.onBrand, fontFamily: font.semibold },
  container: { flex: 1, backgroundColor: c.bg },
  contenido: { paddingBottom: 170 },
  velo: { position: 'absolute', top: 0, left: 0, right: 0 },
  sinFondo: { backgroundColor: 'transparent' },
  nombreCargando: { marginTop: 0, marginBottom: 18 },
  nombrePrevio: { paddingHorizontal: 20, marginBottom: 18 },
  fondoDetalle: { flex: 1, justifyContent: 'center', backgroundColor: '#0008', padding: 20 },
  detalleServicio: { flexGrow: 0, maxHeight: '90%', borderRadius: radius.lg, backgroundColor: c.bg },
  detalleContenido: { padding: 20, gap: 12 },
  cabeceraDetalle: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  tituloDetalle: { flex: 1 },
  cerrarDetalle: { flexShrink: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  galeriaServicio: { gap: 10 },
  fotoTrabajo: { width: 220, height: 220, borderRadius: radius.md },
  // Alto y aire de arriba según la barra: portadaAlta.
  portada: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface2,
  },
  // Sin width/height en %: con el aire de arriba (la barra) el 100 % no llega al borde de abajo.
  portadaImagen: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  // La hoja con los datos sube un poco sobre la portada, como en la vista previa.
  hoja: {
    marginTop: -HOJA_SOBRE_PORTADA,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 4,
  },
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 27, lineHeight: 34, letterSpacing: -0.4, marginTop: 12 },
  estadoFila: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  estadoPildora: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 26,
    borderRadius: 13,
    paddingHorizontal: 10,
  },
  estadoPildoraAbierta: { backgroundColor: c.successSoft },
  estadoPildoraCerrada: { backgroundColor: c.dangerSoft },
  punto: { width: 7, height: 7, borderRadius: 3.5 },
  puntoAbierto: { backgroundColor: c.success },
  puntoCerrado: { backgroundColor: c.danger },
  estado: { color: c.success, fontSize: 12.5, fontFamily: font.semibold },
  estadoCerrado: { color: c.danger },
  // Tienda cerrada: aviso grande arriba de todo.
  cerrado: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 18,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: c.danger,
    backgroundColor: c.dangerSoft,
  },
  cerradoIcono: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface,
  },
  cerradoTextos: { flex: 1 },
  cerradoTitulo: { color: c.danger, fontFamily: font.bold, fontSize: 17, lineHeight: 22 },
  cerradoAbre: { color: c.textStrong, fontFamily: font.bold, fontSize: 15, lineHeight: 21, marginTop: 2 },
  cerradoTexto: { color: c.text, fontFamily: font.regular, fontSize: 14, lineHeight: 20, marginTop: 2 },
  ficha: { marginTop: 18 },
  infoLista: { marginTop: 16, gap: 10 },
  infoFila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  infoIcono: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface2,
  },
  infoTxt: { flex: 1, color: c.text, fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
  sobre: { marginTop: 24 },
  sobreTitulo: { marginBottom: 10 },
  dato: { color: c.muted, fontSize: 12.5, lineHeight: 18, fontFamily: font.regular, marginTop: 2 },
  // Detalle del servicio (modal).
  descripcion: { color: c.text, fontSize: 14.5, lineHeight: 22, fontFamily: font.regular },
  miDescuento: { alignSelf: 'flex-start', marginTop: 16, paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: c.successSoft },
  miDescuentoTxt: { color: c.success, fontFamily: font.bold, fontSize: 14 },
  miDescuentoAyuda: { color: c.success, fontFamily: font.regular, fontSize: 12, marginTop: 1 },
  seccion: { paddingHorizontal: 20, marginTop: 28, marginBottom: 14 },
  fila: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, marginBottom: 12 },
  hueco: { flex: 1 },
  tituloCargando: { width: 130, height: 20, marginHorizontal: 20, borderRadius: 10, backgroundColor: c.surface2 },
  tarjetaCargando: { height: 270 },
  // Tarjeta: caja con foto, textos y «Agregar» al pie. Las de una fila quedan del mismo alto.
  tarjeta: {
    flex: 1,
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: c.border,
    overflow: 'hidden',
    ...shadow.low,
  },
  tarjetaDestacada: { borderColor: c.accent },
  tarjetaToque: { flexGrow: 1 },
  foto: {
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface2,
  },
  fotoImagen: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  sello: {
    position: 'absolute',
    top: 8,
    left: 8,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: c.surface,
  },
  selloTxt: { color: c.muted, fontFamily: font.semibold, fontSize: 11 },
  selloBuscado: { backgroundColor: c.brand },
  selloBuscadoTxt: { color: c.onBrand, fontFamily: font.semibold, fontSize: 11 },
  tarjetaTexto: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 10 },
  nombre: { color: c.textStrong, fontSize: 14, lineHeight: 19, fontFamily: font.semibold, minHeight: 38 },
  precio: { color: c.textStrong, fontSize: 15.5, fontFamily: font.bold, marginTop: 4 },
  servicioDescripcion: { color: c.muted, fontSize: 12.5, lineHeight: 17, fontFamily: font.regular, marginTop: 2 },
  puntaje: { marginTop: 5 },
  // «Agregar» de la tarjeta; cerrada, el mismo botón dice «Cerrado» (fondo siempre puesto).
  agregar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    marginHorizontal: 10,
    marginBottom: 10,
    borderRadius: 19,
    backgroundColor: c.accent,
  },
  agregarCerrado: { backgroundColor: c.surface2 },
  agregarTxt: { color: c.onAccent, fontFamily: font.bold, fontSize: 14.5 },
  agregarCerradoTxt: { color: c.muted, fontFamily: font.bold, fontSize: 13.5 },
  vacio: { textAlign: 'center', color: c.muted, marginTop: 40, fontFamily: font.regular },
  cargandoMas: { marginVertical: 16 },
  error: { color: c.danger, backgroundColor: c.dangerSoft, padding: 12, borderRadius: radius.sm, margin: 16, fontFamily: font.medium },
}));
