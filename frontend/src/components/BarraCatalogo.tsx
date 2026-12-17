/**
 * Barra de Explorar: una píldora flotante abajo con hasta tres casillas, cada
 * una con su ícono y su nombre debajo:
 *  - Los catálogos principales, a un toque: Productos y Servicios.
 *  - «Más»: despliega hacia arriba los otros catálogos (Propiedades, Empleos,
 *    Transporte y Actividades). El que se elija toma el lugar de «Más», con su
 *    ícono, su nombre y una flechita: tocarlo de nuevo abre el menú para cambiar.
 * "Mi perfil" ya no va aquí: siempre está arriba a la derecha (HeaderPerfil).
 *
 * Solo salen los módulos que el administrador dejó encendidos en el panel web
 * (ver modulos.ts). Con tres o menos, todos van a un toque y no hay «Más»; con
 * uno solo, la barra no se muestra.
 *
 * El catálogo activo lleva una píldora suave detrás que, al tocar otro, se
 * desliza hasta él.
 *
 * Mientras la lista se desplaza la barra se encoge y se aclara un poco, y al
 * quedarse quieta vuelve a como estaba: ver encogerAlDesplazar. Las listas
 * avisan con `useDesplazarCatalogo()`.
 *
 * Flota sobre el contenido (Explorar es bordeABorde en App.tsx): las listas
 * dejan abajo `espacioAbajo` para que lo último no quede tapado. Con el
 * teclado abierto (escribiendo en el buscador) se esconde.
 */
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { avisarDesplazamiento, encogida } from '../encogerAlDesplazar';
import { EstadoModulos, useModulos } from '../modulos';
import { SeccionCatalogo } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { Objetivo } from '../tutorial/Objetivo';
import Icon, { IconName } from './Icon';
import MenuDesplegable, { OpcionMenu } from './MenuDesplegable';

type Seccion = { valor: SeccionCatalogo; titulo: string; icono: IconName; detalle: string };

/** Todos los catálogos, en el orden de la barra, con una línea que dice qué hay en cada uno. */
export const SECCIONES: Seccion[] = [
  { valor: 'productos', titulo: 'Productos', icono: 'bolsa', detalle: 'Tiendas, comida y mercado' },
  { valor: 'servicios', titulo: 'Servicios', icono: 'herramientas', detalle: 'Barberías, talleres y más' },
  { valor: 'propiedades', titulo: 'Propiedades', icono: 'casa', detalle: 'Casas, alquileres y patios' },
  { valor: 'empleos', titulo: 'Empleos', icono: 'maletin', detalle: 'Ofertas de trabajo' },
  { valor: 'transporte', titulo: 'Transporte', icono: 'bus', detalle: 'Moto, taxi y acarreos' },
  { valor: 'actividades', titulo: 'Actividades', icono: 'correr', detalle: 'Trote, bici, baile y más' },
];

/** Casillas de la barra: con más catálogos encendidos, los dos primeros y «Más». */
const MAX_CASILLAS = 3;

/** Qué catálogos van a un toque y cuáles dentro de «Más», según los encendidos. */
export function seccionesBarra(modulos: EstadoModulos): { directas: Seccion[]; mas: Seccion[] } {
  const activas = SECCIONES.filter(s => modulos[s.valor]);
  if (activas.length <= MAX_CASILLAS) return { directas: activas, mas: [] };
  return { directas: activas.slice(0, MAX_CASILLAS - 1), mas: activas.slice(MAX_CASILLAS - 1) };
}

/** Alto de la barra y su distancia al borde de abajo (sobre el área segura). */
export const ALTO_BARRA_CATALOGO = 68;
export const MARGEN_BARRA_CATALOGO = 10;

/** Tamaño y opacidad de la barra encogida (al desplazarse) respecto de lo normal. */
const ESCALA_ENCOGIDA = 0.84;
const OPACIDAD_ENCOGIDA = 0.7;
/** Relleno lateral de la barra y ancho máximo y alto de la píldora. */
const RELLENO_BARRA = 6;
const ANCHO_PILDORA = 88;
const ALTO_PILDORA = 56;

type Desplazamiento = { alDesplazar: () => void; espacioAbajo: number };
const DesplazamientoContexto = createContext<Desplazamiento>({ alDesplazar: avisarDesplazamiento, espacioAbajo: 0 });
export const ProveedorDesplazamiento = DesplazamientoContexto.Provider;

/** Para las listas de Explorar: su onScroll y el aire que dejan abajo. */
export function useDesplazarCatalogo() {
  return useContext(DesplazamientoContexto);
}

