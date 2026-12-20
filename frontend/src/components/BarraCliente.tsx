/**
 * Botones flotantes del CLIENTE: dos píldoras con ícono y nombre abajo a la
 * derecha, una sobre otra ("Carrito" arriba, "Mis pedidos" abajo), fijas en
 * todas las vistas del cliente. En Explorar van encima de la barra de
 * catálogos (BarraCatalogo). Mientras la lista se desplaza se encogen y se
 * aclaran un poco, como la barra (ver encogerAlDesplazar).
 *
 * Reglas:
 *  - Solo aparece para usuarios con rol 'usuario' y en rutas del cliente. El
 *    Inicio del comerciante (Home) y "Mis entregas" no lo son: quien también es
 *    cliente la ve al pasar a Explorar.
 *  - En "Carrito", "Confirmar pedido" (Checkout) y "Mis pedidos" la barra no
 *    se muestra: son pasos de compra/consulta y sobraría un botón flotante.
 *  - Viendo servicios (en Explorar o en una tienda), propiedades, empleos,
 *    transporte o actividades tampoco se muestra: ahí no se compra nada, los servicios se
 *    agendan como citas.
 *  - En el Seguimiento de un pedido no va "Mis pedidos" (la flecha de atrás ya
 *    lleva allí), y "Carrito" solo si tiene productos.
 *  - En el Mapa tampoco: ahí estorba ver los negocios.
 *  - El botón Carrito es, además, el DESTINO de la animación del paquete:
 *    registra su posición y rebota cuando un paquete aterriza.
 *  - Mis pedidos es de vidrio: se ve a través la lista que pasa detrás
 *    (Explorar o la tienda). Carrito, el principal, sigue sólido.
 */
