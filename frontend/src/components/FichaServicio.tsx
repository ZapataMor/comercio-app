/**
 * El detalle de un servicio de la tienda: el mismo modal de los productos
 * (FichaProducto), con las fotos de sus trabajos arriba y, al pie, solicitar la
 * cita o escribirle al negocio. Fuera de la tienda (la lista de una sección,
 * VistaPreviaServicio) dice además quién lo ofrece.
 *
 * La primera foto llega volando desde la tarjeta tocada y regresa a ella al
 * cerrar (useVueloFoto). Si se está viendo otra, el modal solo se desvanece: esa
 * no es la de la tarjeta.
 *
 * Como FichaProducto, no es un <Modal> nativo: es una capa sobre la pantalla.
 */
import React, { useContext, useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { HeaderHeightContext } from '@react-navigation/elements';
import { EdgeInsets, SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { EleccionCaracteristica, imagenUrl, ResumenResenas, Servicio } from '../api';
import { textoDuracion, textoEntrega } from '../duracion';
import { ajustarElecciones, caracteristicasDe, costoElecciones, detalleElecciones } from '../opcionesProducto';
import { font, makeStyles, radius, useTheme } from '../theme';
import { FadeInView, PressableScale } from './anim';
import { ALTO_PILA_CLIENTE, MARGEN_BARRA_CLIENTE } from './BarraCliente';
import BotonesContacto from './BotonesContacto';
import ElegirCaracteristicas from './ElegirCaracteristicas';
import { Descripcion, TituloSeccion } from './FichaDatos';
import { FotoOrigen, IconoSinFoto } from './FotoViajera';
import Icon from './Icon';
import ImagenConCarga from './ImagenConCarga';
import InfoConCuenta from './InfoConCuenta';
import QuienLoOfrece, { TiendaQueOfrece } from './QuienLoOfrece';
import { PuntajeResenas } from './Resenas';
import { useVueloFoto } from './useVueloFoto';

const MARGEN = 12;
/** Alto de la franja con el nombre que queda arriba al desplazar. */
const ALTO_FRANJA = 58;
/** Lo que se ve de un servicio sin fotos, en su tarjeta y aquí. */
export const ICONO_SERVICIO: IconoSinFoto = { nombre: 'tienda', tarjeta: 30, ficha: 56 };
/** Los márgenes seguros; en Jest el módulo está simulado sin contexto (entonces, 0). */
const CONTEXTO_INSETS: React.Context<EdgeInsets | null> = SafeAreaInsetsContext ?? React.createContext<EdgeInsets | null>(null);

type Props = {
  servicio: Servicio;
  telefono?: string | null;
  /** Falta saber el teléfono: se guarda su puesto al pie para que no salte al llegar. */
  cargando?: boolean;
  /** Lo que se ve sin fotos: el mismo de la tarjeta tocada. */
  icono?: IconoSinFoto;
  /** Quién lo ofrece, si se mira fuera de su tienda. */
  tienda?: TiendaQueOfrece & { resenas?: ResumenResenas };
  onVerTienda?: () => void;
  /** La foto de la tarjeta tocada: sale de ahí y ahí regresa. */
  foto?: FotoOrigen;
  /** true: la foto despegó y la tarjeta deja su puesto vacío; false: la muestra otra vez. */
  onFotoFuera?: (fuera: boolean) => void;
  /** La foto ya llegó (o no voló): desde aquí se puede cambiar lo que muestra sin que salte en el aire. */
  onPuesta?: () => void;
  /** Se llama al terminar la animación de salida. */
  onCerrar: () => void;
  /** Con lo que ya eligió aquí (tamaño, color…): lo que falte se pregunta al agendar. */
  onSolicitarCita: (elecciones: EleccionCaracteristica[]) => void;
};

export default function FichaServicio({
  servicio, telefono, cargando = false, icono = ICONO_SERVICIO, tienda, onVerTienda, foto, onFotoFuera, onPuesta, onCerrar, onSolicitarCita,
}: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const fotos = servicio.galeria ?? [];
  const anchoFoto = width - MARGEN * 2;
  const altoFoto = (anchoFoto * 3) / 4;
  // La capa llena toda la pantalla, también detrás de la barra de arriba y de los botones flotantes de abajo.
  const top = MARGEN + (useContext(HeaderHeightContext) ?? 0);
  // Fuera de la tienda no hay botones flotantes.
  const botones = tienda ? 0 : MARGEN_BARRA_CLIENTE + ALTO_PILA_CLIENTE;
  const bottom = (useContext(CONTEXTO_INSETS)?.bottom ?? 0) + botones + MARGEN;

  const vuelo = useVueloFoto({
    foto,
    uri: imagenUrl(fotos[0]),
    icono,
    destino: ancho => ({ x: MARGEN, y: top, ancho: ancho - MARGEN * 2, alto: ((ancho - MARGEN * 2) * 3) / 4 }),
    onFotoFuera,
    onCerrar,
  });
  const { entrada, puesta } = vuelo;
  const alLlegar = useRef(onPuesta);
  alLlegar.current = onPuesta;
  useEffect(() => {
    if (puesta) alLlegar.current?.();
  }, [puesta]);
  const [actual, setActual] = useState(0);
  const cerrar = () => vuelo.cerrar(actual === 0);

  // El botón atrás de Android cierra el modal.
  const atras = useRef(cerrar);
  atras.current = cerrar;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      atras.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  function alPasarFoto(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const indice = Math.round(e.nativeEvent.contentOffset.x / anchoFoto);
    setActual(Math.min(fotos.length - 1, Math.max(0, indice)));
  }

  const desplazamiento = useRef(new Animated.Value(0)).current;
  const alMover = vuelo.alDesplazar;
  const alDesplazar = useRef(
    Animated.event([{ nativeEvent: { contentOffset: { y: desplazamiento } } }], {
      useNativeDriver: true,
      listener: (e: { nativeEvent: { contentOffset: { y: number } } }) => alMover(e.nativeEvent.contentOffset.y),
    }),
  ).current;
  // Al pasar la foto, el nombre queda en una franja bajo la X.
  const franja = desplazamiento.interpolate({
    inputRange: [altoFoto - ALTO_FRANJA - 40, altoFoto - ALTO_FRANJA],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const translateY = entrada.interpolate({ inputRange: [0, 1], outputRange: [36, 0] });

  // Lo que el negocio deja elegir: sirve para la cita y para el mensaje de WhatsApp.
  const caracteristicas = caracteristicasDe(servicio);
  const [elegidas, setElegidas] = useState<EleccionCaracteristica[]>([]);
  const elecciones = ajustarElecciones(caracteristicas, elegidas);
  const comoLoQuiere = detalleElecciones(elecciones);

  const conCita = servicio.permite_citas !== false;
  const conContacto = !!telefono?.replace(/\D/g, '');

  return (
    <View {...vuelo.raiz} style={StyleSheet.absoluteFill} pointerEvents="box-none" accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, styles.fondo, { opacity: entrada }]}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Cerrar el servicio" onPress={cerrar} />
      </Animated.View>

      {/* La tarjeta mide lo que trae el servicio: con poca información no queda un hueco. */}
      <Animated.View
        pointerEvents="box-none"
        style={[styles.marco, { top, bottom, opacity: entrada, transform: [{ translateY }] }]}>
        <View style={styles.tarjeta}>
          <Animated.ScrollView
            style={styles.zona}
            contentContainerStyle={styles.contenido}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            onScroll={alDesplazar}
            scrollEventThrottle={16}>
            {/* Mientras la foto vuela, su puesto en el modal está vacío. */}
            <View style={[styles.galeria, { height: altoFoto, opacity: vuelo.puesta ? 1 : 0 }]}>
              {fotos.length > 0 ? (
                <ScrollView
                  horizontal
                  pagingEnabled
                  nestedScrollEnabled
                  scrollEnabled={fotos.length > 1}
                  showsHorizontalScrollIndicator={false}
                  onScroll={alPasarFoto}
                  scrollEventThrottle={32}>
                  {fotos.map((f, i) => (
                    <ImagenConCarga
                      key={`${f}-${i}`}
                      source={{ uri: imagenUrl(f)! }}
                      resizeMethod="resize"
                      fadeDuration={i === 0 ? vuelo.fundidoFoto : 100}
                      style={{ width: anchoFoto, height: altoFoto }}
                      resizeMode="cover"
                      accessibilityLabel={`${servicio.nombre}, trabajo ${i + 1}`}
                      onLoad={i === 0 ? vuelo.alCargarFoto : undefined}
                    />
                  ))}
                </ScrollView>
              ) : (
                <Icon name={icono.nombre} size={icono.ficha} color={c.mutedSoft} />
              )}
              {fotos.length > 1 && (
                <View pointerEvents="none" style={styles.contador}>
                  <Text style={styles.contadorTxt}>{actual + 1}/{fotos.length}</Text>
                </View>
              )}
            </View>

            <View style={styles.cuerpo}>
              <Text style={styles.nombre}>{servicio.nombre}</Text>
              {servicio.limitado ? (
                <InfoConCuenta que="el precio y cómo contactar al negocio" style={styles.conCuenta} />
              ) : (
                <Text style={styles.precio}>{servicio.precio == null ? 'Consultar precio' : `$${(servicio.precio + costoElecciones(elecciones)).toLocaleString('es-CO')}`}</Text>
              )}
              {/* De quién es y cómo lo califican, antes del botón de la cita. */}
              {!!tienda && !!onVerTienda && (
                <PressableScale
                  style={styles.negocio}
                  scaleTo={0.98}
                  hitSlop={{ top: 8, bottom: 4 }}
                  accessibilityRole="button"
                  accessibilityLabel={`Lo ofrece ${tienda.nombre}`}
                  onPress={onVerTienda}>
                  <Icon name="tienda" size={15} color={c.muted} />
                  <Text style={styles.negocioNombre} numberOfLines={1}>{tienda.nombre}</Text>
                  <PuntajeResenas resenas={tienda.resenas} size={13.5} />
                  <Icon name="chevron" size={13} color={c.chevron} strokeWidth={2.2} />
                </PressableScale>
              )}
              {!!servicio.entrega_minutos && (
                <View style={styles.duracion}>
                  <Icon name="caja" size={15} color={c.muted} />
                  <Text style={styles.duracionTxt}>{textoEntrega(servicio.entrega_minutos)}</Text>
                </View>
              )}
              {(!servicio.entrega_minutos || !!servicio.permite_citas) && (
                <View style={styles.duracion}>
                  <Icon name="reloj" size={15} color={c.muted} />
                  <Text style={styles.duracionTxt}>{servicio.entrega_minutos ? 'Cita de ' : ''}{textoDuracion(servicio.duracion_minutos)}</Text>
                </View>
              )}
              {!!servicio.descripcion && (
                <View style={styles.seccion}>
                  <TituloSeccion texto="Descripción" style={styles.seccionTitulo} />
                  <Descripcion texto={servicio.descripcion} />
                </View>
              )}
              {caracteristicas.length > 0 && (
                <ElegirCaracteristicas caracteristicas={caracteristicas} elecciones={elegidas} onChange={setElegidas} />
              )}
              {!!tienda && !!onVerTienda && (
                <View style={styles.seccion}>
                  <TituloSeccion texto="Lo ofrece" style={styles.seccionTitulo} />
                  <QuienLoOfrece tienda={tienda} onPress={onVerTienda} />
                </View>
              )}
            </View>
          </Animated.ScrollView>

          <Animated.View pointerEvents="none" style={[styles.franja, { opacity: franja }]}>
            <Text style={styles.franjaTitulo} numberOfLines={1}>{servicio.nombre}</Text>
          </Animated.View>

          {/* Oscura y con borde blanco: se ve sobre cualquier foto y sobre la franja. */}
          {vuelo.conX && (
            <FadeInView offset={0} duration={140} style={styles.cerrarPuesto}>
              <PressableScale
                style={styles.cerrar}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Cerrar detalle del servicio"
                onPress={cerrar}>
                <Icon name="cerrar" size={22} color="#FFFFFF" strokeWidth={2.6} />
              </PressableScale>
            </FadeInView>
          )}

          {(conCita || conContacto) && (
            <View style={styles.pie}>
              {conCita && (
                <PressableScale style={styles.boton} accessibilityRole="button" onPress={() => onSolicitarCita(elecciones)}>
                  <Icon name="calendario" size={17} color={c.onAccent} strokeWidth={2} />
                  <Text style={styles.botonTxt}>Solicitar cita</Text>
                </PressableScale>
              )}
              {cargando ? (
                <View style={styles.contactoCargando} />
              ) : (
                <BotonesContacto telefono={telefono} mensaje={`Hola, quisiera información sobre ${servicio.nombre}.${comoLoQuiere.length ? ` Lo quiero así: ${comoLoQuiere.join('; ')}.` : ''}`} />
              )}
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
  marco: { position: 'absolute', left: MARGEN, right: MARGEN },
  tarjeta: { maxHeight: '100%', borderRadius: radius.xl, overflow: 'hidden', backgroundColor: c.surface, ...shadow.card },
  zona: { flexGrow: 0, flexShrink: 1 },
  contenido: { paddingBottom: 18 },
  galeria: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface2 },
  // Colores fijos: van encima de la foto, que puede ser clara u oscura.
  contador: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    paddingHorizontal: 10,
    backgroundColor: 'rgba(15,13,10,0.62)',
  },
  contadorTxt: { color: '#FFFFFF', fontFamily: font.semibold, fontSize: 12 },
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
  cuerpo: { paddingHorizontal: 18, paddingTop: 16 },
  nombre: { color: c.textStrong, fontFamily: font.display, fontSize: 23, lineHeight: 29, letterSpacing: -0.3 },
  precio: { color: c.textStrong, fontFamily: font.displayExtra, fontSize: 21, marginTop: 6 },
  conCuenta: { marginTop: 14 },
  negocio: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', maxWidth: '100%', gap: 6, marginTop: 10 },
  negocioNombre: { flexShrink: 1, color: c.textStrong, fontFamily: font.semibold, fontSize: 14.5 },
  duracion: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  duracionTxt: { color: c.muted, fontFamily: font.medium, fontSize: 14 },
  seccion: { marginTop: 20 },
  seccionTitulo: { marginBottom: 10 },
  pie: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: c.surface,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
  // El alto de los botones de contacto.
  contactoCargando: { height: 42 },
  boton: {
    flexDirection: 'row',
    gap: 8,
    height: 50,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.accent,
    ...shadow.gold,
  },
  botonTxt: { color: c.onAccent, fontFamily: font.bold, fontSize: 15 },
}));