export default function BarraCatalogo({
  seccion,
  onCambiar,
  abajo,
}: {
  seccion: SeccionCatalogo;
  onCambiar: (seccion: SeccionCatalogo) => void;
  /** Distancia al borde de abajo de la pantalla. */
  abajo: number;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const teclado = useTecladoAbierto();
  const { directas, mas } = seccionesBarra(useModulos());
  const casillas = directas.length + (mas.length > 0 ? 1 : 0);
  const principal = directas.findIndex(s => s.valor === seccion);
  const enMas = mas.some(s => s.valor === seccion);
  const indice = principal >= 0 ? principal : enMas ? directas.length : 0;
  // Ancho de la barra (medido) y posición de la píldora: va de un ícono al otro.
  const [ancho, setAncho] = useState(0);
  const posicion = useRef(new Animated.Value(indice)).current;
  useEffect(() => {
    Animated.spring(posicion, {
      toValue: indice,
      speed: 16,
      bounciness: 7,
      useNativeDriver: true,
    }).start();
  }, [indice, posicion]);
  // Con un solo catálogo encendido no hay a dónde cambiar.
  if (teclado || casillas < 2) return null;

  const casilla = (ancho - RELLENO_BARRA * 2) / casillas;
  // La píldora no pasa del ancho de su casilla (teléfonos angostos).
  const anchoPildora = Math.min(ANCHO_PILDORA, casilla);
  const xPildora = (i: number) => RELLENO_BARRA + i * casilla + (casilla - anchoPildora) / 2;
  const lugares = Array.from({ length: casillas }, (_, i) => i);
  const deslizar = posicion.interpolate({ inputRange: lugares, outputRange: lugares.map(xPildora) });

  const escala = encogida.interpolate({ inputRange: [0, 1], outputRange: [1, ESCALA_ENCOGIDA] });
  const opacidad = encogida.interpolate({ inputRange: [0, 1], outputRange: [1, OPACIDAD_ENCOGIDA] });
  // Encoge hacia abajo: el borde inferior se queda en su sitio.
  const bajar = encogida.interpolate({
    inputRange: [0, 1],
    outputRange: [0, (ALTO_BARRA_CATALOGO * (1 - ESCALA_ENCOGIDA)) / 2],
  });

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.zona,
        { bottom: abajo, opacity: opacidad, transform: [{ translateY: bajar }, { scale: escala }] },
      ]}>
      <Objetivo
        id="catalogo.selector"
        style={styles.barra}
        accessibilityRole="tablist"
        onLayout={e => setAncho(e.nativeEvent.layout.width)}>
        <View style={[StyleSheet.absoluteFill, styles.fondo]} />
        {ancho > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[styles.pildora, { width: anchoPildora, transform: [{ translateX: deslizar }] }]}
          />
        )}
        {directas.map(s => {
          const activa = s.valor === seccion;
          return (
            <Pressable
              key={s.valor}
              style={styles.pestana}
              accessibilityRole="tab"
              accessibilityLabel={s.titulo}
              accessibilityState={{ selected: activa }}
              onPress={() => !activa && onCambiar(s.valor)}>
              <View style={styles.marca}>
                <Icon name={s.icono} size={24} color={c.textStrong} strokeWidth={activa ? 2.4 : 1.9} />
                <NombrePestana texto={s.titulo} activa={activa} />
              </View>
            </Pressable>
          );
        })}
        {mas.length > 0 && (
          <Objetivo id="catalogo.mas" style={styles.casillaMenu}>
            <PestanaMas secciones={mas} seccion={seccion} onCambiar={onCambiar} />
          </Objetivo>
        )}
      </Objetivo>
    </Animated.View>
  );
}

/**
 * «Más»: despliega hacia arriba los otros catálogos, angosto como el de "Mi
 * perfil". Si el catálogo activo es uno de ellos, la casilla lo muestra (ícono
 * y nombre) con una flechita que avisa que desde ahí se cambia a otro.
 */
function PestanaMas({
  secciones,
  seccion,
  onCambiar,
}: {
  secciones: Seccion[];
  seccion: SeccionCatalogo;
  onCambiar: (s: SeccionCatalogo) => void;
}) {
  const styles = useStyles();
  const elegida = secciones.find(s => s.valor === seccion);
  return (
    <MenuDesplegable
      icono={elegida?.icono ?? 'cuadricula'}
      etiqueta="Más catálogos"
      haciaArriba
      estilo={styles.casillaMenu}
      renglones={elegir =>
        secciones.map(s => (
          <OpcionMenu
            key={s.valor}
            icono={s.icono}
            titulo={s.titulo}
            detalle={s.detalle}
            activa={s.valor === seccion}
            onPress={() => elegir(() => s.valor !== seccion && onCambiar(s.valor))}
          />
        ))
      }
      boton={(abierto, onPress) => <BotonMas elegida={elegida} abierto={abierto} onPress={onPress} />}
    />
  );
}

