/**
 * El muñequito Vitrina lanzando un producto al carrito.
 *
 * El personaje sale del logo: el toldo es su sombrero, la cabeza es el chip
 * del ícono con dos ojitos (sin boca), el punto sol/luna va en el pecho y la
 * V es el cuerpo, con brazos en las puntas y piernas en el vértice. Sigue el
 * modo día/noche de la marca.
 *
 * La coreografía (y la física del tiro según la distancia) está en
 * `lanzamiento.ts`; aquí solo se dibuja y se reproduce con un reloj nativo.
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { Circle, Ellipse, G, Path, Rect, Svg } from 'react-native-svg';
import { makeStyles, useTheme } from '../../theme';
import Icon from '../Icon';
import { ToldoGlifo, coloresModo, marca, useModoVitrina } from '../Logo';
import {
  ALTO_OJOS,
  ALTO_U,
  ANCHO_U,
  CADERA_D,
  CADERA_I,
  CUELLO,
  HOMBRO_D,
  HOMBRO_I,
  LARGO_BRAZO,
  PIES,
  PIVOTE_TORSO,
  Plan,
  Punto,
  Rect as Rectangulo,
  muestrear,
  planearLanzamiento,
} from './lanzamiento';

const GROSOR_BRAZO = 12;
/** Contorno claro (u) para que el muñequito se lea sobre fotos oscuras. */
const CONTORNO = 5;
const RADIO_MANO = 12;
const VIEWBOX = `0 0 ${ANCHO_U} ${ALTO_U}`;

type Props = {
  desde: Punto;
  hasta: Punto;
  /** Tarjeta del producto: si se conoce, aparece a su lado y lo toma de la foto. */
  tarjeta?: Rectangulo | null;
  /** Foto del producto (URL); sin foto lanza una cajita. */
  foto?: string;
  ancho: number;
  alto: number;
  /** El producto cayó en el carrito (para que rebote). */
  onAterriza: () => void;
  /** Empieza a cargar el tiro: el carrito abre sus tapas. */
  onAbreCarrito?: () => void;
  /** El producto entró (o el lanzamiento se cortó): el carrito las cierra. */
  onCierraCarrito?: () => void;
  onFin: () => void;
};