import React, { useCallback, useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../AuthContext';
import { useCart } from '../CartContext';
import { encogida } from '../encogerAlDesplazar';
import { aperturaPanel, usePanelCatalogosAbierto } from '../panelCatalogos';
import { SeccionCatalogo } from '../navTypes';
import { navigationRef } from '../RootNavigation';
import { font, makeStyles, radius, useTheme } from '../theme';
import { Objetivo } from '../tutorial/Objetivo';
import { PressableScale } from './anim';
import { ALTO_BARRA_CATALOGO, FONDO_VIDRIO_EXPLORAR, MARGEN_BARRA_CATALOGO } from './BarraCatalogo';
import { FONDO_VIDRIO_NEGOCIO } from '../fondosVidrio';
import SuperficieVidrio, { useTintaVidrio } from './SuperficieVidrio';
import { useFlyToCart } from './FlyToCart';
import Icon from './Icon';

/** Rutas del flujo cliente donde la barra queda fija. */
const RUTAS_CLIENTE = new Set([
  'Explorar',
  'Negocio',
  'PedidoDetalle',
]);

/** Alto y ancho de los botones y su distancia al borde inferior (sobre el área segura). */
export const ALTO_BARRA_CLIENTE = 50;
export const ANCHO_BARRA_CLIENTE = 148;
export const MARGEN_BARRA_CLIENTE = 14;
/** Separación entre los dos botones y alto de la pila completa. */
const SEPARACION_BOTONES = 10;

/** Tapas de la «caja» del carrito: dos líneas sobre el borde de arriba. */
const GROSOR_TAPA = 6;
const RADIO_BOTON = ALTO_BARRA_CLIENTE / 2;
const LARGO_TAPA = (ANCHO_BARRA_CLIENTE - ALTO_BARRA_CLIENTE) / 2 - 2;
const GIRO_TAPA = 128;
export const ALTO_PILA_CLIENTE = ALTO_BARRA_CLIENTE * 2 + SEPARACION_BOTONES;
/** Al desplazar la lista: tamaño y opacidad de los botones. */
const ESCALA_ENCOGIDA = 0.82;
const OPACIDAD_ENCOGIDA = 0.7;

/** Separación horizontal entre los botones y lo que va a su lado (el aviso de ayuda). */
export const SEPARACION_LADO_CLIENTE = 12;

type Props = { ruta?: string; seccion?: SeccionCatalogo };

/** Catálogos donde no se compra nada: sin Carrito ni Mis pedidos. */
const SECCIONES_SIN_COMPRA = new Set<SeccionCatalogo>(['servicios', 'propiedades', 'empleos', 'transporte', 'actividades']);

/** ¿Van los botones en esta ruta? (según las reglas de arriba, sin el carrito). */
function vanBotones(esCliente: boolean, ruta?: string, seccion?: SeccionCatalogo): ruta is string {
  return esCliente && !!ruta && RUTAS_CLIENTE.has(ruta) && !(seccion && SECCIONES_SIN_COMPRA.has(seccion));
}

/**
 * ¿Se ve algún botón en la pantalla actual? Lo usa el aviso de ayuda para
 * ponerse a su lado. En el Seguimiento solo va el Carrito, si tiene productos.
 */
export function useHayBotonesCliente(): boolean {
  const { auth } = useAuth();
  const cart = useCart();
  const actual = navigationRef.isReady() ? navigationRef.getCurrentRoute() : undefined;
  const seccion = (actual?.params as { seccion?: SeccionCatalogo } | undefined)?.seccion;
  const esCliente = auth?.user.roles.includes('usuario') ?? false;
  return vanBotones(esCliente, actual?.name, seccion) && (actual?.name !== 'PedidoDetalle' || cart.count > 0);
}

export default function BarraCliente({ ruta, seccion }: Props) {
  const { auth } = useAuth();
  const esCliente = auth?.user.roles.includes('usuario') ?? false;

  if (!vanBotones(esCliente, ruta, seccion)) {
    return null;
  }
  return <Barra ruta={ruta} />;
}

function Barra({ ruta }: { ruta: string }) {
  const { c } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const cart = useCart();
  const { registrarDestino, registrarAterrizaje, registrarTapas } = useFlyToCart();
  const tinta = useTintaVidrio();
  // Lo que pasa detrás de los botones; en el Seguimiento no hay: vidrio de respaldo.
  const fuente = ruta === 'Explorar' ? FONDO_VIDRIO_EXPLORAR : ruta === 'Negocio' ? FONDO_VIDRIO_NEGOCIO : undefined;

  const enSeguimiento = ruta === 'PedidoDetalle';
  const mostrarCarrito = !enSeguimiento || cart.count > 0;
  const mostrarPedidos = !enSeguimiento;
  const bottom =
    insets.bottom + MARGEN_BARRA_CLIENTE + (ruta === 'Explorar' ? MARGEN_BARRA_CATALOGO + ALTO_BARRA_CATALOGO : 0);

  // --- Destino del paquete volador: centro del botón Carrito ---
  const carritoRef = useRef<View>(null);
  const medirCarrito = useCallback(() => {
    carritoRef.current?.measureInWindow((x, y, w, h) => {
      if (Number.isFinite(x)) {
        // Un poco arriba del centro: el producto entra por las tapas abiertas.
        registrarDestino({ x: x + w / 2, y: y + h * 0.35 });
      }
    });
  }, [registrarDestino]);

  useEffect(() => {
    if (!mostrarCarrito) {
      registrarDestino(null);
      return;
    }
    // Pequeña espera para que el layout (y el offset de la barra) se asiente.
    const t = setTimeout(medirCarrito, 60);
    return () => clearTimeout(t);
  }, [mostrarCarrito, ruta, medirCarrito, registrarDestino]);

  useEffect(() => () => registrarDestino(null), [registrarDestino]);

  // --- Rebote del carrito al aterrizar un paquete ---
  const rebote = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    registrarAterrizaje(() => {
      rebote.setValue(1);
      Animated.sequence([
        Animated.spring(rebote, { toValue: 1.18, speed: 40, bounciness: 0, useNativeDriver: true }),
        Animated.spring(rebote, { toValue: 1, speed: 20, bounciness: 14, useNativeDriver: true }),
      ]).start();
    });
    return () => registrarAterrizaje(null);
  }, [registrarAterrizaje, rebote]);

  // --- Tapas: se abren mientras el muñequito lanza y se cierran al entrar ---
  const tapas = useRef(new Animated.Value(0)).current;
  const tapasVisibles = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    registrarTapas(abiertas => {
      if (abiertas) {
        Animated.parallel([
          Animated.timing(tapasVisibles, { toValue: 1, duration: 120, useNativeDriver: true }),
          Animated.spring(tapas, { toValue: 1, speed: 14, bounciness: 12, useNativeDriver: true }),
        ]).start();
      } else {
        // Se cierran de golpe, quedan un momento como tapa y se desvanecen.
        Animated.sequence([
          Animated.spring(tapas, { toValue: 0, speed: 28, bounciness: 6, useNativeDriver: true }),
          Animated.delay(260),
          Animated.timing(tapasVisibles, { toValue: 0, duration: 220, useNativeDriver: true }),
        ]).start();
      }
    });
    return () => registrarTapas(null);
  }, [registrarTapas, tapas, tapasVisibles]);
  const giroIzquierda = tapas.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `-${GIRO_TAPA}deg`] });
  const giroDerecha = tapas.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${GIRO_TAPA}deg`] });

  // --- El contador late cuando cambia la cantidad ---
  const badge = useRef(new Animated.Value(1)).current;
  const primeraVez = useRef(true);
  useEffect(() => {
    if (primeraVez.current) {
      primeraVez.current = false;
      return;
    }
    badge.setValue(0.6);
    Animated.spring(badge, { toValue: 1, speed: 30, bounciness: 18, useNativeDriver: true }).start();
  }, [cart.count, badge]);

  // Se encogen hacia la esquina de abajo a la derecha (su lugar no se mueve).
  const escala = encogida.interpolate({ inputRange: [0, 1], outputRange: [1, ESCALA_ENCOGIDA] });
  const opacidad = encogida.interpolate({ inputRange: [0, 1], outputRange: [1, OPACIDAD_ENCOGIDA] });
  // En Explorar, con el panel de catálogos abierto (crece hacia arriba justo
  // aquí) se desvanecen y bajan un poco, y no reciben toques.
  const enExplorar = ruta === 'Explorar';
  const panelAbierto = usePanelCatalogosAbierto() && enExplorar;
  const apartado = enExplorar
    ? aperturaPanel.interpolate({ inputRange: [0, 0.4], outputRange: [1, 0], extrapolate: 'clamp' })
    : 1;
  const visibilidad = Animated.multiply(opacidad, apartado);
  const bajarPanel = enExplorar ? aperturaPanel.interpolate({ inputRange: [0, 1], outputRange: [0, 24] }) : 0;

  return (
    <Animated.View
      style={[
        styles.zona,
        styles.esquina,
        { bottom, opacity: visibilidad, transform: [{ translateY: bajarPanel }, { scale: escala }] },
      ]}
      pointerEvents={panelAbierto ? 'none' : 'box-none'}>
      {/* La key remonta la fila cuando cambia qué botones se ven, para que
          la transición entre en escena con la animación de Entrada. */}
      <Entrada key={`${mostrarCarrito}-${mostrarPedidos}`} style={styles.fila}>
        {mostrarCarrito && (
          <Animated.View
            ref={carritoRef}
            onLayout={medirCarrito}
            style={{ transform: [{ scale: rebote }] }}>
            <Objetivo id="barra.carrito">
              <PressableScale
                style={[styles.boton, styles.botonCarrito]}
                scaleTo={0.9}
                accessibilityRole="button"
                accessibilityLabel={cart.count > 0 ? `Carrito, ${cart.count} en total` : 'Carrito'}
                onPress={() => navigationRef.isReady() && navigationRef.navigate('Carrito')}>
                <Icon name="carrito" size={22} color={c.onAccent} strokeWidth={2} />
                <NombreBoton texto="Carrito" color={c.onAccent} />
              </PressableScale>
            </Objetivo>
            {/* Siempre montadas; se ven solo mientras entra un producto. */}
            <Animated.View
              pointerEvents="none"
              style={[styles.tapa, styles.tapaIzquierda, { opacity: tapasVisibles, transform: [{ rotate: giroIzquierda }] }]}
            />
            <Animated.View
              pointerEvents="none"
              style={[styles.tapa, styles.tapaDerecha, { opacity: tapasVisibles, transform: [{ rotate: giroDerecha }] }]}
            />
            {cart.count > 0 && (
              <Animated.View pointerEvents="none" style={[styles.badge, { transform: [{ scale: badge }] }]}>
                <Text style={styles.badgeTxt}>{cart.count}</Text>
              </Animated.View>
            )}
          </Animated.View>
        )}
        {mostrarPedidos && (
          <Objetivo id="barra.pedidos">
            <PressableScale
              style={styles.boton}
              scaleTo={0.9}
              accessibilityRole="button"
              accessibilityLabel="Mis pedidos"
              onPress={() => navigationRef.isReady() && navigationRef.navigate('MisPedidos')}>
              <SuperficieVidrio fuente={fuente} radio={RADIO_BOTON} />
              <Icon name="lista" size={22} color={tinta} strokeWidth={2} />
              <NombreBoton texto="Mis pedidos" color={tinta} />
            </PressableScale>
          </Objetivo>
        )}
      </Entrada>
    </Animated.View>
  );
}

/** El nombre junto al ícono: quien no reconoce el ícono lee qué hace el botón. */
function NombreBoton({ texto, color }: { texto: string; color: string }) {
  const styles = useStyles();
  return (
    <Text
      style={[styles.nombre, { color }]}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.8}
      maxFontSizeMultiplier={1.2}
      importantForAccessibility="no">
      {texto}
    </Text>
  );
}

/** Entra deslizándose desde abajo con fundido (al montar). */
function Entrada({ children, style }: { children: React.ReactNode; style?: object }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, {
      toValue: 1,
      duration: 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [a]);
  const translateY = a.interpolate({ inputRange: [0, 1], outputRange: [56, 0] });
  return (
    <Animated.View style={[style, { opacity: a, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  // Abajo a la derecha: deja libre el resto del ancho para ver la lista.
  zona: { position: 'absolute', right: 20, alignItems: 'flex-end' },
  esquina: { transformOrigin: 'right bottom' },
  fila: { flexDirection: 'column', gap: SEPARACION_BOTONES },
  // Radio = mitad del alto: con radius.pill algunos teléfonos dibujan esquinas rectas.
  // Sin fondo ni sombra propios: el Carrito los suma; Mis pedidos los toma de SuperficieVidrio.
  boton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: ANCHO_BARRA_CLIENTE,
    height: ALTO_BARRA_CLIENTE,
    paddingHorizontal: 16,
    borderRadius: ALTO_BARRA_CLIENTE / 2,
  },
  nombre: { flexShrink: 1, fontFamily: font.bold, fontSize: 15 },
  // Sólido: el botón principal queda firme; el vidrio va solo en Mis pedidos.
  botonCarrito: { backgroundColor: c.accent, ...shadow.gold },
  // Bisagras en los extremos del borde recto de arriba (donde termina la curva).
  tapa: {
    position: 'absolute',
    top: -GROSOR_TAPA / 2,
    width: LARGO_TAPA,
    height: GROSOR_TAPA,
    borderRadius: GROSOR_TAPA / 2,
    backgroundColor: c.accentStrong,
  },
  tapaIzquierda: { left: RADIO_BOTON, transformOrigin: 'left center' },
  tapaDerecha: { left: ANCHO_BARRA_CLIENTE - RADIO_BOTON - LARGO_TAPA, transformOrigin: 'right center' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 22,
    height: 22,
    borderRadius: radius.pill,
    paddingHorizontal: 6,
    backgroundColor: c.brand,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: c.bg,
  },
  badgeTxt: { color: c.onBrand, fontFamily: font.extra, fontSize: 11 },
}));
