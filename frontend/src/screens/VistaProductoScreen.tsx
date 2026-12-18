/**
 * Vista previa de un producto hallado en la búsqueda: la foto grande (que se
 * desplaza más lento que el texto), el nombre, el precio, la descripción y lo
 * que trae; la tienda que lo vende; y más productos de esa misma tienda, los
 * más parecidos primero.
 *
 * Aquí no se agrega al carrito: cada pedido es de una sola tienda. «Pedir en
 * esta tienda» abre su catálogo con el producto resaltado, y ahí se arma el
 * pedido. Tocar otro producto de la tienda abre su vista previa encima; atrás
 * vuelve al anterior.
 */
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useId, useRef, useState } from 'react';
import { Animated, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { getVistaProducto, imagenUrl, NegocioVistaPrevia, Producto } from '../api';
import { useAuth } from '../AuthContext';
import { PressableScale, Skeleton } from '../components/anim';
import ErrorCarga from '../components/ErrorCarga';
import FondoVidrio from '../components/FondoVidrio';
import Icon from '../components/Icon';
import ImagenConCarga from '../components/ImagenConCarga';
import { TarjetaProducto } from '../components/ResultadosBusqueda';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { cop, precioDe, precioExtra } from '../opcionesProducto';
import { DatoFicha, datoResenas, Descripcion, Etiquetas, FichaDatos } from '../components/FichaDatos';
import { useTarifaDomicilio } from '../useTarifaDomicilio';
import { font, makeStyles, radius, useTheme } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'VistaProducto'>;

/** Alto de la franja con el nombre que aparece al subir. */
const ALTO_FRANJA = 56;
/** Cuánto sube la hoja de texto sobre la foto. */
const SOLAPE = 28;

export default function VistaProductoScreen({ navigation, route }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { auth } = useAuth();
  const token = auth?.token ?? '';
  const { id, inicial } = route.params;

  const [producto, setProducto] = useState<Producto | null>(inicial ?? null);
  const [negocio, setNegocio] = useState<NegocioVistaPrevia | null>(null);
  const [relacionados, setRelacionados] = useState<Producto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  const tarifa = useTarifaDomicilio();

  useEffect(() => {
    let vigente = true;
    setError(null);
    getVistaProducto(token, id)
      .then(r => {
        if (!vigente) return;
        setProducto(r.producto);
        setNegocio(r.negocio);
        setRelacionados(r.relacionados);
      })
      .catch(e => vigente && setError(messageFromError(e, 'No pudimos abrir este producto.')));
    return () => {
      vigente = false;
    };
  }, [token, id, intento]);

  // Lo de la tienda que ya se sabía (de la búsqueda) mientras llega lo demás.
  const tienda = {
    id: negocio?.id ?? route.params.negocio.id,
    nombre: negocio?.nombre ?? route.params.negocio.nombre,
    abierto: negocio?.abierto ?? route.params.negocio.abierto ?? true,
    estado_texto: negocio?.estado_texto ?? route.params.negocio.estado_texto,
  };

  const altoFoto = Math.round(Math.min(width * 0.95, 460));
  const y = useRef(new Animated.Value(0)).current;
  // La foto sube a media velocidad y, al estirar hacia abajo, crece.
  const fotoY = y.interpolate({ inputRange: [-200, 0, altoFoto], outputRange: [-100, 0, altoFoto * 0.5], extrapolateRight: 'clamp' });
  const fotoEscala = y.interpolate({ inputRange: [-200, 0], outputRange: [1.6, 1], extrapolate: 'clamp' });
  const franja = y.interpolate({
    inputRange: [altoFoto - SOLAPE - insets.top - ALTO_FRANJA - 40, altoFoto - SOLAPE - insets.top - ALTO_FRANJA],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const degradado = `sombra-${useId().replace(/:/g, '')}`;

  const pedir = () =>
    navigation.navigate('Negocio', { id: tienda.id, nombre: tienda.nombre, productoId: id, seccion: 'productos' });
  const verOtro = (p: Producto) =>
    navigation.push('VistaProducto', { id: p.id, negocio: negocio ?? route.params.negocio, inicial: p });

  if (!producto) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        {error ? (
          <ErrorCarga mensaje={error} reintentar={() => setIntento(n => n + 1)} />
        ) : (
          <View style={styles.cargando}>
            <Skeleton height={altoFoto} r={0} />
            <Skeleton width="70%" height={24} style={styles.esqueletoTexto} />
            <Skeleton width="35%" height={20} style={styles.esqueletoTexto} />
          </View>
        )}
        <BotonAtras top={insets.top + 8} onPress={() => navigation.goBack()} />
      </View>
    );
  }

  const uri = imagenUrl(producto.imagen);
  const detalles = producto.atributos ?? [];
  const etiquetaDetalles = producto.tipo_producto?.atributo_label || 'Características';
  const esComida = producto.tipo_producto?.slug === 'comida';
  // Lo que se puede quitar al pedirlo (los «fijos» no).
  const quitables = esComida ? detalles.filter(d => !(producto.ingredientes_fijos ?? []).includes(d)) : [];
  const extras = producto.extras ?? [];
  // «$22.000» grande y la unidad («/ porción», «c/u») aparte, más pequeña.
  const cifra = cop(producto.precio);
  const unidad = precioDe(producto).replace(cifra, '').trim();
  const verResenas = () =>
    navigation.navigate('Resenas', { negocioId: tienda.id, productoId: id, titulo: producto.nombre });

  // La ficha de datos: cuánto tarda, cómo llega y qué tal está.
  const datos: DatoFicha[] = [];
  if (producto.minutos_preparacion) {
    datos.push({ icono: 'reloj', valor: `~${producto.minutos_preparacion} min`, rotulo: esComida ? 'Preparación' : 'Listo en' });
  }
  if (producto.domicilio === false || negocio?.hace_domicilios === false) {
    datos.push({ icono: 'tienda', valor: 'Recoger', rotulo: 'En la tienda' });
  } else if (negocio?.hace_domicilios) {
    datos.push({
      icono: 'moto',
      valor: tarifa === null ? 'Sí' : tarifa === 0 ? 'Gratis' : cop(tarifa),
      rotulo: 'Domicilio',
    });
  }
  // Sin reseñas no se muestra la casilla: un producto nuevo no es «malo».
  const conResenas = !!producto.resenas?.total && producto.resenas.promedio !== null;
  const casillaResenas = conResenas ? datoResenas(producto.resenas, verResenas) : null;
  if (casillaResenas) datos.push(casillaResenas);
  const altoBarra = 76 + insets.bottom;

  return (
    <View style={styles.container}>
      <Animated.ScrollView
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y } } }], { useNativeDriver: true })}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: altoBarra + 24 }}>
        <View style={[styles.foto, { height: altoFoto }]}>
          <Animated.View style={[styles.capa, { transform: [{ translateY: fotoY }, { scale: fotoEscala }] }]}>
            {uri ? (
              <ImagenConCarga source={{ uri }} resizeMethod="resize" resizeMode="cover" style={styles.capa} />
            ) : (
              <View style={[styles.capa, styles.sinFoto]}>
                <Icon name="caja" size={64} color={c.mutedSoft} strokeWidth={1.4} />
              </View>
            )}
          </Animated.View>
          {/* Sombra arriba: los íconos de la barra de estado se leen sobre cualquier foto. */}
          <Svg style={[styles.sombra, { height: insets.top + 96 }]} pointerEvents="none">
            <Defs>
              <LinearGradient id={degradado} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={c.header} stopOpacity={0.55} />
                <Stop offset="1" stopColor={c.header} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${degradado})`} />
          </Svg>
        </View>

        <View style={styles.hoja}>
          <Etiquetas
            textos={[
              producto.categoria?.nombre,
              producto.tipo_producto && producto.tipo_producto.slug !== 'otro' ? producto.tipo_producto.nombre : null,
            ].filter((x): x is string => !!x)}
          />
          <Text style={styles.nombre}>{producto.nombre}</Text>
          <View style={styles.precioFila}>
            <Text style={styles.precio}>{cifra}</Text>
            {!!unidad && <Text style={styles.unidad}>{unidad}</Text>}
          </View>

          <FichaDatos datos={datos} style={styles.ficha} />

          {!!producto.descripcion && (
            <Seccion titulo="Descripción">
              <Descripcion texto={producto.descripcion} />
            </Seccion>
          )}

          {detalles.length > 0 && (
            <Seccion titulo={etiquetaDetalles}>
              <View style={styles.chips}>
                {detalles.map(d => (
                  <View key={d} style={styles.chip}>
                    {esComida && (
                      <View style={styles.chipMarca}>
                        <Icon name="check" size={10} color={c.onBrand} strokeWidth={3} />
                      </View>
                    )}
                    <Text style={styles.chipTxt}>{d}</Text>
                  </View>
                ))}
              </View>
              {quitables.length > 0 && (
                <Text style={styles.nota}>Al pedirlo puedes quitar los que no quieras.</Text>
              )}
            </Seccion>
          )}

          {(producto.colores?.length ?? 0) > 0 && (
            <Seccion titulo="Colores">
              <View style={styles.chips}>
                {producto.colores!.map(d => (
                  <View key={d} style={styles.chip}>
                    <Text style={styles.chipTxt}>{d}</Text>
                  </View>
                ))}
              </View>
            </Seccion>
          )}

          {extras.length > 0 && (
            <Seccion titulo="Puedes agregarle">
              <View style={styles.lista}>
                {extras.map((e, i) => (
                  <View key={e.nombre} style={[styles.extra, i > 0 && styles.extraLinea]}>
                    <Icon name="mas" size={14} color={c.goldText} strokeWidth={2.4} />
                    <Text style={styles.extraNombre} numberOfLines={1}>
                      {e.nombre}
                    </Text>
                    <Text style={styles.extraPrecio}>{precioExtra(e.precio)}</Text>
                  </View>
                ))}
              </View>
            </Seccion>
          )}

          <Text style={[styles.titulo, styles.tituloSuelto]}>Lo vende</Text>
          <PressableScale
            style={styles.tienda}
            scaleTo={0.98}
            accessibilityRole="button"
            accessibilityLabel={`Ver la tienda ${tienda.nombre}`}
            onPress={pedir}>
            <View style={styles.tiendaFoto}>
              {negocio?.imagen ? (
                <ImagenConCarga source={{ uri: imagenUrl(negocio.imagen) }} resizeMethod="resize" resizeMode="cover" style={styles.capa} />
              ) : (
                <Icon name="tienda" size={22} color={c.mutedSoft} />
              )}
            </View>
            <View style={styles.tiendaTexto}>
              <Text style={styles.tiendaNombre} numberOfLines={1}>
                {tienda.nombre}
              </Text>
              {!!negocio && (
                <Text style={styles.tiendaMeta} numberOfLines={1}>
                  {[negocio.categoria, negocio.barrio, negocio.hace_domicilios ? 'Domicilio' : 'Para recoger'].filter(Boolean).join(' · ')}
                </Text>
              )}
              <Text style={tienda.abierto ? styles.abierto : styles.cerrado} numberOfLines={1}>
                {tienda.abierto ? 'Abierto ahora' : [tienda.estado_texto ?? 'Cerrado', negocio?.abre_texto].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Icon name="chevron" size={16} color={c.chevron} strokeWidth={2.2} />
          </PressableScale>

          {relacionados === null && !error && (
            <View style={styles.bloque}>
              <Skeleton width="55%" height={20} />
              <View style={[styles.grid, styles.esqueletoGrid]}>
                <Skeleton height={190} r={radius.lg} style={styles.esqueletoCelda} />
                <Skeleton height={190} r={radius.lg} style={styles.esqueletoCelda} />
              </View>
            </View>
          )}
          {!!error && relacionados === null && (
            <PressableScale style={styles.reintentar} onPress={() => setIntento(n => n + 1)} accessibilityRole="button">
              <Icon name="refrescar" size={15} color={c.goldText} strokeWidth={2} />
              <Text style={styles.reintentarTxt}>No cargó lo demás de la tienda. Toca para reintentar.</Text>
            </PressableScale>
          )}
          {!!relacionados?.length && (
            <View style={styles.bloque}>
              <Text style={styles.titulo}>Más de {tienda.nombre}</Text>
              {filasDeDos(relacionados).map((fila, i) => (
                <View key={fila.map(p => p.id).join('-')} style={styles.grid}>
                  {fila.map(p => (
                    <TarjetaProducto key={p.id} producto={p} cerrada={!tienda.abierto} index={i} onPress={() => verOtro(p)} />
                  ))}
                  {fila.length < 2 && <View style={styles.celdaVacia} />}
                </View>
              ))}
            </View>
          )}
        </View>
      </Animated.ScrollView>

      {/* Franja con el nombre: aparece cuando la foto ya se fue. Siempre montada. */}
      <Animated.View
        pointerEvents="none"
        style={[styles.franja, { height: insets.top + ALTO_FRANJA, paddingTop: insets.top, opacity: franja }]}>
        <Text style={styles.franjaTxt} numberOfLines={1}>
          {producto.nombre}
        </Text>
      </Animated.View>
      <BotonAtras top={insets.top + 8} onPress={() => navigation.goBack()} />

      <View style={[styles.barra, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.barraTexto}>
          {/* Solo la cifra: la unidad («/ porción») ya está arriba y aquí no cabe. */}
          <Text style={styles.barraPrecio} numberOfLines={1}>
            {cop(producto.precio)}
          </Text>
          <Text style={tienda.abierto ? styles.abierto : styles.cerrado} numberOfLines={1}>
            {tienda.abierto ? `En ${tienda.nombre}` : tienda.estado_texto ?? 'Cerrado'}
          </Text>
        </View>
        <PressableScale style={styles.pedir} accessibilityRole="button" onPress={pedir}>
          <Icon name="tienda" size={17} color={c.onBrand} strokeWidth={2} />
          <Text style={styles.pedirTxt}>{tienda.abierto ? 'Pedir en esta tienda' : 'Ver la tienda'}</Text>
        </PressableScale>
      </View>
    </View>
  );
}

function filasDeDos<T>(lista: T[]): T[][] {
  const filas: T[][] = [];
  for (let i = 0; i < lista.length; i += 2) filas.push(lista.slice(i, i + 2));
  return filas;
}

/** Flecha para volver, de vidrio, sobre la foto o la franja. */
function BotonAtras({ top, onPress }: { top: number; onPress: () => void }) {
  const { c, modo } = useTheme();
  const styles = useStyles();
  return (
    <PressableScale style={[styles.atras, { top }]} accessibilityRole="button" accessibilityLabel="Volver" hitSlop={8} onPress={onPress}>
      <FondoVidrio radio={22} />
      <Icon name="atras" size={20} color={modo === 'noche' ? c.vidrioTintaClara : c.vidrioTinta} strokeWidth={2.2} />
    </PressableScale>
  );
}

/** Un bloque de la vista previa con su título. */
function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.seccion}>
      <Text style={styles.titulo}>{titulo}</Text>
      {children}
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  cargando: { flex: 1 },
  esqueletoTexto: { marginTop: 16, marginHorizontal: 20 },
  foto: { overflow: 'hidden', backgroundColor: c.surface2 },
  capa: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  sinFoto: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface2 },
  sombra: { position: 'absolute', top: 0, left: 0, right: 0 },
  hoja: {
    marginTop: -SOLAPE,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: c.bg,
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  nombre: { marginTop: 12, color: c.textStrong, fontFamily: font.display, fontSize: 27, lineHeight: 34, letterSpacing: -0.4 },
  precioFila: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 10 },
  precio: { color: c.textStrong, fontFamily: font.displayExtra, fontSize: 26, letterSpacing: -0.3 },
  unidad: { color: c.muted, fontFamily: font.medium, fontSize: 15 },
  ficha: { marginTop: 20 },
  seccion: { marginTop: 28 },
  tituloSuelto: { marginTop: 28 },
  bloque: { marginTop: 28 },
  titulo: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 18, marginBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 13,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  chipMarca: {
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.success,
  },
  chipTxt: { color: c.text, fontFamily: font.medium, fontSize: 13.5 },
  nota: { color: c.muted, fontFamily: font.regular, fontSize: 13, marginTop: 10 },
  lista: {
    borderRadius: radius.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    paddingHorizontal: 14,
  },
  extra: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 48 },
  extraLinea: { borderTopWidth: 1, borderTopColor: c.border },
  extraNombre: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 14.5 },
  extraPrecio: { color: c.goldText, fontFamily: font.semibold, fontSize: 14 },
  tienda: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radius.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    ...shadow.low,
  },
  tiendaFoto: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface2,
  },
  tiendaTexto: { flex: 1 },
  tiendaNombre: { color: c.textStrong, fontFamily: font.semibold, fontSize: 15.5 },
  tiendaMeta: { color: c.muted, fontFamily: font.regular, fontSize: 12.5, marginTop: 1 },
  abierto: { color: c.success, fontFamily: font.semibold, fontSize: 12.5, marginTop: 2 },
  cerrado: { color: c.goldText, fontFamily: font.semibold, fontSize: 12.5, marginTop: 2 },
  grid: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  esqueletoGrid: { marginTop: 14 },
  esqueletoCelda: { flex: 1 },
  celdaVacia: { flex: 1 },
  reintentar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 22 },
  reintentarTxt: { flexShrink: 1, color: c.goldText, fontFamily: font.semibold, fontSize: 13.5 },
  franja: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    justifyContent: 'center',
    paddingLeft: 72,
    paddingRight: 20,
    backgroundColor: c.header,
  },
  franjaTxt: { color: c.onHeader, fontFamily: font.semibold, fontSize: 16 },
  atras: {
    position: 'absolute',
    left: 14,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barra: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: c.surface,
    borderTopWidth: 1,
    borderTopColor: c.border,
    ...shadow.card,
  },
  barraTexto: { flex: 1 },
  barraPrecio: { color: c.textStrong, fontFamily: font.extra, fontSize: 17 },
  pedir: {
    height: 52,
    borderRadius: 26,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: c.brand,
  },
  pedirTxt: { color: c.onBrand, fontFamily: font.semibold, fontSize: 15 },
}));