export default function LanzamientoMascota({
  desde,
  hasta,
  tarjeta,
  foto,
  ancho,
  alto,
  onAterriza,
  onAbreCarrito,
  onCierraCarrito,
  onFin,
}: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const modo = useModoVitrina();
  const col = coloresModo(modo);
  const trazo = col.trazoV;
  const cara = modo === 'noche' ? c.surface : marca.arena;
  // De día el cuerpo es tinta: lo bordea crema. De noche es arena: lo bordea índigo.
  const borde = modo === 'noche' ? marca.indigo : c.surface;

  // El plan se calcula una sola vez por lanzamiento.
  const plan = useMemo<Plan>(
    () => planearLanzamiento({ desde, hasta, ancho, alto, tarjeta }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const { tiempos, pose, producto } = useMemo(() => muestrear(plan), [plan]);

  const reloj = useRef(new Animated.Value(0)).current;
  const avisos = useRef({ onAterriza, onFin, onAbreCarrito, onCierraCarrito });
  avisos.current = { onAterriza, onFin, onAbreCarrito, onCierraCarrito };

  useEffect(() => {
    const { aterriza, fin } = plan.t;
    const vuelo = Animated.timing(reloj, {
      toValue: aterriza,
      duration: aterriza,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    let despedida: Animated.CompositeAnimation | null = null;
    // Las tapas del carrito se abren cuando empieza a cargar el tiro.
    let abierto = false;
    const cerrarCarrito = () => {
      if (!abierto) return;
      abierto = false;
      avisos.current.onCierraCarrito?.();
    };
    const abre = setTimeout(() => {
      abierto = true;
      avisos.current.onAbreCarrito?.();
    }, plan.t.carga);
    vuelo.start(() => {
      clearTimeout(abre);
      avisos.current.onAterriza();
      cerrarCarrito();
      despedida = Animated.timing(reloj, {
        toValue: fin,
        duration: fin - aterriza,
        easing: Easing.linear,
        useNativeDriver: true,
      });
      despedida.start(() => avisos.current.onFin());
    });
    return () => {
      clearTimeout(abre);
      cerrarCarrito();
      vuelo.stop();
      despedida?.stop();
    };
  }, [plan, reloj]);

  const k = plan.k;
  const serie = (valores: number[]) => reloj.interpolate({ inputRange: tiempos, outputRange: valores });
  const grados = (valores: number[]) =>
    reloj.interpolate({ inputRange: tiempos, outputRange: valores.map(v => `${v.toFixed(2)}deg`) });
  const de = <K extends keyof (typeof pose)[number]>(clave: K) => pose.map(p => p[clave] as unknown as number);

  const anchoPx = ANCHO_U * k;
  const altoPx = ALTO_U * k;
  const origen = (p: Punto): [number, number, number] => [p.x * k, p.y * k, 0];

  const brazo = (hombro: Punto, giro: number[], estira: number[]) => (
    <Animated.View
      style={[
        styles.brazo,
        {
          backgroundColor: trazo,
          borderColor: borde,
          borderWidth: (CONTORNO / 2) * k,
          left: hombro.x * k - (GROSOR_BRAZO * k) / 2,
          top: hombro.y * k,
          width: GROSOR_BRAZO * k,
          height: LARGO_BRAZO * k,
          borderRadius: (GROSOR_BRAZO * k) / 2,
          transformOrigin: [(GROSOR_BRAZO * k) / 2, 0, 0],
          transform: [{ rotate: grados(giro) }, { scaleY: serie(estira) }],
        },
      ]}
    />
  );

  const mano = (lado: 'manoI' | 'manoD') => (
    <Animated.View
      style={[
        styles.mano,
        {
          backgroundColor: trazo,
          borderColor: borde,
          borderWidth: (CONTORNO / 2) * k,
          width: RADIO_MANO * 2 * k,
          height: RADIO_MANO * 2 * k,
          borderRadius: RADIO_MANO * k,
          transform: [
            { translateX: serie(pose.map(p => (p[lado].x - RADIO_MANO) * k)) },
            { translateY: serie(pose.map(p => (p[lado].y - RADIO_MANO) * k)) },
          ],
        },
      ]}
    />
  );

  const pierna = (cadera: Punto, giro: number[], signo: 1 | -1) => (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        { transformOrigin: origen(cadera), transform: [{ rotate: grados(giro) }] },
      ]}>
      <Svg width={anchoPx} height={altoPx} viewBox={VIEWBOX}>
        <Path
          d={`M${cadera.x} ${cadera.y} L${100 + signo * 12} 214`}
          stroke={borde}
          strokeWidth={13 + CONTORNO}
          strokeLinecap="round"
        />
        <Path
          d={`M${cadera.x} ${cadera.y} L${100 + signo * 12} 214`}
          stroke={trazo}
          strokeWidth={13}
          strokeLinecap="round"
        />
        <Ellipse cx={100 + signo * 20} cy={219} rx={18} ry={9.5} fill={marca.terracota} />
      </Svg>
    </Animated.View>
  );

  const lado = plan.ladoProducto;

  return (
    <>
      {/* Volteado (estático) si el carrito queda a la izquierda. */}
      <View
        pointerEvents="none"
        style={[
          styles.caja,
          { left: plan.origen.x, top: plan.origen.y, width: anchoPx, height: altoPx, transform: [{ scaleX: plan.dir }] },
        ]}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              transformOrigin: origen(PIES),
              transform: [{ translateY: serie(de('salto').map(v => v * k)) }, { scale: serie(de('aparece')) }],
            },
          ]}>
          {pierna(CADERA_I, de('piernaI'), -1)}
          {pierna(CADERA_D, de('piernaD'), 1)}

          {/* Torso: se inclina y se aplasta sobre la cadera. */}
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                transformOrigin: origen(PIVOTE_TORSO),
                transform: [
                  { rotate: grados(de('inclina')) },
                  { scaleX: serie(de('anchoTorso')) },
                  { scaleY: serie(de('altoTorso')) },
                ],
              },
            ]}>
            {brazo(HOMBRO_I, de('brazoI'), de('estiraI'))}
            {brazo(HOMBRO_D, de('brazoD'), de('estiraD'))}
            <Svg width={anchoPx} height={altoPx} viewBox={VIEWBOX} style={StyleSheet.absoluteFill}>
              <Path
                d="M54 116 L100 180 L146 116"
                fill="none"
                stroke={borde}
                strokeWidth={26 + CONTORNO}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Path
                d="M54 116 L100 180 L146 116"
                fill="none"
                stroke={trazo}
                strokeWidth={26}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Circle cx={100} cy={121} r={10} fill={col.punto} />
            </Svg>

            {/* Cabeza: el chip del ícono con el toldo de sombrero. */}
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                { transformOrigin: origen(CUELLO), transform: [{ rotate: grados(de('cabeza')) }] },
              ]}>
              <Svg width={anchoPx} height={altoPx} viewBox={VIEWBOX} style={StyleSheet.absoluteFill}>
                <Rect x={40} y={0} width={120} height={100} rx={30} fill={cara} stroke={c.borderStrong} strokeWidth={3} />
                <G transform="translate(100,6) scale(0.86) translate(-100,-30)">
                  <ToldoGlifo crema={col.crema} />
                </G>
              </Svg>
              <Animated.View
                style={[
                  StyleSheet.absoluteFill,
                  {
                    transform: [
                      { translateX: serie(de('miraX').map(v => v * k)) },
                      { translateY: serie(de('miraY').map(v => v * k)) },
                    ],
                  },
                ]}>
                {/* Ojos abiertos (parpadean). */}
                <Animated.View
                  style={[
                    StyleSheet.absoluteFill,
                    {
                      opacity: serie(de('aprieta').map(v => 1 - v)),
                      transformOrigin: [100 * k, ALTO_OJOS * k, 0],
                      transform: [{ scaleY: serie(de('parpado')) }],
                    },
                  ]}>
                  <Svg width={anchoPx} height={altoPx} viewBox={VIEWBOX}>
                    <Ellipse cx={82} cy={ALTO_OJOS} rx={8} ry={10.5} fill={trazo} />
                    <Ellipse cx={118} cy={ALTO_OJOS} rx={8} ry={10.5} fill={trazo} />
                    <Circle cx={85} cy={ALTO_OJOS - 4} r={3} fill={cara} />
                    <Circle cx={121} cy={ALTO_OJOS - 4} r={3} fill={cara} />
                  </Svg>
                </Animated.View>
                {/* Ojos apretados por el esfuerzo: > < */}
                <Animated.View style={[StyleSheet.absoluteFill, { opacity: serie(de('aprieta')) }]}>
                  <Svg width={anchoPx} height={altoPx} viewBox={VIEWBOX}>
                    <Path
                      d={`M75 ${ALTO_OJOS - 8} L88 ${ALTO_OJOS} L75 ${ALTO_OJOS + 8} M125 ${ALTO_OJOS - 8} L112 ${ALTO_OJOS} L125 ${ALTO_OJOS + 8}`}
                      fill="none"
                      stroke={trazo}
                      strokeWidth={5.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                </Animated.View>
              </Animated.View>
              {/* Gota de sudor (solo en los tiros largos). */}
              <Animated.View
                style={[
                  styles.gota,
                  {
                    width: 16 * k,
                    height: 22 * k,
                    opacity: serie(de('gota')),
                    transform: [
                      { translateX: serie(de('gotaX').map(v => (v - 8) * k)) },
                      { translateY: serie(de('gotaY').map(v => (v - 11) * k)) },
                    ],
                  },
                ]}>
                <Svg width={16 * k} height={22 * k} viewBox="0 0 16 22">
                  <Path d="M8 1 C11 7 15 11 15 14.5 A7 7 0 0 1 1 14.5 C1 11 5 7 8 1 Z" fill={c.info} />
                </Svg>
              </Animated.View>
            </Animated.View>

            {mano('manoI')}
            {mano('manoD')}
          </Animated.View>
        </Animated.View>
      </View>

      {/* El producto (en las manos y luego volando al carrito). */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.producto,
          {
            width: lado,
            height: lado,
            borderRadius: lado / 2,
            opacity: serie(producto.map(p => p.opacidad)),
            transform: [
              { translateX: serie(producto.map(p => p.x - lado / 2)) },
              { translateY: serie(producto.map(p => p.y - lado / 2)) },
              { scale: serie(producto.map(p => p.escala)) },
              { rotate: grados(producto.map(p => p.giro)) },
            ],
          },
        ]}>
        {foto ? (
          <Image source={{ uri: foto }} resizeMethod="resize" resizeMode="cover" style={styles.foto} />
        ) : (
          <Icon name="caja" size={lado * 0.55} color={c.onAccent} strokeWidth={2} />
        )}
      </Animated.View>
    </>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  caja: { position: 'absolute' },
  brazo: { position: 'absolute' },
  mano: { position: 'absolute', left: 0, top: 0 },
  gota: { position: 'absolute', left: 0, top: 0 },
  producto: {
    position: 'absolute',
    left: 0,
    top: 0,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.accent,
    borderWidth: 2,
    borderColor: c.surface,
    ...shadow.gold,
  },
  foto: { width: '100%', height: '100%' },
}));
