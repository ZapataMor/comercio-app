/**
 * Vista previa de un producto hallado en la búsqueda: el mismo modal que se
 * abre en la tienda (FichaProducto), pero solo para mirar. Muestra la foto, el
 * nombre y el precio, cuánto tarda y cómo llega (el domicilio de esa tienda),
 * la descripción, los ingredientes (o lo que traiga) sin poder elegirlos y
 * quién lo vende.
 *
 * Aquí no se agrega al carrito: cada pedido es de una sola tienda. «Pedir en
 * esta tienda» (o tocar la tienda) abre su catálogo con el producto resaltado.
 *
 * La foto llega volando desde la tarjeta tocada y regresa a ella al cerrar
 * (useVueloFoto). Sin tarjeta que medir, o con «reducir movimiento», el modal
 * aparece y se va con un fundido.
 *
 * Como FichaProducto, no es un <Modal> nativo: es una capa sobre la pantalla.
 */
import React, { useContext, useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { EdgeInsets, SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { getVistaProducto, imagenUrl, NegocioVistaPrevia, Producto, ProductoConNegocio } from '../api';
import { useAuth } from '../AuthContext';
import { coloresDe, cop, informacionDe, ingredientesDe, precioDe, tallasDe } from '../opcionesProducto';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useTarifaDomicilio } from '../useTarifaDomicilio';
import { FadeInView, PressableScale } from './anim';
import { DatoFicha, Descripcion, Etiquetas, FichaDatos, TituloSeccion } from './FichaDatos';
import { FotoOrigen } from './FotoViajera';
import Icon from './Icon';
import ImagenConCarga from './ImagenConCarga';
import PistaMasAbajo, { useMasAbajo } from './PistaMasAbajo';
import { useVueloFoto } from './useVueloFoto';

/** Margen del modal con los bordes de la pantalla. */
const MARGEN = 12;
/** Alto de la franja con el nombre que queda arriba al desplazar. */
const ALTO_FRANJA = 58;
/** Los márgenes seguros; en Jest el módulo está simulado sin contexto (entonces, 0). */
const CONTEXTO_INSETS: React.Context<EdgeInsets | null> = SafeAreaInsetsContext ?? React.createContext<EdgeInsets | null>(null);

type Tienda = { id: number; nombre: string };

type Props = {
  /** El producto tal como salió en la búsqueda (se muestra mientras llega lo demás). */
  producto: ProductoConNegocio;
  /** La foto de la tarjeta tocada: sale de ahí y ahí regresa. */
  foto?: FotoOrigen;
  /** true: la foto despegó y la tarjeta deja su puesto vacío; false: la muestra otra vez. */
  onFotoFuera?: (fuera: boolean) => void;
  /** Se llama al terminar la animación de salida. */
  onCerrar: () => void;
  /** Abre el catálogo de la tienda con este producto resaltado. */
  onIrATienda: (tienda: Tienda, productoId: number) => void;
};

export default function VistaPreviaProducto({ producto: inicial, foto, onFotoFuera, onCerrar, onIrATienda }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth?.token ?? '';
  const tarifa = useTarifaDomicilio();
  const [producto, setProducto] = useState<Producto>(inicial);
  const [negocio, setNegocio] = useState<NegocioVistaPrevia | null>(null);

  // Lo que falta (el tipo del producto, la tienda completa) llega aparte. Si
  // no llega, se queda con lo de la búsqueda.
  useEffect(() => {
    let vigente = true;
    getVistaProducto(token, inicial.id)
      .then(r => {
        if (!vigente) return;
        setProducto(r.producto);
        setNegocio(r.negocio);
      })
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, [token, inicial.id]);

  const tienda = {
    id: negocio?.id ?? inicial.negocio.id,
    nombre: negocio?.nombre ?? inicial.negocio.nombre,
    abierto: negocio?.abierto ?? inicial.negocio.abierto,
    estado_texto: negocio?.estado_texto ?? inicial.negocio.estado_texto,
  };

  const insets = useContext(CONTEXTO_INSETS);
  const top = (insets?.top ?? 0) + MARGEN;
  const bottom = (insets?.bottom ?? 0) + MARGEN;

  // --- Entrada y salida: la foto vuela y el resto del modal aparece alrededor ---
  const vuelo = useVueloFoto({
    foto,
    uri: imagenUrl(inicial.imagen),
    destino: ancho => ({ x: MARGEN, y: top, ancho: ancho - MARGEN * 2, alto: ((ancho - MARGEN * 2) * 3) / 4 }),
    onFotoFuera,
    onCerrar,
  });
  const { entrada } = vuelo;
  const cerrar = () => vuelo.cerrar();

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

  const irATienda = () => onIrATienda({ id: tienda.id, nombre: tienda.nombre }, producto.id);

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
  const altoFoto = (anchoTarjeta * 3) / 4;
  const franja = desplazamiento.interpolate({
    inputRange: [Math.max(0, altoFoto - ALTO_FRANJA - 40), Math.max(1, altoFoto - ALTO_FRANJA)],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const translateY = entrada.interpolate({ inputRange: [0, 1], outputRange: [36, 0] });

  const uri = imagenUrl(producto.imagen);
  const cifra = cop(producto.precio);
  const unidad = precioDe(producto).replace(cifra, '').trim();
  const ingredientes = ingredientesDe(producto);
  const tallas = tallasDe(producto);
  const colores = coloresDe(producto);
  const informacion = informacionDe(producto);
  const esComida = ingredientes.length > 0;

  // Cuánto tarda y cómo llega desde esa tienda.
  const datos: DatoFicha[] = [];
  if (producto.minutos_preparacion) {
    datos.push({
      icono: 'reloj',
      valor: `~${producto.minutos_preparacion} min`,
      rotulo: producto.tipo_producto?.slug === 'comida' ? 'Preparación' : 'Listo en',
    });
  }
  if (producto.domicilio === false || negocio?.hace_domicilios === false) {
    datos.push({ icono: 'tienda', valor: 'Recoger', rotulo: 'En la tienda' });
  } else if (negocio?.hace_domicilios && tarifa !== null) {
    datos.push({ icono: 'moto', valor: tarifa === 0 ? 'Gratis' : cop(tarifa), rotulo: 'Domicilio' });
  }

  /** Lista de solo lectura: chips sin poder tocarlos. */
  const chips = (lista: string[], marca: boolean) => (
    <View style={styles.chips}>
      {lista.map(d => (
        <View key={d} style={styles.chip}>
          {marca && (
            <View style={styles.chipMarca}>
              <Icon name="check" size={10} color={c.onBrand} strokeWidth={3} />
            </View>
          )}
          <Text style={styles.chipTxt}>{d}</Text>
        </View>
      ))}
    </View>
  );

  return (
    <View {...vuelo.raiz} style={StyleSheet.absoluteFill} pointerEvents="box-none" accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, styles.fondo, { opacity: entrada }]}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Cerrar el producto" onPress={cerrar} />
      </Animated.View>

      <Animated.View
        style={[styles.tarjeta, { top, bottom, opacity: entrada, transform: [{ translateY }] }]}
        onLayout={e => setAnchoTarjeta(e.nativeEvent.layout.width)}>
        <View style={styles.zona}>
        <Animated.ScrollView
          ref={masAbajo.ref}
          contentContainerStyle={styles.contenido}
          showsVerticalScrollIndicator={false}
          onLayout={masAbajo.alMedir}
          onContentSizeChange={masAbajo.alCrecer}
          onScroll={alDesplazar}
          scrollEventThrottle={16}>
          {/* Mientras la foto vuela, su puesto en el modal está vacío. */}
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
            <Etiquetas textos={producto.categoria?.nombre ? [producto.categoria.nombre] : []} />
            <Text style={styles.nombre}>{producto.nombre}</Text>
            <View style={styles.precioFila}>
              <Text style={styles.precio}>{cifra}</Text>
              {!!unidad && <Text style={styles.unidad}>{unidad}</Text>}
            </View>

            <FichaDatos datos={datos} style={styles.ficha} />
            <View onLayout={e => setDebajoFicha(e.nativeEvent.layout.y)} />

            {!!producto.descripcion && (
              <View style={styles.seccion}>
                <TituloSeccion texto="Descripción" style={styles.seccionTitulo} />
                <Descripcion texto={producto.descripcion} />
              </View>
            )}

            {esComida && (
              <View style={styles.seccion}>
                <TituloSeccion texto="Ingredientes" style={styles.seccionTitulo} />
                {chips(ingredientes, true)}
              </View>
            )}
            {tallas.length > 0 && (
              <View style={styles.seccion}>
                <TituloSeccion texto="Tallas" style={styles.seccionTitulo} />
                {chips(tallas, false)}
              </View>
            )}
            {colores.length > 0 && (
              <View style={styles.seccion}>
                <TituloSeccion texto="Colores" style={styles.seccionTitulo} />
                {chips(colores, false)}
              </View>
            )}
            {informacion.length > 0 && (
              <View style={styles.seccion}>
                <TituloSeccion texto={producto.tipo_producto?.atributo_label || 'Características'} style={styles.seccionTitulo} />
                {chips(informacion, false)}
              </View>
            )}

            <View style={styles.seccion}>
              <TituloSeccion texto="Lo vende" style={styles.seccionTitulo} />
              <PressableScale
                style={styles.tienda}
                scaleTo={0.98}
                accessibilityRole="button"
                accessibilityLabel={`Ver la tienda ${tienda.nombre}`}
                onPress={irATienda}>
                <View style={styles.tiendaFoto}>
                  {negocio?.imagen ? (
                    <ImagenConCarga
                      source={{ uri: imagenUrl(negocio.imagen) }}
                      resizeMethod="resize"
                      resizeMode="cover"
                      style={styles.fotoImagen}
                    />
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
                      {[negocio.categoria, negocio.barrio].filter(Boolean).join(' · ')}
                    </Text>
                  )}
                  <Text style={tienda.abierto ? styles.abierto : styles.cerrado} numberOfLines={1}>
                    {tienda.abierto
                      ? 'Abierto ahora'
                      : [tienda.estado_texto ?? 'Cerrado', negocio?.abre_texto].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Icon name="chevron" size={16} color={c.chevron} strokeWidth={2.2} />
              </PressableScale>
            </View>
          </View>
        </Animated.ScrollView>
        {masAbajo.mostrar && (
          <PistaMasAbajo
            desplazamiento={desplazamiento}
            texto={esComida ? 'Ingredientes y quién lo vende' : 'Más detalles y quién lo vende'}
            // La franja con el nombre tapa el borde de arriba: se deja su espacio.
            onPress={() => masAbajo.ir(altoFoto + debajoFicha - ALTO_FRANJA + 4)}
          />
        )}
        </View>

        <Animated.View pointerEvents="none" style={[styles.franja, { opacity: franja }]}>
          <Text style={styles.franjaTitulo} numberOfLines={1}>
            {producto.nombre}
          </Text>
        </Animated.View>

        {/* Oscura y con borde blanco, como en la ficha de la tienda: se ve sobre cualquier foto. */}
        {vuelo.conX && (
          <FadeInView offset={0} duration={140} style={styles.cerrarPuesto}>
            <PressableScale style={styles.cerrarBtn} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cerrar" onPress={cerrar}>
              <Icon name="cerrar" size={22} color="#FFFFFF" strokeWidth={2.6} />
            </PressableScale>
          </FadeInView>
        )}

        <View style={styles.pie}>
          <PressableScale style={styles.boton} accessibilityRole="button" onPress={irATienda}>
            <Icon name="tienda" size={17} color={c.onAccent} strokeWidth={2} />
            <Text style={styles.botonTxt} numberOfLines={1}>
              {tienda.abierto ? 'Pedir en esta tienda' : 'Ver la tienda'}
            </Text>
          </PressableScale>
        </View>
      </Animated.View>

      {vuelo.capa}
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  fondo: { backgroundColor: c.scrim },
  tarjeta: {
    position: 'absolute',
    left: MARGEN,
    right: MARGEN,
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: c.surface,
    ...shadow.card,
  },
  zona: { flex: 1 },
  contenido: { paddingBottom: 18 },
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
  cerrarBtn: {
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
  nombre: { color: c.textStrong, fontFamily: font.display, fontSize: 23, lineHeight: 29, letterSpacing: -0.3, marginTop: 10 },
  precioFila: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 6 },
  precio: { color: c.textStrong, fontFamily: font.displayExtra, fontSize: 23 },
  unidad: { color: c.muted, fontFamily: font.medium, fontSize: 14 },
  ficha: { marginTop: 16 },
  seccion: { marginTop: 22 },
  seccionTitulo: { marginBottom: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    height: 34,
    borderRadius: 17,
    paddingHorizontal: 12,
    backgroundColor: c.bg,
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
  tienda: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radius.lg,
    backgroundColor: c.bg,
    borderWidth: 1,
    borderColor: c.border,
  },
  tiendaFoto: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface2,
  },
  tiendaTexto: { flex: 1 },
  tiendaNombre: { color: c.textStrong, fontFamily: font.semibold, fontSize: 15 },
  tiendaMeta: { color: c.muted, fontFamily: font.regular, fontSize: 12.5, marginTop: 1 },
  abierto: { color: c.success, fontFamily: font.semibold, fontSize: 12.5, marginTop: 2 },
  cerrado: { color: c.goldText, fontFamily: font.semibold, fontSize: 12.5, marginTop: 2 },
  pie: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: c.surface,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
  boton: {
    flexDirection: 'row',
    gap: 8,
    height: 50,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    backgroundColor: c.accent,
    ...shadow.gold,
  },
  botonTxt: { color: c.onAccent, fontFamily: font.bold, fontSize: 15 },
}));
