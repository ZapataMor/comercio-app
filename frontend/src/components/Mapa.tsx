/**
 * Piezas del mapa de Vitrina: MapLibre con las calles de OpenStreetMap (sin
 * clave ni cuenta de Google; el estilo vive en estiloMapa.ts).
 *
 *  - <MapaVitrina>: el mapa con el estilo del modo (día/noche), centrado en
 *    Maicao por defecto. Se mueve con su ref: irA(), acercarA() y encuadrar().
 *  - <PinNegocio> / <PinDomiciliario>: marcadores con el look de la app.
 *  - <PinPropiedad>: el precio de una casa o un patio en una píldora.
 *  - <PinSolicitud>: lo que ofrece un pasajero, para el conductor.
 *  - <PinCercano> / <NubeCercano> / <CirculoCercania>: «¿Qué hay cerca?» de una propiedad.
 *  - abrirEnGoogleMaps(): la ruta en Google Maps (solo un enlace). La de
 *    dentro de la app la abre comoLlegar() (src/comoLlegar.ts).
 *  - haceCuanto(): "ahora mismo" / "hace 40 s" / "hace 2 min".
 */
import {
  Camera,
  CameraRef,
  GeoJSONSource,
  Layer,
  LogManager,
  Map as MapaNativo,
  MapProps,
  MapRef,
  Marker,
  NativeUserLocation,
} from '@maplibre/maplibre-react-native';
import React, { ReactNode, Ref, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, StyleProp, Text, View, ViewStyle } from 'react-native';
import { Coordenadas, imagenUrl, LugarCercano, ModoRuta, TipoPropiedad, UbicacionEnVivo } from '../api';
import { aCuantasCuadras, circulo, iconoCercano } from '../lugaresCercanos';
import { precioCorto, tipoPropiedad } from '../propiedades';
import { Colores, font, makeStyles, radius, useTheme } from '../theme';
import { distanciaMetros } from '../ubicacion';
import { PressableScale } from './anim';
import { EscenaCarga } from './mascota/CargaMascota';
import { useCargaDemorada } from './mascota/useCargaDemorada';
import { ESTILOS_MAPA } from './estiloMapa';
import Icon, { IconName } from './Icon';
import { vidrioNativoDisponible } from './VidrioNativo';

// Al mover el mapa se cancelan las descargas de lo que ya no se ve: no es un
// fallo y no debe salir como advertencia.
LogManager.onLog(e => e.tag === 'Mbgl-HttpRequest' && /cancel/i.test(e.message));

/** Qué se ve del mapa: el punto del centro y qué tan cerca. */
export type Vista = { centro: Coordenadas; zoom: number };

/** Niveles de zoom con nombre (MapLibre: uno menos que el de Google). */
export const ZOOM = { ciudad: 12.4, zona: 14, barrio: 15, cuadra: 16, puerta: 16.5 };

/** Centro de Maicao, con el casco urbano a la vista. */
export const MAICAO: Vista = { centro: { lat: 11.3826, lng: -72.2432 }, zoom: ZOOM.ciudad };

/** Vista centrada en un punto (por defecto, zoom de barrio). */
export function vistaDe(p: Coordenadas, zoom = ZOOM.barrio): Vista {
  return { centro: p, zoom };
}

type Margen = { top: number; right: number; bottom: number; left: number };
type Esquina = NonNullable<MapProps['attributionPosition']>;

/** Lo que las pantallas pueden pedirle al mapa. */
export type MapaRef = {
  /** Lleva el centro a un punto, con animación. */
  irA(p: Coordenadas, zoom?: number): void;
  /**
   * Acerca el mapa a un pin hasta verlo bien (si ya se ve más de cerca, no lo
   * aleja). `tapado` es el alto de lo que cubre la parte de abajo (la tarjeta
   * del pin): el pin queda en el centro de lo que se alcanza a ver.
   */
  acercarA(p: Coordenadas, tapado?: number): void;
  /**
   * Mueve solo el centro hasta `p` en `duracion` ms, a velocidad pareja (sin
   * tocar el zoom): para ir detrás de algo que se desliza al mismo ritmo.
   */
  seguir(p: Coordenadas, duracion: number): void;
  /** Encuadra varios puntos a la vez. */
  encuadrar(puntos: Coordenadas[], margen?: Margen): void;
};

/** Metros por punto de pantalla en el ecuador con zoom 0 (teselas de 512). */
const METROS_POR_PUNTO = 78271.517;
const METROS_POR_GRADO = 111319.49;

