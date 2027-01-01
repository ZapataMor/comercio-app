/**
 * Ficha de un producto, en un modal sobre el catálogo de la tienda. Muestra lo
 * mismo que antes la pantalla del producto y en el mismo orden: foto, nombre y
 * precio, lo que se elige (talla y color, o ingredientes y extras) y reseñas.
 *
 * No es un <Modal> nativo: es una capa de la pantalla que termina un poco por
 * encima de los botones Carrito y Mis pedidos, que siguen en su sitio. Así el
 * paquetito que vuela al carrito al agregar se ve pasar por ese hueco.
 *
 * Varias versiones del mismo plato (APAGADO, ver VERSIONES_ACTIVAS): al tocar
 * + con el producto ya modificado, se pregunta si la siguiente unidad va igual.
 * Si no, la actual queda guardada (con sus cambios y su cantidad) en una
 * pestaña numerada a la izquierda del modal y se arma la nueva desde cero.
 * Cada versión se agrega o se cancela por separado; al agregarla, su pestaña
 * desaparece. Con la última, el modal se cierra.
 */
import ImagenConCarga from './ImagenConCarga';
import { EdgeInsets, SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { HeaderHeightContext } from '@react-navigation/elements';
import React, { useContext, useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  GestureResponderEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { EleccionCaracteristica, imagenTarjetaUrl, imagenUrl, Producto } from '../api';
import { esPorPeso } from '../cantidades';
import {
  ajustarElecciones,
  ajustarSabores,
  caracteristicasDe,
  coloresDe,
  cop,
  costoExtras,
  cuantosSabores,
  detalleOpciones,
  estaModificado,
  ExtraElegido,
  extrasDe,
  faltaElegir,
  informacionDe,
  ingredientesDe,
  ingredientesFijosDe,
  OpcionesLinea,
  porcionesConSabor,
  porcionesTexto,
  precioDe,
  SaborElegido,
  saboresDe,
  saboresQueHay,
  sinOpciones,
  tallasDe,
} from '../opcionesProducto';
import { font, makeStyles, radius, useTheme } from '../theme';
import { irAEntrar } from '../RootNavigation';
import { useAgregarAlCarrito } from '../useAgregarAlCarrito';
import { animarDespliegue, FadeInView, PressableScale } from './anim';
import { ALTO_PILA_CLIENTE, MARGEN_BARRA_CLIENTE } from './BarraCliente';
import CantidadPeso from './CantidadPeso';
import ChipsEleccion from './ChipsEleccion';
import { useConfirmar } from './Confirmacion';
import { DatoFicha, datoResenas, Descripcion, Etiquetas, FichaDatos, TituloSeccion } from './FichaDatos';
import { MedirTarjeta, useFlyToCart } from './FlyToCart';
import { FotoOrigen } from './FotoViajera';
import ElegirCaracteristicas from './ElegirCaracteristicas';
import Icon from './Icon';
import PersonalizarComida from './PersonalizarComida';
import PersonalizarSabores from './PersonalizarSabores';
import InfoConCuenta from './InfoConCuenta';
import PistaMasAbajo, { useMasAbajo } from './PistaMasAbajo';
import { ResenasDeProducto } from './Resenas';
import { useVueloFoto } from './useVueloFoto';

/** Margen del modal con los bordes de la pantalla. */
const MARGEN = 12;
/** Hueco entre el borde inferior del modal y los botones Carrito / Mis pedidos. */
const HUECO_BARRA = 12;
/** Los márgenes seguros; en Jest el módulo está simulado sin contexto (entonces, 0). */
const CONTEXTO_INSETS: React.Context<EdgeInsets | null> = SafeAreaInsetsContext ?? React.createContext<EdgeInsets | null>(null);
/** Ancho de las pestañas numeradas, que quedan fuera del borde izquierdo. */
const ANCHO_PESTANA = 40;
const MAX_UNIDADES = 99;
/** Alto de la franja con el nombre que queda arriba al desplazar. */
const ALTO_FRANJA = 58;
/**
 * Las versiones numeradas resultaban difíciles para quien no se maneja bien
 * con el celular: están apagadas, no borradas. Apagadas, + suma otra unidad
 * con los mismos cambios (para otra distinta, se agrega y se vuelve a abrir).
 */
export const VERSIONES_ACTIVAS = false;

type Variante = {
  /** Número de la pestaña; también la identifica. */
  numero: number;
  talla?: string;
  color?: string;
  sin: string[];
  extras: ExtraElegido[];
  sabores: SaborElegido[];
  elecciones: EleccionCaracteristica[];
  cantidad: number;
};

type Props = {
  /** El producto como está ahora en el catálogo (cambia en vivo). */
  producto: Producto;
  /** El negocio lo retiró o lo agotó mientras se miraba. */
  retirado: boolean;
  /** El negocio está abierto: si no, se ve pero no se agrega. */
  abierto: boolean;
  negocioId: number;
  negocioNombre: string;
  /** Se llama al terminar la animación de salida. */
  onCerrar: () => void;
  onVerResenas: () => void;
  /**
   * Mide la tarjeta desde la que se abrió la ficha: al agregar y cerrarse,
   * el muñequito aparece al lado de esa tarjeta y lanza el producto.
   */
  medirOrigen?: MedirTarjeta;
  /** La foto de esa tarjeta: vuela hasta la ficha y regresa al cerrarla (useVueloFoto). */
  foto?: FotoOrigen;
  /** true: la foto despegó y la tarjeta deja su puesto vacío; false: la muestra otra vez. */
  onFotoFuera?: (fuera: boolean) => void;
  /** Versiones numeradas del mismo plato (por defecto, VERSIONES_ACTIVAS). */
  conVersiones?: boolean;
  /** Lo que cuesta el domicilio (null mientras carga: no se muestra). */
  tarifaDomicilio?: number | null;
  /** La tienda lleva a domicilio; si no, se recoge. */
  haceDomicilios?: boolean;
  /** Cuánto tarda la tienda, si el producto no dice el suyo. */
  minutosTienda?: number | null;
};

export default function FichaProducto({
  producto,
  retirado,
  abierto,
  negocioId,
  negocioNombre,
  onCerrar,
  onVerResenas,
  medirOrigen,
  foto,
  onFotoFuera,
  conVersiones = VERSIONES_ACTIVAS,
  tarifaDomicilio = null,
  haceDomicilios = true,
  minutosTienda = null,
}: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { volar } = useFlyToCart();
  const confirmar = useConfirmar();
  const agregar = useAgregarAlCarrito(negocioId, negocioNombre);

  const tallas = tallasDe(producto);
  const colores = coloresDe(producto);
  const ingredientes = ingredientesDe(producto);
  const fijos = ingredientesFijosDe(producto);
  const extrasDisponibles = extrasDe(producto);
  const saboresProducto = saboresDe(producto);
  const sinSabores = !!saboresProducto && saboresQueHay(saboresProducto).length === 0;
  const caracteristicas = caracteristicasDe(producto);
  const informacion = informacionDe(producto);
  const porPeso = esPorPeso(producto);
  const uri = imagenUrl(producto.imagen);

  // Si solo hay una talla o un color, no hay nada que preguntar.
  const nuevaVariante = (numero: number): Variante => ({
    numero,
    talla: tallas.length === 1 ? tallas[0] : undefined,
    color: colores.length === 1 ? colores[0] : undefined,
    sin: [],
    extras: [],
    sabores: [],
    elecciones: [],
    cantidad: 1,
  });

  const [variantes, setVariantes] = useState<Variante[]>(() => [nuevaVariante(1)]);
  const [activaNumero, setActivaNumero] = useState(1);
  const siguienteNumero = useRef(2);
  const [preguntaIgual, setPreguntaIgual] = useState(false);
  const [avisarFaltantes, setAvisarFaltantes] = useState(false);
  const activa = variantes.find(v => v.numero === activaNumero) ?? variantes[0];
  // Desde que hay una segunda versión, las pestañas se quedan hasta el final,
  // aunque solo quede una por agregar.
  const [conPestanas, setConPestanas] = useState(false);

  /**
   * Lo elegido, contra el producto de ahora: si el negocio quitó un extra o
   * cambió su precio mientras se miraba, cuenta lo vigente.
   */
  function opcionesDe(v: Variante): OpcionesLinea {
    const vigentes = new Map(extrasDisponibles.map(e => [e.nombre, e.precio]));
    const extras = v.extras.filter(e => vigentes.has(e.nombre)).map(e => ({ ...e, precio: vigentes.get(e.nombre)! }));
    return {
      talla: v.talla,
      color: v.color,
      sin: v.sin.filter(i => ingredientes.includes(i) && !fijos.includes(i)),
      extras,
      sabores: saboresProducto
        ? ajustarSabores(saboresProducto, v.sabores, porcionesConSabor(saboresProducto, extrasDisponibles, extras))
        : undefined,
      elecciones: caracteristicas.length ? ajustarElecciones(caracteristicas, v.elecciones) : undefined,
    };
  }

  const opciones = opcionesDe(activa);
  const extrasActiva = costoExtras(opciones);
  const precioUnidad = producto.precio + extrasActiva;
  const faltaTalla = tallas.length > 0 && !activa.talla;
  const faltaColor = colores.length > 0 && !activa.color;
  // Porciones con sabor: las que trae más las de los extras (bola adicional).
  const totalSabores = saboresProducto ? porcionesConSabor(saboresProducto, extrasDisponibles, opciones.extras) : 0;
  const faltanPorElegir = totalSabores - cuantosSabores(opciones.sabores);

  const falta = faltaElegir(caracteristicas, opciones.elecciones);

  const actualizar = (cambios: Partial<Variante>) =>
    setVariantes(vs => vs.map(v => (v.numero === activa.numero ? { ...v, ...cambios } : v)));

  // La capa llena toda la pantalla, también detrás de la barra superior: sin
  // este espacio, la parte de arriba de la ficha (y su X) quedaba escondida.
  const top = MARGEN + (useContext(HeaderHeightContext) ?? 0);
  const izquierda = conPestanas ? MARGEN + ANCHO_PESTANA : MARGEN;

  // --- Entrada y salida: la foto vuela y el resto de la ficha aparece alrededor ---
  const vuelo = useVueloFoto({
    foto,
    // La de la tarjeta (miniatura): ya está descargada. Al llegar la reemplaza la grande.
    uri: imagenTarjetaUrl(producto),
    destino: ancho => {
      const anchoFoto = ancho - izquierda - MARGEN;
      return { x: izquierda, y: top, ancho: anchoFoto, alto: (anchoFoto * 3) / 4 };
    },
    onFotoFuera,
    onCerrar,
  });
  const { entrada } = vuelo;
  const cerrar = () => vuelo.cerrar();

  /** Con versiones sin agregar, salir las descarta: se pregunta antes. */
  function intentarCerrar() {
    if (variantes.length < 2) {
      cerrar();
      return;
    }
    confirmar({
      icono: 'carrito',
      titulo: '¿Salir sin agregarlas?',
      texto: `Tienes ${variantes.length} versiones de "${producto.nombre}" sin agregar al carrito. Si sales, se descartan.`,
      textoBoton: 'Salir sin agregar',
      textoCancelar: 'Seguir eligiendo',
      peligro: true,
      accion: cerrar,
    });
  }

  // El botón atrás de Android cierra primero la pregunta y luego el modal.
  const atras = useRef<() => boolean>(() => false);
  atras.current = () => {
    if (preguntaIgual) setPreguntaIgual(false);
    else intentarCerrar();
    return true;
  };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => atras.current());
    return () => sub.remove();
  }, []);

  // --- El precio late cuando los extras lo cambian ---
  const latido = useRef(new Animated.Value(1)).current;
  const precioAnterior = useRef(precioUnidad);
  useEffect(() => {
    if (precioAnterior.current === precioUnidad) return;
    precioAnterior.current = precioUnidad;
    latido.setValue(1.12);
    Animated.spring(latido, { toValue: 1, speed: 24, bounciness: 12, useNativeDriver: true }).start();
  }, [precioUnidad, latido]);

  // --- Cantidad y versiones ---
  function sumar() {
    if (activa.cantidad >= MAX_UNIDADES) return;
    if (conVersiones && estaModificado(opciones, producto)) {
      setPreguntaIgual(true);
      return;
    }
    actualizar({ cantidad: activa.cantidad + 1 });
  }

  function responderIgual(igual: boolean) {
    setPreguntaIgual(false);
    if (igual) {
      actualizar({ cantidad: Math.min(MAX_UNIDADES, activa.cantidad + 1) });
      return;
    }
    // La actual se queda en su pestaña con sus cambios y su cantidad.
    const nueva = nuevaVariante(siguienteNumero.current++);
    animarDespliegue();
    setConPestanas(true);
    setVariantes(vs => [...vs, nueva]);
    setActivaNumero(nueva.numero);
    setAvisarFaltantes(false);
  }

  /** Saca la versión de la lista; sin ninguna, el modal se cierra. */
  function quitarVariante(numero: number, agregada = false) {
    const indice = variantes.findIndex(v => v.numero === numero);
    const restantes = variantes.filter(v => v.numero !== numero);
    if (restantes.length === 0) {
      // Agregada, lo que vuela es el paquetito: la foto no compite con él.
      vuelo.cerrar(!agregada);
      return;
    }
    animarDespliegue();
    setVariantes(restantes);
    setActivaNumero(restantes[Math.min(indice, restantes.length - 1)].numero);
    setAvisarFaltantes(false);
  }

  function onAgregar(e: GestureResponderEvent) {
    if (faltaTalla || faltaColor || faltanPorElegir > 0 || falta) {
      setAvisarFaltantes(true);
      // Lo que falta puede haber quedado fuera de la vista: se lleva hasta ello.
      if (faltanPorElegir > 0) masAbajo.ir(altoFoto + dondeSabores.current - ALTO_FRANJA - 8);
      else if (falta && !faltaTalla && !faltaColor) {
        masAbajo.ir(altoFoto + dondeCaracteristicas.current + (posiciones.current[falta.nombre] ?? 0) - ALTO_FRANJA - 12);
      }
      return;
    }
    // Desde el punto del toque sale el paquetito que vuela hasta Carrito.
    const desde = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
    const numero = activa.numero;
    // Si era la última versión la ficha se cierra (190 ms): el muñequito sale
    // después, al lado de la tarjeta de donde se abrió. Si quedan versiones,
    // lanza desde el botón, sobre la ficha. Con varias unidades lanza un
    // montoncito.
    const seCierra = variantes.length <= 1;
    const paquetito = {
      ...(seCierra && medirOrigen ? { medirTarjeta: medirOrigen, retraso: 210 } : {}),
      cantidad: activa.cantidad,
    };
    agregar(producto, {
      opciones,
      cantidad: activa.cantidad,
      alAgregar: () => {
        volar(desde, uri, paquetito);
        quitarVariante(numero, true);
      },
    });
  }

  const [anchoTarjeta, setAnchoTarjeta] = useState(0);
  const desplazamiento = useRef(new Animated.Value(0)).current;
  const masAbajo = useMasAbajo();
  const avisarDesplazamiento = masAbajo.alDesplazar;
  const alMover = vuelo.alDesplazar;
  const alDesplazar = useRef(
    Animated.event([{ nativeEvent: { contentOffset: { y: desplazamiento } } }], {
      useNativeDriver: true,
      listener: (e: { nativeEvent: { contentOffset: { y: number } } }) => {
        alMover(e.nativeEvent.contentOffset.y);
        avisarDesplazamiento(e.nativeEvent.contentOffset.y);
      },
    }),
  ).current;
  // Dónde empieza lo que no se ve al abrir (justo después de la ficha de datos).
  const [debajoFicha, setDebajoFicha] = useState(0);
  const dondeSabores = useRef(0);
  const dondeCaracteristicas = useRef(0);
  const posiciones = useRef<Record<string, number>>({});

  // Termina encima de los botones «Carrito» y «Mis pedidos». La pantalla llega
  // hasta el borde de abajo (detrás de la barra de navegación del sistema), y
  // los botones cuentan su margen desde encima de esa barra: hay que sumar el
  // mismo insets.bottom, o los botones tapan el «Agregar» de la ficha.
  // Con el contexto y no useSafeAreaInsets(): en Jest la ficha se monta sin proveedor.
  const insetAbajo = useContext(CONTEXTO_INSETS)?.bottom ?? 0;
  const bottom = insetAbajo + MARGEN_BARRA_CLIENTE + ALTO_PILA_CLIENTE + HUECO_BARRA;
  const translateY = entrada.interpolate({ inputRange: [0, 1], outputRange: [36, 0] });
  // Al pasar la foto aparece una franja con el nombre bajo la X: así la X
  // nunca queda encima de un Sin / Con o de un extra.
  const altoFoto = (anchoTarjeta * 3) / 4;
  const franja = desplazamiento.interpolate({
    inputRange: [Math.max(0, altoFoto - ALTO_FRANJA - 40), Math.max(1, altoFoto - ALTO_FRANJA)],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const detalleActiva = detalleOpciones(opciones);
  const puedeAgregar = abierto && !retirado && !sinSabores && !sinOpciones(caracteristicas);

  // El precio como en la vista previa de la búsqueda: la cifra grande y la unidad aparte.
  const unidad = precioDe(producto).replace(cop(producto.precio), '').trim();
  // Cuánto tarda, cómo llega y qué tal está: la misma ficha de la vista previa.
  const datos: DatoFicha[] = [];
  // Lo que hay más abajo, para la pista: lo que se elige primero.
  const sePuedeQuitar = ingredientes.some(i => !fijos.includes(i));
  const textoPista = saboresProducto
    ? 'Elige tus sabores'
    : caracteristicas.length > 0
    ? 'Elige cómo lo quieres'
    : sePuedeQuitar && extrasDisponibles.length > 0
    ? 'Quita ingredientes o agrega extras'
    : sePuedeQuitar
      ? 'Puedes quitarle ingredientes'
      : extrasDisponibles.length > 0
        ? 'Puedes agregarle extras'
        : tallas.length > 0 || colores.length > 0
          ? `Elige ${[tallas.length > 0 && 'talla', colores.length > 0 && 'color'].filter(Boolean).join(' y ')}`
          : 'Más detalles y reseñas';
  const minutos = producto.minutos_preparacion ?? minutosTienda;
  if (minutos) {
    datos.push({
      icono: 'reloj',
      valor: `~${minutos} min`,
      rotulo: producto.tipo_producto?.slug === 'comida' ? 'Preparación' : 'Listo en',
    });
  }
  if (producto.domicilio === false || !haceDomicilios) {
    datos.push({ icono: 'tienda', valor: 'Recoger', rotulo: 'Sin domicilio' });
  } else if (tarifaDomicilio != null && !producto.limitado) {
    datos.push({ icono: 'moto', valor: tarifaDomicilio === 0 ? 'Gratis' : cop(tarifaDomicilio), rotulo: 'Domicilio' });
  }
  const resenas = (producto.resenas?.total ?? 0) > 0 ? datoResenas(producto.resenas, onVerResenas) : null;
  if (resenas) datos.push(resenas);

  return (
    <View {...vuelo.raiz} style={StyleSheet.absoluteFill} pointerEvents="box-none" accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, styles.fondo, { opacity: entrada }]}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Cerrar el producto" onPress={intentarCerrar} />
      </Animated.View>

      <Animated.View
        pointerEvents="box-none"
        style={[styles.marco, { top, bottom, opacity: entrada, transform: [{ translateY }] }]}>
        {conPestanas && (
          <ScrollView style={styles.pestanas} contentContainerStyle={styles.pestanasContenido} showsVerticalScrollIndicator={false}>
            {variantes.map(v => {
              const elegida = v.numero === activa.numero;
              const detalle = detalleOpciones(opcionesDe(v));
              return (
                <FadeInView key={v.numero}>
                  <Pressable
                    style={[styles.pestana, elegida && styles.pestanaElegida]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: elegida }}
                    accessibilityLabel={`Versión ${v.numero}: ${v.cantidad} ${detalle ?? 'como viene'}`}
                    onPress={() => {
                      setActivaNumero(v.numero);
                      setAvisarFaltantes(false);
                    }}>
                    <Text style={[styles.pestanaNumero, elegida && styles.pestanaNumeroElegida]}>{v.numero}</Text>
                    {!porPeso && <Text style={[styles.pestanaCantidad, elegida && styles.pestanaCantidadElegida]}>×{v.cantidad}</Text>}
                  </Pressable>
                </FadeInView>
              );
            })}
          </ScrollView>
        )}

        <View style={[styles.tarjeta, { left: izquierda }]} onLayout={e => setAnchoTarjeta(e.nativeEvent.layout.width)}>
          <View style={styles.zona}>
          <Animated.ScrollView
            ref={masAbajo.ref}
            contentContainerStyle={styles.contenido}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            onLayout={masAbajo.alMedir}
            onContentSizeChange={masAbajo.alCrecer}
            onScroll={alDesplazar}
            scrollEventThrottle={16}>
            {/* Mientras la foto vuela, su puesto en la ficha está vacío. */}
            <View style={[styles.foto, { opacity: vuelo.puesta ? 1 : 0 }]}>
              {uri ? (
                <ImagenConCarga
                  source={{ uri }}
                  resizeMethod="resize"
                  fadeDuration={vuelo.fundidoFoto}
                  style={styles.fotoImagen}
                  resizeMode="cover"
                  onLoad={vuelo.alCargarFoto}
                />
              ) : (
                <Icon name="caja" size={56} color={c.mutedSoft} />
              )}
            </View>

            <View style={styles.cuerpo}>
              {conPestanas && (
                <Text style={styles.version}>
                  Versión {activa.numero}{detalleActiva ? ` · ${detalleActiva}` : ' · Como viene'}
                </Text>
              )}
              <Etiquetas textos={producto.categoria?.nombre ? [producto.categoria.nombre] : []} />
              <Text style={styles.nombre}>{producto.nombre}</Text>
              {producto.limitado ? (
                <InfoConCuenta que="el precio y pedir" style={styles.conCuenta} />
              ) : (
                <View style={styles.precioFila}>
                  <Animated.Text style={[styles.precio, { transform: [{ scale: latido }] }]}>
                    {cop(precioUnidad)}
                  </Animated.Text>
                  {!!unidad && <Text style={styles.unidad}>{unidad}</Text>}
                </View>
              )}
              {extrasActiva > 0 && !producto.limitado && (
                <Text style={styles.precioNota}>{precioDe(producto)} + {cop(extrasActiva)} {opciones.elecciones?.length ? 'por lo que elegiste' : 'de extras'}</Text>
              )}

              <FichaDatos datos={datos} style={styles.ficha} />
              <View onLayout={e => setDebajoFicha(e.nativeEvent.layout.y)} />

              {!!producto.descripcion && (
                <View style={styles.seccion}>
                  <TituloSeccion texto="Descripción" style={styles.seccionTitulo} />
                  <Descripcion texto={producto.descripcion} />
                </View>
              )}

              {tallas.length > 0 && (
                <ChipsEleccion
                  titulo="Talla"
                  opciones={tallas}
                  valor={activa.talla}
                  onChange={talla => actualizar({ talla })}
                  grande
                  error={avisarFaltantes && faltaTalla ? 'Elige una talla' : null}
                />
              )}
              {colores.length > 0 && (
                <ChipsEleccion
                  titulo="Color"
                  opciones={colores}
                  valor={activa.color}
                  onChange={color => actualizar({ color })}
                  conMuestra
                  grande
                  error={avisarFaltantes && faltaColor ? 'Elige un color' : null}
                />
              )}

              {saboresProducto && (
                <View onLayout={e => { dondeSabores.current = e.nativeEvent.layout.y; }}>
                  <PersonalizarSabores
                    sabores={saboresProducto}
                    total={totalSabores}
                    elegidos={opciones.sabores ?? []}
                    onChange={sabores => actualizar({ sabores })}
                    avisar={avisarFaltantes && faltanPorElegir > 0}
                  />
                  {activa.cantidad > 1 && (
                    <Text style={styles.mismosSabores}>
                      Las {activa.cantidad} van con estos sabores. Para pedir otra distinta, agrega esta y vuelve a abrir el producto.
                    </Text>
                  )}
                </View>
              )}

              {caracteristicas.length > 0 && (
                <View onLayout={e => { dondeCaracteristicas.current = e.nativeEvent.layout.y; }}>
                  <ElegirCaracteristicas
                    caracteristicas={caracteristicas}
                    elecciones={activa.elecciones}
                    onChange={elecciones => actualizar({ elecciones })}
                    avisar={avisarFaltantes}
                    posiciones={posiciones}
                  />
                  {activa.cantidad > 1 && !porPeso && !saboresProducto && (
                    <Text style={styles.mismosSabores}>
                      Las {activa.cantidad} van así. Para pedir otra distinta, agrega esta y vuelve a abrir el producto.
                    </Text>
                  )}
                </View>
              )}

              {(ingredientes.length > 0 || extrasDisponibles.length > 0) && (
                <View>
                  <PersonalizarComida
                    ingredientes={ingredientes}
                    fijos={fijos}
                    extrasDisponibles={extrasDisponibles}
                    sin={opciones.sin ?? []}
                    extras={opciones.extras ?? []}
                    onChange={(sin, extras) => actualizar({ sin, extras })}
                  />
                </View>
              )}

              {informacion.length > 0 && (
                <View style={styles.seccion}>
                  <TituloSeccion texto={producto.tipo_producto?.atributo_label || 'Características'} style={styles.seccionTitulo} />
                  <View style={styles.chips}>
                    {informacion.map(dato => (
                      <View key={dato} style={styles.chip}>
                        <Text style={styles.chipTxt}>{dato}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              <ResenasDeProducto negocioId={negocioId} productoId={producto.id} onVerTodas={onVerResenas} />
            </View>
          </Animated.ScrollView>
          {masAbajo.mostrar && (
            <PistaMasAbajo
              desplazamiento={desplazamiento}
              texto={textoPista}
              // La franja con el nombre tapa el borde de arriba: se deja su espacio.
              onPress={() => masAbajo.ir(altoFoto + debajoFicha - ALTO_FRANJA + 4)}
            />
          )}
          </View>

          <Animated.View pointerEvents="none" style={[styles.franja, { opacity: franja }]}>
            <Text style={styles.franjaTitulo} numberOfLines={1}>{producto.nombre}</Text>
          </Animated.View>

          {/* Oscura y con borde blanco: se ve sobre cualquier foto y sobre la franja. */}
          {vuelo.conX && (
            <FadeInView offset={0} duration={140} style={styles.cerrarPuesto}>
              <PressableScale
                style={styles.cerrar}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Cerrar"
                onPress={intentarCerrar}>
                <Icon name="cerrar" size={22} color="#FFFFFF" strokeWidth={2.6} />
              </PressableScale>
            </FadeInView>
          )}

          <View style={styles.pie}>
            {producto.limitado && !retirado ? (
              <PressableScale style={styles.boton} accessibilityRole="button" onPress={irAEntrar}>
                <Text style={styles.botonTxt} numberOfLines={1}>Inicia sesión para pedir</Text>
              </PressableScale>
            ) : puedeAgregar ? (
              <>
                {conPestanas && (
                  <View style={styles.pieFila}>
                    <Text style={styles.pieVersion} numberOfLines={1}>Versión {activa.numero}</Text>
                    <PressableScale
                      style={styles.cancelar}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={`Cancelar la versión ${activa.numero}`}
                      onPress={() => quitarVariante(activa.numero)}>
                      <Icon name="basura" size={15} color={c.danger} />
                      <Text style={styles.cancelarTxt}>Cancelar</Text>
                    </PressableScale>
                  </View>
                )}
                <View style={styles.pieFila}>
                  <View style={styles.cantidad}>
                    {porPeso ? (
                      <CantidadPeso
                        cantidad={activa.cantidad}
                        unidad={producto.unidad_medida ?? 'kg'}
                        onChange={cantidad => actualizar({ cantidad })}
                      />
                    ) : (
                      <>
                        <PressableScale
                          style={[styles.cantidadBtn, activa.cantidad === 1 && styles.cantidadBtnOff]}
                          disabled={activa.cantidad === 1}
                          hitSlop={6}
                          accessibilityLabel="Quitar una unidad"
                          onPress={() => actualizar({ cantidad: activa.cantidad - 1 })}>
                          <Icon name="menos" size={16} color={c.textStrong} strokeWidth={2.2} />
                        </PressableScale>
                        <Text style={styles.cantidadTxt}>{activa.cantidad}</Text>
                        <PressableScale
                          style={[styles.cantidadBtn, activa.cantidad >= MAX_UNIDADES && styles.cantidadBtnOff]}
                          disabled={activa.cantidad >= MAX_UNIDADES}
                          hitSlop={6}
                          accessibilityLabel="Agregar una unidad"
                          onPress={sumar}>
                          <Icon name="mas" size={16} color={c.textStrong} strokeWidth={2.2} />
                        </PressableScale>
                      </>
                    )}
                  </View>
                  <PressableScale style={styles.boton} onPress={onAgregar}>
                    <Text style={styles.botonTxt} numberOfLines={1}>
                      {faltanPorElegir > 0 && saboresProducto
                        ? `Elige ${porcionesTexto(faltanPorElegir, saboresProducto.unidad)}${faltanPorElegir < totalSabores ? ' más' : ''}`
                        : falta
                        ? `${falta.tipo === 'texto' ? 'Escribe' : 'Elige'} «${falta.nombre}»`
                        : `Agregar · ${cop(Math.round(precioUnidad * activa.cantidad * 100) / 100)}`}
                    </Text>
                  </PressableScale>
                </View>
              </>
            ) : (
              <View style={[styles.boton, styles.botonOff]}>
                <Text style={styles.botonOffTxt}>{retirado ? 'Ya no está disponible' : !abierto ? 'Negocio cerrado' : sinSabores ? 'Sin sabores por ahora' : 'Sin opciones por ahora'}</Text>
              </View>
            )}
          </View>

          {preguntaIgual && (
            <View style={StyleSheet.absoluteFill}>
              <Pressable style={[StyleSheet.absoluteFill, styles.preguntaFondo]} accessibilityLabel="Cerrar la pregunta" onPress={() => setPreguntaIgual(false)} />
              <FadeInView style={styles.pregunta} duration={180}>
                <Text style={styles.preguntaTitulo}>¿La siguiente igual?</Text>
                <Text style={styles.preguntaTexto}>
                  {activa.cantidad === 1 ? 'Esta va con:' : `Las ${activa.cantidad} que llevas van con:`}
                </Text>
                <Text style={styles.preguntaDetalle}>{detalleActiva}</Text>
                <PressableScale style={styles.preguntaSi} onPress={() => responderIgual(true)}>
                  <Text style={styles.preguntaSiTxt}>Sí, con los mismos cambios</Text>
                </PressableScale>
                <PressableScale style={styles.preguntaNo} onPress={() => responderIgual(false)}>
                  <Text style={styles.preguntaNoTxt}>No, la armo distinta</Text>
                </PressableScale>
              </FadeInView>
            </View>
          )}
        </View>
      </Animated.View>

      {vuelo.capa}
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  fondo: { backgroundColor: c.scrim },
  marco: { position: 'absolute', top: MARGEN, left: 0, right: 0 },
  pestanas: { position: 'absolute', top: 28, bottom: 28, left: MARGEN, width: ANCHO_PESTANA },
  pestanasContenido: { gap: 8 },
  // Pegadas al borde izquierdo de la tarjeta, como separadores de una carpeta.
  pestana: {
    height: 52,
    borderTopLeftRadius: radius.md,
    borderBottomLeftRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface2,
    borderWidth: 1,
    borderRightWidth: 0,
    borderColor: c.border,
  },
  pestanaElegida: { backgroundColor: c.surface, borderColor: c.accent, ...shadow.low },
  pestanaNumero: { color: c.muted, fontFamily: font.extra, fontSize: 17 },
  pestanaNumeroElegida: { color: c.goldText },
  pestanaCantidad: { color: c.mutedSoft, fontFamily: font.semibold, fontSize: 11, marginTop: -1 },
  pestanaCantidadElegida: { color: c.text },
  tarjeta: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: MARGEN,
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: c.surface,
    ...shadow.card,
  },
  zona: { flex: 1 },
  contenido: { paddingBottom: 18 },
  mismosSabores: { color: c.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 18, marginTop: 10 },
  foto: { aspectRatio: 4 / 3, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface2 },
  fotoImagen: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  franja: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: ALTO_FRANJA,
    justifyContent: 'center',
    paddingLeft: 18,
    paddingRight: 64,
    backgroundColor: c.surface,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  franjaTitulo: { color: c.textStrong, fontFamily: font.semibold, fontSize: 16 },
  // Colores fijos: va encima de la foto del producto, que puede ser clara u oscura.
  cerrarPuesto: { position: 'absolute', top: 10, right: 10 },
  cerrar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(20,16,12,0.72)',
    ...shadow.soft,
  },
  cuerpo: { paddingHorizontal: 18, paddingTop: 16 },
  version: {
    alignSelf: 'flex-start',
    color: c.goldText,
    backgroundColor: c.accentSoft,
    fontFamily: font.semibold,
    fontSize: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    overflow: 'hidden',
    marginBottom: 8,
  },
  nombre: { color: c.textStrong, fontFamily: font.display, fontSize: 23, lineHeight: 29, letterSpacing: -0.3, marginTop: 10 },
  conCuenta: { marginTop: 12 },
  precioFila: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 6 },
  precio: { color: c.textStrong, fontFamily: font.displayExtra, fontSize: 23 },
  unidad: { color: c.muted, fontFamily: font.medium, fontSize: 14 },
  precioNota: { color: c.goldText, fontFamily: font.semibold, fontSize: 12.5, marginTop: 2 },
  ficha: { marginTop: 16 },
  seccion: { marginTop: 22 },
  seccionTitulo: { marginBottom: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 34,
    borderRadius: 17,
    paddingHorizontal: 12,
    backgroundColor: c.bg,
    borderWidth: 1,
    borderColor: c.border,
  },
  chipTxt: { color: c.text, fontFamily: font.medium, fontSize: 13.5 },
  pie: {
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: c.surface,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
  pieFila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pieVersion: { flex: 1, color: c.muted, fontFamily: font.semibold, fontSize: 13 },
  cancelar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: c.dangerSoft,
  },
  cancelarTxt: { color: c.danger, fontFamily: font.semibold, fontSize: 13 },
  cantidad: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cantidadBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface2,
  },
  cantidadBtnOff: { opacity: 0.4 },
  cantidadTxt: { minWidth: 22, textAlign: 'center', color: c.textStrong, fontFamily: font.bold, fontSize: 16 },
  boton: {
    flex: 1,
    height: 50,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    backgroundColor: c.accent,
    ...shadow.gold,
  },
  botonTxt: { color: c.onAccent, fontFamily: font.bold, fontSize: 15 },
  botonOff: { flex: 0, backgroundColor: c.surface2, shadowOpacity: 0, elevation: 0 },
  botonOffTxt: { color: c.muted, fontFamily: font.bold, fontSize: 15 },
  preguntaFondo: { backgroundColor: c.scrim },
  pregunta: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    padding: 18,
    borderRadius: radius.lg,
    backgroundColor: c.surface,
    ...shadow.card,
  },
  preguntaTitulo: { color: c.textStrong, fontFamily: font.display, fontSize: 19 },
  preguntaTexto: { color: c.muted, fontFamily: font.regular, fontSize: 14, marginTop: 6 },
  preguntaDetalle: { color: c.goldText, fontFamily: font.semibold, fontSize: 15, lineHeight: 21, marginTop: 4 },
  preguntaSi: {
    marginTop: 16,
    height: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.accent,
    ...shadow.gold,
  },
  preguntaSiTxt: { color: c.onAccent, fontFamily: font.bold, fontSize: 15 },
  preguntaNo: {
    marginTop: 10,
    height: 46,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface2,
  },
  preguntaNoTxt: { color: c.textStrong, fontFamily: font.semibold, fontSize: 15 },
}));
