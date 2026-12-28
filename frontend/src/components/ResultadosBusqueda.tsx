/**
 * Piezas de la búsqueda del cliente: las tarjetas de un resultado (producto en
 * cuadrícula o negocio) y el aviso cuando no hay nada. Las usan Buscar, la
 * vista previa de un producto y Explorar (el aviso).
 */
import ImagenConCarga from './ImagenConCarga';
import React, { useRef } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { imagenUrl, NegocioLista, Producto, ResumenResenas, ServicioDeSeccion } from '../api';
import { font, makeStyles, radius, useTheme } from '../theme';
import { FadeInView, PressableScale } from './anim';
import { cop, precioDe } from '../opcionesProducto';
import { textoDuracion } from '../duracion';
import { FotoOrigen, IconoSinFoto } from './FotoViajera';
import MascotaVacia from './mascota/MascotaVacia';
import Icon from './Icon';
import { PuntajeResenas } from './Resenas';
import { aspectoDe, ICONO_TIENDA, useFotoFuera } from './VueloPortada';

/** Sin tildes ni mayúsculas: "rincon" encuentra "El Rincón Paisa". */
export const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** Lo esencial de un negocio en una sola línea. */
export function metaNegocio(n: NegocioLista, mostrarPreparacion = true) {
  return [n.categoria, mostrarPreparacion && n.tiempo_preparacion ? `Preparación ~${n.tiempo_preparacion} min` : null, n.barrio]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Producto en cuadrícula (los resultados de la búsqueda y «Más de esta tienda»
 * en la vista previa): foto cuadrada, nombre, precio y, si se da, la tienda.
 * Si la tienda está cerrada la foto se apaga un poco y lo dice encima.
 */
export function TarjetaProducto({
  producto,
  tienda,
  cerrada,
  index,
  fotoFuera = false,
  onPress,
}: {
  producto: Producto;
  /** Línea de la tienda («El Rincón» o «El Rincón · Cerrado»); sin ella no se muestra. */
  tienda?: string | null;
  cerrada?: boolean;
  index: number;
  /** Su foto está en la vista previa (useVueloFoto): aquí queda el puesto vacío. */
  fotoFuera?: boolean;
  /** Recibe su foto, para que viaje a la vista previa. */
  onPress: (foto: FotoOrigen) => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const uri = imagenUrl(producto.imagen);
  const caja = useRef<View>(null);
  const aspecto = useRef<number | null>(null);
  const opacidad = cerrada && uri ? 0.55 : 1;
  const medir: FotoOrigen['medir'] = listo =>
    caja.current?.measureInWindow((x, y, ancho, alto) => ancho > 0 && listo({ x, y, ancho, alto }));
  return (
    <FadeInView delay={Math.min(index, 6) * 35} offset={8} style={styles.celda}>
      <PressableScale
        style={styles.tarjeta}
        scaleTo={0.97}
        accessibilityRole="button"
        accessibilityLabel={[producto.nombre, precioDe(producto)].filter(Boolean).join(', ')}
        onPress={() => onPress({ medir, aspecto: aspecto.current, opacidad })}>
        <View ref={caja} collapsable={false} style={styles.tarjetaFoto}>
          {uri ? (
            <ImagenConCarga
              source={{ uri }}
              resizeMethod="resize"
              style={[styles.foto, { opacity: fotoFuera ? 0 : opacidad }]}
              resizeMode="cover"
              onLoad={e => {
                const { width, height } = e.nativeEvent?.source ?? {};
                if (width && height) aspecto.current = width / height;
              }}
            />
          ) : (
            <View style={[styles.sinFoto, { opacity: fotoFuera ? 0 : 1 }]}>
              <Icon name="caja" size={30} color={c.mutedSoft} />
            </View>
          )}
          {cerrada && (
            <View style={styles.sello}>
              <Icon name="reloj" size={11} color={c.muted} strokeWidth={2.2} />
              <Text style={styles.selloTxt}>Cerrado</Text>
            </View>
          )}
        </View>
        <View style={styles.tarjetaTexto}>
          <Text style={styles.tarjetaNombre} numberOfLines={2}>
            {producto.nombre}
          </Text>
          {!producto.limitado && (
            <Text style={styles.tarjetaPrecio} numberOfLines={1}>
              {precioDe(producto)}
            </Text>
          )}
          {!!tienda && (
            <View style={styles.tarjetaTienda}>
              <Icon name="tienda" size={12} color={c.muted} strokeWidth={2} />
              <Text style={styles.tarjetaTiendaTxt} numberOfLines={1}>
                {tienda}
              </Text>
            </View>
          )}
          <PuntajeResenas resenas={producto.resenas} size={11.5} style={styles.puntaje} />
        </View>
      </PressableScale>
    </FadeInView>
  );
}

/** Lo que se ve de un servicio sin fotos en la lista de una sección y en su vista previa. */
export const ICONO_SERVICIO_HALLADO: IconoSinFoto = { nombre: 'herramientas', tarjeta: 30, ficha: 56 };

/** Servicio en cuadrícula (la lista de una sección): como la de un producto, con su duración y quién lo ofrece. */
export function TarjetaServicio({
  servicio,
  index,
  fotoFuera = false,
  onPress,
}: {
  servicio: ServicioDeSeccion;
  index: number;
  /** Su foto está en la vista previa (useVueloFoto): aquí queda el puesto vacío. */
  fotoFuera?: boolean;
  /** Recibe su foto, para que viaje a la vista previa. */
  onPress: (foto: FotoOrigen) => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const uri = imagenUrl(servicio.imagen);
  const precio = servicio.limitado ? null : servicio.precio == null ? 'Consultar precio' : cop(servicio.precio);
  const { negocio } = servicio;
  const caja = useRef<View>(null);
  const aspecto = useRef<number | null>(null);
  const cerrado = !negocio.abierto && !servicio.limitado;
  const opacidad = cerrado && uri ? 0.55 : 1;
  const medir: FotoOrigen['medir'] = listo =>
    caja.current?.measureInWindow((x, y, ancho, alto) => ancho > 0 && listo({ x, y, ancho, alto }));
  return (
    <FadeInView delay={Math.min(index, 6) * 35} offset={8} style={styles.celda}>
      <PressableScale
        style={styles.tarjeta}
        scaleTo={0.97}
        accessibilityRole="button"
        accessibilityLabel={[servicio.nombre, precio, `de ${negocio.nombre}`].filter(Boolean).join(', ')}
        onPress={() => onPress({ medir, aspecto: aspecto.current, opacidad })}>
        <View ref={caja} collapsable={false} style={styles.tarjetaFoto}>
          {uri ? (
            <ImagenConCarga
              source={{ uri }}
              resizeMethod="resize"
              style={[styles.foto, { opacity: fotoFuera ? 0 : opacidad }]}
              resizeMode="cover"
              onLoad={e => {
                aspecto.current = aspectoDe(e) ?? aspecto.current;
              }}
            />
          ) : (
            <View style={[styles.sinFoto, { opacity: fotoFuera ? 0 : 1 }]}>
              <Icon name={ICONO_SERVICIO_HALLADO.nombre} size={ICONO_SERVICIO_HALLADO.tarjeta} color={c.mutedSoft} />
            </View>
          )}
          {cerrado && (
            <View style={styles.sello}>
              <Icon name="reloj" size={11} color={c.muted} strokeWidth={2.2} />
              <Text style={styles.selloTxt}>{negocio.estado_texto ?? 'Cerrado'}</Text>
            </View>
          )}
        </View>
        <View style={styles.tarjetaTexto}>
          <Text style={styles.tarjetaNombre} numberOfLines={2}>{servicio.nombre}</Text>
          {!!precio && <Text style={styles.tarjetaPrecio} numberOfLines={1}>{precio}</Text>}
          <View style={styles.tarjetaTienda}>
            <Icon name="reloj" size={12} color={c.muted} strokeWidth={2} />
            <Text style={styles.tarjetaTiendaTxt} numberOfLines={1}>{textoDuracion(servicio.duracion_minutos)}</Text>
          </View>
          <View style={styles.tarjetaTienda}>
            <Icon name="tienda" size={12} color={c.muted} strokeWidth={2} />
            <Text style={styles.tarjetaTiendaTxt} numberOfLines={1}>{negocio.nombre}</Text>
          </View>
          <PuntajeResenas resenas={negocio.resenas} size={11.5} style={styles.puntaje} />
        </View>
      </PressableScale>
    </FadeInView>
  );
}

/** El ícono de un negocio sin foto en su tarjeta de la búsqueda. */
export const ICONO_TIENDA_HALLADA = { ...ICONO_TIENDA, tarjeta: 26 };
/** Radio de las esquinas de esa foto. */
export const RADIO_FOTO_HALLADA = radius.md;

/** Negocio hallado: tarjeta con foto, tipo y barrio, si está abierto y sus reseñas. */
export function TarjetaNegocio({
  id,
  imagen,
  nombre,
  linea,
  detalle,
  abierto,
  resenas,
  index,
  onPress,
}: {
  id: number;
  imagen?: string | null;
  nombre: string;
  linea: string;
  /** Cerrado: cuándo abre («Cerrado · Abre mañana a las 7:00 a. m.»). */
  detalle?: string | null;
  abierto: boolean;
  resenas?: ResumenResenas;
  index: number;
  /** Recibe su foto, para que viaje a la portada de la tienda. */
  onPress: (foto: FotoOrigen) => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const uri = imagenUrl(imagen);
  const caja = useRef<View>(null);
  const aspecto = useRef<number | null>(null);
  // Mientras está en la tienda, aquí queda el puesto vacío.
  const fotoFuera = useFotoFuera(id);
  const medir: FotoOrigen['medir'] = listo =>
    caja.current?.measureInWindow((x, y, ancho, alto) => ancho > 0 && listo({ x, y, ancho, alto }));
  return (
    <FadeInView delay={Math.min(index, 6) * 35} offset={8}>
      <PressableScale style={styles.negocio} scaleTo={0.98} accessibilityRole="button" onPress={() => onPress({ medir, aspecto: aspecto.current, opacidad: 1 })}>
        <View ref={caja} collapsable={false} style={[styles.negocioFoto, { opacity: fotoFuera ? 0 : 1 }]}>
          {uri ? (
            <ImagenConCarga
              source={{ uri }}
              resizeMethod="resize"
              style={styles.foto}
              resizeMode="cover"
              onLoad={e => {
                aspecto.current = aspectoDe(e) ?? aspecto.current;
              }}
            />
          ) : (
            <Icon name={ICONO_TIENDA_HALLADA.nombre} size={ICONO_TIENDA_HALLADA.tarjeta} color={c.mutedSoft} />
          )}
        </View>
        <View style={styles.negocioTexto}>
          <View style={styles.negocioCabeza}>
            <Text style={styles.negocioNombre} numberOfLines={1}>
              {nombre}
            </Text>
            {abierto && (
              <View style={styles.abierto}>
                <View style={styles.punto} />
                <Text style={styles.abiertoTxt}>Abierto</Text>
              </View>
            )}
          </View>
          {!!linea && (
            <Text style={styles.meta} numberOfLines={1}>
              {linea}
            </Text>
          )}
          {!!detalle && (
            <Text style={styles.cerradoTxt} numberOfLines={1}>
              {detalle}
            </Text>
          )}
          <PuntajeResenas resenas={resenas} size={12} style={styles.puntaje} />
        </View>
        <Icon name="chevron" size={16} color={c.chevron} strokeWidth={2.2} />
      </PressableScale>
    </FadeInView>
  );
}

/** Aviso de lista vacía: el muñequito que no encontró nada y una acción opcional («Quitar filtros»). */
export function SinResultados({
  titulo,
  detalle,
  accion,
  onAccion,
}: {
  titulo: string;
  detalle?: string | null;
  accion?: string | null;
  onAccion?: () => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.vacio}>
      <MascotaVacia />
      <Text style={styles.vacioTitulo}>{titulo}</Text>
      {!!detalle && <Text style={styles.vacioDetalle}>{detalle}</Text>}
      {!!accion && (
        <TouchableOpacity hitSlop={8} onPress={onAccion}>
          <Text style={styles.vacioAccion}>{accion}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  // Cada tarjeta de la cuadrícula ocupa la mitad de la fila.
  celda: { flex: 1 },
  // Llena la celda: las dos de una fila quedan del mismo alto.
  tarjeta: {
    flexGrow: 1,
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: c.border,
    overflow: 'hidden',
    ...shadow.low,
  },
  tarjetaFoto: { aspectRatio: 1, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' },
  foto: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  sinFoto: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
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
  selloTxt: { color: c.muted, fontFamily: font.semibold, fontSize: 11.5 },
  tarjetaTexto: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12 },
  tarjetaNombre: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14, lineHeight: 19, minHeight: 38 },
  tarjetaPrecio: { color: c.textStrong, fontFamily: font.bold, fontSize: 15.5, marginTop: 4 },
  tarjetaTienda: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
  tarjetaTiendaTxt: { flexShrink: 1, color: c.muted, fontFamily: font.medium, fontSize: 12.5 },
  negocio: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: 20,
    marginBottom: 12,
    padding: 12,
    borderRadius: radius.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    ...shadow.low,
  },
  negocioFoto: {
    width: 64,
    height: 64,
    borderRadius: RADIO_FOTO_HALLADA,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface2,
  },
  negocioTexto: { flex: 1 },
  negocioCabeza: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  negocioNombre: { flexShrink: 1, color: c.textStrong, fontFamily: font.semibold, fontSize: 15.5, lineHeight: 21 },
  abierto: {
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: c.successSoft,
  },
  punto: { width: 6, height: 6, borderRadius: 3, backgroundColor: c.success },
  abiertoTxt: { color: c.success, fontFamily: font.semibold, fontSize: 11 },
  meta: { color: c.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 19, marginTop: 1 },
  cerradoTxt: { color: c.goldText, fontFamily: font.medium, fontSize: 12.5, lineHeight: 18, marginTop: 1 },
  puntaje: { marginTop: 4 },
  vacio: { alignItems: 'center', paddingHorizontal: 32, paddingTop: 32 },
  vacioTitulo: {
    color: c.textStrong,
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 12,
  },
  vacioDetalle: { color: c.muted, fontFamily: font.regular, fontSize: 14, marginTop: 4, textAlign: 'center' },
  vacioAccion: { color: c.goldText, fontFamily: font.semibold, fontSize: 14, marginTop: 14 },
}));