/** El centro que deja a `p` `puntos` de pantalla por encima de la mitad del mapa. */
export function centroBajo(p: Coordenadas, puntos: number, zoom: number): Coordenadas {
  const metros = (puntos * METROS_POR_PUNTO * Math.cos((p.lat * Math.PI) / 180)) / 2 ** zoom;
  return { lat: p.lat - metros / METROS_POR_GRADO, lng: p.lng };
}

const lngLat = (p: Coordenadas): [number, number] => [p.lng, p.lat];

/** Caja [oeste, sur, este, norte] que contiene los puntos. */
function limitesDe(puntos: Coordenadas[]): [number, number, number, number] {
  const lats = puntos.map(p => p.lat);
  const lngs = puntos.map(p => p.lng);
  return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
}

type MapaProps = {
  ref?: Ref<MapaRef>;
  style?: StyleProp<ViewStyle>;
  /** Dónde arranca el mapa (por defecto, Maicao). */
  vistaInicial?: Vista;
  /** Si arranca encuadrando varios puntos, en vez de vistaInicial. */
  encuadreInicial?: { puntos: Coordenadas[]; margen: Margen };
  /** Vista fija: el mapa la sigue cada vez que cambia (vista previa). */
  vista?: Vista;
  /** Sin gestos: ni mover ni acercar. */
  quieto?: boolean;
  /** Muestra el punto de la persona (ya con el permiso concedido). */
  miUbicacion?: boolean;
  /** Mapa pequeño con esquinas redondeadas: se recorta al marco. */
  recortado?: boolean;
  /**
   * nativeID del mapa para que los botones de vidrio de encima (VidrioNativo)
   * lo vean a través. Con el vidrio nativo el mapa se dibuja en TextureView:
   * la SurfaceView no se deja grabar y el vidrio solo vería el fondo.
   */
  fondoVidrio?: string;
  /** Dónde va el botón de créditos del mapa (OpenStreetMap). */
  creditos?: Esquina;
  onPress?: () => void;
  /** El mapa terminó de moverse: su nuevo centro. */
  onMover?: (centro: Coordenadas) => void;
  /** La persona empezó a mover el mapa con el dedo. */
  onArrastrar?: () => void;
  children?: ReactNode;
};

/** El mapa con el estilo del modo vigente; por defecto, Maicao. */
export function MapaVitrina({
  ref,
  style,
  vistaInicial = MAICAO,
  encuadreInicial,
  vista,
  quieto,
  miUbicacion,
  recortado,
  fondoVidrio,
  creditos = { bottom: 8, left: 8 },
  onPress,
  onMover,
  onArrastrar,
  children,
}: MapaProps) {
  const { modo } = useTheme();
  const styles = useStyles();
  const [estiloListo, setEstiloListo] = useState<typeof modo | null>(null);
  const mostrarCarga = useCargaDemorada(estiloListo !== modo);
  const camara = useRef<CameraRef>(null);
  const nativo = useRef<MapRef>(null);

  useImperativeHandle(ref, () => ({
    irA: (p, zoom) => camara.current?.easeTo({ center: lngLat(p), zoom, duration: 600 }),
    acercarA: async (p, tapado = 0) => {
      const actual = await nativo.current?.getZoom().catch(() => 0);
      const zoom = Math.max(actual ?? 0, ZOOM.puerta);
      camara.current?.easeTo({ center: lngLat(centroBajo(p, tapado / 2, zoom)), zoom, duration: 700, easing: 'ease' });
    },
    seguir: (p, duracion) => camara.current?.easeTo({ center: lngLat(p), duration: duracion, easing: 'linear' }),
    encuadrar: (puntos, margen) => {
      if (puntos.length === 0) return;
      camara.current?.fitBounds(limitesDe(puntos), { padding: margen, duration: 600, easing: 'ease' });
    },
  }));

  // Solo cuenta al abrir: se calcula una vez y no se le manda al mapa nativo
  // un objeto nuevo con cada render de la pantalla.
  const [inicial] = useState(() =>
    encuadreInicial
      ? { bounds: limitesDe(encuadreInicial.puntos), padding: encuadreInicial.margen }
      : { center: lngLat(vistaInicial.centro), zoom: vistaInicial.zoom },
  );

  return (
    <View style={style} nativeID={fondoVidrio} collapsable={fondoVidrio ? false : undefined}>
      <MapaNativo
        ref={nativo}
        style={styles.mapaInterior}
        onDidFinishLoadingStyle={() => setEstiloListo(modo)}
        onDidFinishLoadingMap={() => setEstiloListo(modo)}
        onDidFailLoadingMap={() => setEstiloListo(modo)}
        mapStyle={ESTILOS_MAPA[modo]}
        androidView={recortado || (fondoVidrio && vidrioNativoDisponible) ? 'texture' : 'surface'}
        dragPan={!quieto}
        touchZoom={!quieto}
        doubleTapZoom={!quieto}
        doubleTapHoldZoom={!quieto}
        // Siempre con el norte arriba y visto desde arriba: no hay brújula para volver.
        touchRotate={false}
        touchPitch={false}
        logo={false}
        compass={false}
        attribution
        attributionPosition={creditos}
        onPress={onPress && (() => onPress())}
        onRegionWillChange={onArrastrar && (e => e.nativeEvent.userInteraction && onArrastrar())}
        onRegionDidChange={
          onMover && (e => onMover({ lat: e.nativeEvent.center[1], lng: e.nativeEvent.center[0] }))
        }>
        <Camera
          ref={camara}
          initialViewState={inicial}
          minZoom={5}
          maxZoom={18.5}
          {...(vista ? { center: lngLat(vista.centro), zoom: vista.zoom, duration: 0 } : null)}
        />
        {miUbicacion && <NativeUserLocation />}
        {children}
      </MapaNativo>
      {mostrarCarga && (
        <View pointerEvents="none" style={styles.preparandoMapa}>
          <EscenaCarga compacto accion="pintar" texto="Preparando el mapa" />
        </View>
      )}
    </View>
  );
}