function BotonMas({ elegida, abierto, onPress }: { elegida?: Seccion; abierto: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      style={styles.pestana}
      accessibilityRole="button"
      accessibilityLabel={elegida ? `${elegida.titulo}. Más catálogos` : 'Más catálogos'}
      accessibilityState={{ selected: !!elegida, expanded: abierto }}
      onPress={onPress}>
      <View style={styles.marca}>
        <FondoActivo visible={abierto} />
        <View style={styles.iconoMas}>
          <Icon name={elegida?.icono ?? 'cuadricula'} size={24} color={c.textStrong} strokeWidth={elegida ? 2.4 : 1.9} />
          {/* El menú sale hacia arriba: la flecha apunta arriba y, abierto, abajo. */}
          {elegida && (
            <View style={[styles.flecha, abierto ? styles.flechaAbajo : styles.flechaArriba]}>
              <Icon name="chevron" size={12} color={c.textStrong} strokeWidth={2.6} />
            </View>
          )}
        </View>
        <NombrePestana texto={elegida?.titulo ?? 'Más'} activa={!!elegida || abierto} />
      </View>
    </Pressable>
  );
}

/**
 * El nombre debajo del ícono, para quien no reconoce los íconos solos. Una
 * sola línea: en un teléfono angosto la letra se achica un poco antes de cortarse.
 */
function NombrePestana({ texto, activa }: { texto: string; activa: boolean }) {
  const styles = useStyles();
  return (
    <Text
      style={[styles.nombre, activa && styles.nombreActivo]}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.72}
      maxFontSizeMultiplier={1.2}
      // Ya lo dice la pestaña (accessibilityLabel): no se lee dos veces.
      importantForAccessibility="no">
      {texto}
    </Text>
  );
}

/**
 * La píldora suave detrás del ícono activo. Siempre está montada y solo se
 * muestra u oculta: si el fondo se le agrega a una vista que ya estaba en
 * pantalla, Android (RN 0.86) la dibuja sin las esquinas redondeadas.
 */
function FondoActivo({ visible }: { visible: boolean }) {
  const styles = useStyles();
  return <View pointerEvents="none" style={[styles.fondoActivo, { opacity: visible ? 1 : 0 }]} />;
}

function useTecladoAbierto() {
  const [abierto, setAbierto] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const subs = [
      Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setAbierto(true)),
      Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setAbierto(false)),
    ];
    return () => subs.forEach(sub => sub.remove());
  }, []);
  return abierto;
}

const useStyles = makeStyles((c, shadow) => ({
  // Margen corto: cada nombre necesita su ancho en teléfonos angostos.
  zona: { position: 'absolute', left: 12, right: 12, alignItems: 'center' },
  barra: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    // Tres casillas: no se estira de borde a borde en pantallas anchas.
    maxWidth: 360,
    height: ALTO_BARRA_CATALOGO,
    paddingHorizontal: RELLENO_BARRA,
    borderRadius: radius.pill,
  },
  fondo: {
    borderRadius: radius.pill,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    ...shadow.card,
  },
  pestana: { flex: 1, alignItems: 'center', justifyContent: 'center', height: '100%' },
  // La del catálogo activo: una sola, que se desliza (radio = mitad del alto).
  pildora: {
    position: 'absolute',
    left: 0,
    top: (ALTO_BARRA_CATALOGO - ALTO_PILDORA) / 2,
    height: ALTO_PILDORA,
    borderRadius: ALTO_PILDORA / 2,
    backgroundColor: c.surface2,
  },
  // «Más»: la casilla que mide MenuDesplegable.
  casillaMenu: { flex: 1, height: '100%' },
  // La flechita de «Más» va a la derecha del ícono, sin correrlo del centro.
  iconoMas: { width: 24, height: 24 },
  flecha: { position: 'absolute', top: 6, right: -14 },
  flechaArriba: { transform: [{ rotate: '-90deg' }] },
  flechaAbajo: { transform: [{ rotate: '90deg' }] },
  // Ícono y nombre, del ancho de la píldora (o de la casilla si es más angosta).
  marca: {
    width: '100%',
    maxWidth: ANCHO_PILDORA,
    height: ALTO_PILDORA,
    paddingHorizontal: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  nombre: { color: c.text, fontFamily: font.medium, fontSize: 12, lineHeight: 15 },
  nombreActivo: { color: c.textStrong, fontFamily: font.bold },
  // Radio exacto (la mitad del alto): con radius.pill (999) algunos
  // teléfonos dibujan la píldora con esquinas rectas.
  fondoActivo: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: ALTO_PILDORA / 2,
    backgroundColor: c.surface2,
  },
}));