/**
 * El toque en un pin también le llega al mapa (el evento sube): se corta
 * aquí, o el mapa lo tomaría como un toque en vacío y quitaría la selección.
 */
function alTocarPin(onPress: () => void) {
  return (e: { stopPropagation(): void }) => {
    e.stopPropagation();
    onPress();
  };
}

type PinNegocioProps = {
  punto: Coordenadas;
  nombre: string;
  imagen?: string | null;
  abierto?: boolean;
  seleccionado?: boolean;
  onPress?: () => void;
};

/** Marcador de un negocio: su foto (o una tienda) en una gota con punta. */
export function PinNegocio({ punto, nombre, imagen, abierto = true, seleccionado, onPress }: PinNegocioProps) {
  const { c } = useTheme();
  const styles = useStyles();
  const uri = imagenUrl(imagen);
  const color = seleccionado ? c.accent : abierto ? c.brand : c.mutedSoft;

  return (
    <Marker
      lngLat={lngLat(punto)}
      anchor="bottom"
      style={seleccionado ? styles.encima : abierto ? styles.medio : styles.debajo}
      onPress={onPress && alTocarPin(onPress)}
      accessibilityLabel={nombre}>
      <View style={styles.pin}>
        <View style={[styles.gota, seleccionado && styles.gotaGrande, { borderColor: color }]}>
          {uri ? (
            <Image source={{ uri }} resizeMethod="resize" style={[styles.foto, !abierto && styles.fotoCerrado]} />
          ) : (
            <Icon name="tienda" size={seleccionado ? 22 : 18} color={color} />
          )}
        </View>
        <View style={[styles.punta, { borderTopColor: color }]} />
      </View>
    </Marker>
  );
}

/**
 * Marcador del punto de entrega (o de la casa del cliente): una casa en el
 * color de acento. Con `icono`, otro dibujo (el punto de encuentro de una
 * actividad lleva a alguien corriendo).
 */
export function PinEntrega({
  punto,
  nombre = 'Punto de entrega',
  icono = 'casa',
  color,
  onPress,
}: {
  punto: Coordenadas;
  nombre?: string;
  icono?: IconName;
  /** Otro color de fondo (el del tramo que lleva a ese punto). */
  color?: string;
  onPress?: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const fondo = color ?? c.accent;

  return (
    <Marker
      lngLat={lngLat(punto)}
      anchor="bottom"
      style={styles.encima}
      onPress={onPress && alTocarPin(onPress)}
      accessibilityLabel={nombre}>
      <View style={styles.pin}>
        <View style={[styles.gota, styles.gotaEntrega, { backgroundColor: fondo }]}>
          <Icon name={icono} size={18} color={color ? c.surface : c.onAccent} />
        </View>
        <View style={[styles.punta, { borderTopColor: fondo }]} />
      </View>
    </Marker>
  );
}

/**
 * Marcador del domiciliario: la moto en un círculo del color de acento. Con
 * `icono`, otro vehículo (el carro o el camión de un conductor de Transporte).
 */
export function PinDomiciliario({
  punto,
  nombre,
  apagado,
  icono = 'moto',
  onPress,
}: {
  punto: Coordenadas;
  nombre?: string;
  /** En turno pero sin entrega: más tenue. */
  apagado?: boolean;
  icono?: IconName;
  onPress?: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();

  return (
    <Marker
      lngLat={lngLat(punto)}
      anchor="center"
      style={styles.arribaDeTodo}
      onPress={onPress && alTocarPin(onPress)}
      accessibilityLabel={nombre ?? 'Domiciliario'}>
      <View style={[styles.moto, apagado && styles.motoApagada]}>
        <Icon name={icono} size={20} color={apagado ? c.text : c.onAccent} />
      </View>
    </Marker>
  );
}

/** Color de cada tipo de propiedad en el mapa (legible en los dos modos). */
export function colorPropiedad(c: Colores, tipo: TipoPropiedad): string {
  return tipo === 'venta' ? c.success : tipo === 'alquiler' ? c.info : c.accent;
}

/**
 * Marcador de una propiedad: su precio corto en una píldora con el ícono y
 * el borde del color de su tipo. Seleccionada, se rellena y queda encima.
 */
export function PinPropiedad({
  punto,
  tipo,
  precio,
  nombre,
  seleccionado,
  onPress,
}: {
  punto: Coordenadas;
  tipo: TipoPropiedad;
  precio: number;
  nombre: string;
  seleccionado?: boolean;
  onPress?: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const color = colorPropiedad(c, tipo);
  const fondo = seleccionado ? c.brand : c.surface;
  const texto = seleccionado ? c.onBrand : c.textStrong;

  return (
    <Marker
      lngLat={lngLat(punto)}
      anchor="bottom"
      style={seleccionado ? styles.encima : styles.medio}
      onPress={onPress && alTocarPin(onPress)}
      accessibilityLabel={`${tipoPropiedad(tipo).texto}: ${nombre}, ${precioCorto(precio)}`}>
      <View style={styles.pin}>
        <View style={[styles.precio, { backgroundColor: fondo, borderColor: color }, seleccionado && styles.precioGrande]}>
          <Icon name={tipoPropiedad(tipo).icono} size={seleccionado ? 15 : 13} color={seleccionado ? c.onBrand : color} strokeWidth={2.2} />
          <Text style={[styles.precioTxt, { color: texto }, seleccionado && styles.precioTxtGrande]}>{precioCorto(precio)}</Text>
        </View>
        <View style={[styles.punta, { borderTopColor: color }]} />
      </View>
    </Marker>
  );
}

/**
 * Una solicitud de viaje para el conductor: lo que ofrece el pasajero, donde
 * hay que recogerlo. Elegida solo cambia de color (ver PinCercano); con otra
 * elegida queda tenue, para que se vea el recorrido de esa.
 */
export function PinSolicitud({
  punto,
  precio,
  nombre,
  seleccionado,
  tenue,
  oculto,
  onPress,
}: {
  punto: Coordenadas;
  precio: number;
  nombre: string;
  seleccionado?: boolean;
  tenue?: boolean;
  /** No se ve ni se toca (sin desmontarlo: MapLibre recolocaría los demás). */
  oculto?: boolean;
  onPress?: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const texto = `$${precio.toLocaleString('es-CO')}`;

  return (
    <Marker
      lngLat={lngLat(punto)}
      anchor="bottom"
      style={styles.medio}
      onPress={onPress && alTocarPin(onPress)}
      accessibilityLabel={`${nombre} ofrece ${texto}`}>
      <View style={[styles.pin, { opacity: oculto ? 0 : tenue ? 0.45 : 1 }]}>
        <View style={[styles.precio, styles.precioGrande, { backgroundColor: seleccionado ? c.brand : c.surface, borderColor: seleccionado ? c.brand : c.accent }]}>
          <Text style={[styles.precioTxt, styles.precioTxtGrande, { color: seleccionado ? c.onBrand : c.textStrong }]}>{texto}</Text>
        </View>
        <View style={[styles.punta, { borderTopColor: seleccionado ? c.brand : c.accent }]} />
      </View>
    </Marker>
  );
}

/**
 * Lugar cerca de una propiedad: su dibujo en un círculo (borde azul si lo
 * puso el administrador, del color de la marca si es un negocio de Vitrina).
 * Seleccionado solo cambia de color: ni su tamaño ni su capa cambian, porque
 * MapLibre recoloca TODOS los marcadores cuando uno crece o cambia de zIndex
 * (los demás se desordenaban). El nombre y la distancia van en <NubeCercano>.
 */
export function PinCercano({
  lugar,
  metrosCuadra,
  seleccionado,
  onPress,
}: {
  lugar: LugarCercano;
  metrosCuadra?: number;
  seleccionado?: boolean;
  onPress?: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const color = lugar.origen === 'negocio' ? c.brand : c.info;
  const distancia = aCuantasCuadras(lugar.distancia_m, metrosCuadra);

  return (
    <Marker
      lngLat={lngLat(lugar)}
      anchor="bottom"
      style={styles.debajo}
      onPress={onPress && alTocarPin(onPress)}
      accessibilityLabel={`${lugar.nombre}, ${lugar.categoria_texto}, ${distancia}`}>
      <View style={styles.pin}>
        <View style={[styles.cercano, { borderColor: color, backgroundColor: seleccionado ? color : c.surface }]}>
          <Icon
            name={iconoCercano(lugar.categoria)}
            size={15}
            color={seleccionado ? (lugar.origen === 'negocio' ? c.onBrand : c.surface) : color}
            strokeWidth={2.2}
          />
        </View>
        <View style={[styles.punta, { borderTopColor: color }]} />
      </View>
    </Marker>
  );
}

/** Alto del pin de un lugar (círculo + punta): la nube sale justo encima. */
const ALTO_PIN_CERCANO = 30 + 8;

/**
 * Nube con el nombre y a cuántas cuadras está el lugar elegido. Es un
 * marcador aparte (se pinta de último, encima de todo) para no cambiar el
 * tamaño del pin: tocarla abre el negocio si es de Vitrina.
 */
export function NubeCercano({
  lugar,
  metrosCuadra,
  onPress,
}: {
  lugar: LugarCercano;
  metrosCuadra?: number;
  onPress?: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const color = lugar.origen === 'negocio' ? c.brand : c.info;

  return (
    <Marker
      lngLat={lngLat(lugar)}
      anchor="bottom"
      offset={[0, -(ALTO_PIN_CERCANO + 6)]}
      style={styles.arribaDeTodo}
      onPress={onPress && alTocarPin(onPress)}
      accessibilityLabel={lugar.nombre}>
      <View style={[styles.nube, { borderColor: color }]}>
        <Text style={styles.nubeNombre} numberOfLines={1}>{lugar.nombre}</Text>
        <Text style={styles.nubeDetalle} numberOfLines={1}>{lugar.detalle ?? lugar.categoria_texto}</Text>
        <Text style={styles.nubeDistancia}>{aCuantasCuadras(lugar.distancia_m, metrosCuadra)}</Text>
        {lugar.origen === 'negocio' && <Text style={[styles.nubeAccion, { color }]}>Toca para ver el negocio</Text>}
      </View>
    </Marker>
  );
}

/** Círculo tenue de `radioM` metros alrededor de una propiedad (las cuadras que se miran). */
export function CirculoCercania({ centro, radioM }: { centro: Coordenadas; radioM: number }) {
  const { c } = useTheme();
  const datos = useMemo(
    () => ({
      type: 'Feature' as const,
      properties: {},
      geometry: { type: 'Polygon' as const, coordinates: [circulo(centro, radioM)] },
    }),
    [centro, radioM],
  );
  // El color y el trazo no cambian: solo la forma (MapLibre conserva lo que se le quita a una capa viva).
  return (
    <GeoJSONSource id="cercania-fuente" data={datos}>
      <Layer id="cercania-relleno" type="fill" paint={{ 'fill-color': c.accent, 'fill-opacity': 0.1 }} />
      <Layer
        id="cercania-borde"
        type="line"
        paint={{ 'line-color': c.accent, 'line-width': 2, 'line-dasharray': [2, 1.5] }}
      />
    </GeoJSONSource>
  );
}

/** "ahora mismo" / "hace 40 s" / "hace 2 min". */
export function haceCuanto(segundos: number): string {
  if (segundos < 15) return 'ahora mismo';
  if (segundos < 60) return `hace ${segundos} s`;
  return `hace ${Math.round(segundos / 60)} min`;
}

/**
 * Abre la ruta hasta `destino` en Google Maps (o en el navegador si no está
 * instalada). Con texto, Google busca la dirección por su cuenta.
 */
export function abrirEnGoogleMaps(destino: Coordenadas | string, modo: ModoRuta = 'moto') {
  const valor = typeof destino === 'string' ? encodeURIComponent(destino) : `${destino.lat},${destino.lng}`;
  const viaje = modo === 'pie' ? 'walking' : 'driving';
  Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${valor}&travelmode=${viaje}`).catch(() => {});
}

/** Aire alrededor de los pines al encuadrarlos (el de arriba mide más). */
const MARGEN_SEGUIMIENTO: Margen = { top: 70, right: 60, bottom: 50, left: 60 };

/** Lo mínimo que gira el botón de refrescar, para que se note que hizo algo. */
const REFRESCO_MIN_MS = 600;

/**
 * Cuánto tarda la moto en deslizarse hasta su nueva posición: lo que tarda en
 * llegar la siguiente (el domiciliario envía cada ~2 s moviéndose), así se ve
 * avanzar seguida en vez de a saltos.
 */
const DESLIZAR_MS = 2000;
/** Cada cuánto se repinta la moto mientras se desliza. */
const PINTAR_CADA_MS = 100;
/** Un salto mayor (o la primera posición) se pone de una: deslizarlo engañaría. */
const SALTO_MAX_M = 1000;
/** Zoom al ir detrás del domiciliario: unas cuadras alrededor. */
const ZOOM_SEGUIR = ZOOM.barrio;
/** Al abrir, se ve todo (moto, negocio y destino) este rato antes de acercarse a la moto. */
const VER_TODO_MS = 1500;
/**
 * Tras mover el mapa con el dedo, vuelve solo a la moto pasado este rato sin
 * tocarlo. Al desplazar la página con el dedo encima del mapa, el mapa se
 * mueve sin querer y la moto quedaba fuera de la vista hasta tocar «Seguir».
 */
export const VOLVER_A_SEGUIR_MS = 6000;

/**
 * Posición que se va deslizando hacia `destino` (en línea recta, a velocidad
 * pareja). Si llega otra antes de terminar, sigue desde donde va.
 */
export function usePuntoSuave(destino: Coordenadas | null | undefined, duracionMs = DESLIZAR_MS): Coordenadas | null {
  const [visible, setVisible] = useState<Coordenadas | null>(destino ? { lat: destino.lat, lng: destino.lng } : null);
  const actual = useRef<Coordenadas | null>(visible);
  const lat = destino?.lat;
  const lng = destino?.lng;

  useEffect(() => {
    if (lat == null || lng == null) {
      actual.current = null;
      setVisible(null);
      return;
    }
    const hasta = { lat, lng };
    const desde = actual.current;
    if (desde && desde.lat === lat && desde.lng === lng) return;
    if (!desde || distanciaMetros(desde, hasta) > SALTO_MAX_M) {
      actual.current = hasta;
      setVisible(hasta);
      return;
    }
    const inicio = Date.now();
    let cuadro: ReturnType<typeof requestAnimationFrame> | null = null;
    let pintado = 0;
    const paso = () => {
      const t = Math.min(1, (Date.now() - inicio) / duracionMs);
      const punto = { lat: desde.lat + (hasta.lat - desde.lat) * t, lng: desde.lng + (hasta.lng - desde.lng) * t };
      actual.current = punto;
      // ~10 cuadros por segundo: se ve avanzar y el mapa nativo no redibuja sin
      // parar (con 30 por segundo y la cámara moviéndose, MapLibre llegó a
      // cerrar la app en Android: SIGSEGV en onDidFinishRenderingFrame).
      if (t === 1 || Date.now() - pintado >= PINTAR_CADA_MS) {
        pintado = Date.now();
        setVisible(punto);
      }
      cuadro = t < 1 ? requestAnimationFrame(paso) : null;
    };
    cuadro = requestAnimationFrame(paso);
    return () => {
      if (cuadro !== null) cancelAnimationFrame(cuadro);
    };
  }, [lat, lng, duracionMs]);

  return visible;
}

/** La moto del seguimiento, deslizándose entre posiciones (solo ella se repinta). */
function PinDomiciliarioSuave({ punto }: { punto: Coordenadas }) {
  const suave = usePuntoSuave(punto);
  return suave ? <PinDomiciliario punto={suave} /> : null;
}

/**
 * Mapa pequeño del seguimiento: el domiciliario (en vivo, deslizándose entre
 * posiciones), el negocio y, si se conoce, la puerta de la entrega.
 *
 * La cámara va detrás del domiciliario: al abrir muestra a todos un momento y
 * luego se acerca a la moto. Desde ahí, con cada posición nueva se desplaza al
 * mismo ritmo con que se desliza la moto, así la moto queda en el centro y el
 * mapa avanza debajo. Si la persona mueve el mapa con el dedo deja de seguirla,
 * y aparece «Seguir al domiciliario» para volver.
 *
 * Con `onRefrescar` muestra un botón encima del mapa: pide la posición más
 * reciente y vuelve a seguir al domiciliario.
 *
 * Con `encuadrar` (el mapa del propio domiciliario) no va detrás de la moto:
 * muestra juntos la moto, el negocio y la entrega, para ver a dónde va.
 */
export function MapaSeguimiento({
  domiciliario,
  negocio,
  entrega,
  alto = 220,
  onRefrescar,
  encuadrar = false,
}: {
  domiciliario?: UbicacionEnVivo | null;
  /** A dónde va el pedido. */
  entrega?: Coordenadas | null;
  negocio?: { punto: Coordenadas; nombre: string; imagen?: string | null } | null;
  alto?: number;
  onRefrescar?: () => Promise<unknown> | void;
  encuadrar?: boolean;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const mapa = useRef<MapaRef>(null);
  const [refrescando, setRefrescando] = useState(false);
  // ¿La cámara va detrás de la moto? Deja de ir si la persona mueve el mapa.
  const [siguiendo, setSiguiendo] = useState(!encuadrar);
  const siguiendoRef = useRef(siguiendo);
  siguiendoRef.current = siguiendo;
  const puntos = [domiciliario, negocio?.punto, entrega].filter((p): p is Coordenadas => !!p);
  // La última posición conocida de la moto (para los timers y el botón).
  const moto = useRef<Coordenadas | null>(domiciliario ?? null);
  // Dónde quedó la cámara la última vez que se la mandó tras la moto.
  const camaraEn = useRef<Coordenadas | null>(null);
  const yaSeAcerco = useRef(false);
  const montado = useRef(true);
  const volverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      montado.current = false;
      if (volverTimer.current) clearTimeout(volverTimer.current);
    },
    [],
  );

  // Sin moto no hay a quién seguir: se encuadra lo que haya.
  const encuadrarTodo = () => {
    if (puntos.length === 0) return;
    if (puntos.length === 1) mapa.current?.irA(puntos[0], ZOOM.zona);
    else mapa.current?.encuadrar(puntos, MARGEN_SEGUIMIENTO);
  };

  /** Lleva la cámara a la moto: rápido (`rapido`) o al ritmo con que se desliza. */
  const irTrasLaMoto = (rapido: boolean) => {
    const p = moto.current;
    if (!p) return;
    if (!yaSeAcerco.current) {
      yaSeAcerco.current = true;
      mapa.current?.irA(p, ZOOM_SEGUIR);
    } else {
      const lejos = !camaraEn.current || distanciaMetros(camaraEn.current, p) > SALTO_MAX_M;
      mapa.current?.seguir(p, rapido || lejos ? 600 : DESLIZAR_MS);
    }
    camaraEn.current = p;
  };

  // Al abrir: se ve todo un momento (encuadreInicial) y luego se acerca a la moto.
  useEffect(() => {
    const t = setTimeout(() => {
      if (montado.current && siguiendoRef.current) irTrasLaMoto(true);
    }, VER_TODO_MS);
    return () => clearTimeout(t);
  }, []);

  // Cada posición nueva: la cámara va detrás, al mismo ritmo que la moto.
  const lat = domiciliario?.lat;
  const lng = domiciliario?.lng;
  useEffect(() => {
    if (lat == null || lng == null) return;
    moto.current = { lat, lng };
    if (siguiendoRef.current && yaSeAcerco.current) irTrasLaMoto(false);
  }, [lat, lng]);

  /** Vuelve a seguir a la moto (o, sin moto, encuadra lo que haya). */
  const volverASeguir = () => {
    if (volverTimer.current) {
      clearTimeout(volverTimer.current);
      volverTimer.current = null;
    }
    setSiguiendo(true);
    siguiendoRef.current = true;
    if (moto.current) irTrasLaMoto(true);
    else encuadrarTodo();
  };

  async function refrescar() {
    if (!onRefrescar || refrescando) return;
    setRefrescando(true);
    const desde = Date.now();
    try {
      await onRefrescar();
    } finally {
      const falta = REFRESCO_MIN_MS - (Date.now() - desde);
      if (falta > 0) await new Promise<void>(r => setTimeout(r, falta));
      if (montado.current) {
        setRefrescando(false);
        volverASeguir();
      }
    }
  }

  return (
    <View style={[styles.marco, { height: alto }]}>
      <MapaVitrina
        ref={mapa}
        style={styles.lleno}
        recortado
        vistaInicial={puntos[0] ? vistaDe(puntos[0], ZOOM.zona) : MAICAO}
        encuadreInicial={puntos.length > 1 ? { puntos, margen: MARGEN_SEGUIMIENTO } : undefined}
        onArrastrar={() => {
          siguiendoRef.current = false;
          setSiguiendo(false);
          // Cada toque nuevo reinicia la espera: mientras lo mueve, no se lo quita.
          if (volverTimer.current) clearTimeout(volverTimer.current);
          if (encuadrar) return;
          volverTimer.current = setTimeout(() => {
            volverTimer.current = null;
            if (montado.current && moto.current) volverASeguir();
          }, VOLVER_A_SEGUIR_MS);
        }}>
        {!!negocio && <PinNegocio punto={negocio.punto} nombre={negocio.nombre} imagen={negocio.imagen} />}
        {!!entrega && <PinEntrega punto={entrega} />}
        {!!domiciliario && <PinDomiciliarioSuave punto={domiciliario} />}
      </MapaVitrina>
      {!!onRefrescar && (
        <PressableScale
          onPress={refrescar}
          disabled={refrescando}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Actualizar ubicación del domiciliario"
          accessibilityState={{ busy: refrescando }}
          style={styles.refrescar}>
          {refrescando ? (
            <ActivityIndicator size="small" color={c.accent} />
          ) : (
            <Icon name="refrescar" size={20} color={c.text} />
          )}
        </PressableScale>
      )}
      {!siguiendo && !encuadrar && !!domiciliario && (
        <View style={styles.seguirFila} pointerEvents="box-none">
          <PressableScale
            onPress={volverASeguir}
            accessibilityRole="button"
            accessibilityLabel="Seguir al domiciliario"
            style={styles.seguir}>
            <Icon name="moto" size={16} color={c.onAccent} />
            <Text style={styles.seguirTxt}>Seguir al domiciliario</Text>
          </PressableScale>
        </View>
      )}
    </View>
  );
}

/**
 * Nota bajo el mapa en vivo: cuándo se actualizó la posición. `vieja`: hace
 * rato no llega una nueva (sin señal o sin datos): el punto pasa a amarillo.
 */
export function NotaEnVivo({ texto, vieja = false }: { texto: string; vieja?: boolean }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.notaFila}>
      <View style={[styles.punto, { backgroundColor: vieja ? c.warning : c.success }]} />
      <Text style={styles.nota}>{texto}</Text>
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  mapaInterior: { flex: 1 },
  preparandoMapa: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, justifyContent: 'center', backgroundColor: c.bg },
  // Qué pin tapa a cuál: cerrado < abierto < seleccionado < domiciliario.
  debajo: { zIndex: 1 },
  medio: { zIndex: 2 },
  encima: { zIndex: 10 },
  arribaDeTodo: { zIndex: 20 },
  pin: { alignItems: 'center' },
  gota: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 3,
    backgroundColor: c.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    ...shadow.soft,
  },
  gotaGrande: { width: 50, height: 50, borderRadius: 25 },
  precio: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: 2,
    ...shadow.soft,
  },
  precioGrande: { paddingHorizontal: 12, paddingVertical: 7 },
  precioTxt: { fontFamily: font.bold, fontSize: 12 },
  precioTxtGrande: { fontSize: 14 },
  cercano: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    backgroundColor: c.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.soft,
  },
  nube: {
    maxWidth: 220,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.md,
    borderWidth: 1.5,
    backgroundColor: c.surface,
    alignItems: 'center',
    ...shadow.card,
  },
  nubeNombre: { color: c.textStrong, fontFamily: font.bold, fontSize: 13 },
  nubeDetalle: { color: c.muted, fontFamily: font.medium, fontSize: 11.5, marginTop: 1 },
  nubeDistancia: { color: c.text, fontFamily: font.semibold, fontSize: 11.5, marginTop: 1 },
  nubeAccion: { fontFamily: font.semibold, fontSize: 11.5, marginTop: 3 },
  gotaEntrega: { backgroundColor: c.accent, borderColor: c.surface },
  foto: { width: '100%', height: '100%' },
  fotoCerrado: { opacity: 0.5 },
  punta: {
    width: 0,
    height: 0,
    marginTop: -1,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  moto: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: c.accent,
    borderWidth: 3,
    borderColor: c.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  motoApagada: { backgroundColor: c.surface2 },
  marco: { borderRadius: radius.md, overflow: 'hidden', marginTop: 4, backgroundColor: c.surface2 },
  lleno: { flex: 1 },
  refrescar: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.soft,
  },
  seguirFila: { position: 'absolute', left: 0, right: 0, bottom: 12, alignItems: 'center' },
  seguir: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: c.accent,
    ...shadow.soft,
  },
  seguirTxt: { color: c.onAccent, fontFamily: font.semibold, fontSize: 13 },
  notaFila: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  punto: { width: 8, height: 8, borderRadius: 4 },
  nota: { color: c.muted, fontSize: 12, fontFamily: font.medium },
}));
