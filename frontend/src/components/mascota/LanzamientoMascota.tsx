/**
 * El muñequito Vitrina lanzando productos al carrito.
 *
 * El personaje sale del logo: el toldo es su sombrero, la cabeza es el chip
 * del ícono con dos ojitos (sin boca), el punto sol/luna va en el pecho y la
 * V es el cuerpo, con brazos en las puntas y piernas en el vértice. Sigue el
 * modo día/noche de la marca.
 *
 * Un solo muñequito atiende todos los pedidos mientras esté en pantalla: si el
 * cliente agrega algo más antes de que se vaya, el mismo lo recibe y lo lanza
 * en cuanto tiene las manos libres (lo que se juntó mientras tanto lo lanza
 * de una vez, en montón).
 *
 * La coreografía (y la física del tiro según la distancia y el peso) está en
 * `lanzamiento.ts`; aquí solo se dibuja y se reproduce con relojes nativos:
 * uno por lanzamiento, para que lo ya lanzado termine su vuelo mientras el
 * muñequito empieza el siguiente.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  MAX_PIEZAS,
  Muestras,
  PIES,
  PIVOTE_TORSO,
  Plan,
  PoseProducto,
  Punto,
  Rect as Rectangulo,
  centroFoto,
  muestrear,
  planearLanzamiento,
  poseEn,
} from './lanzamiento';

const GROSOR_BRAZO = 12;
/** Contorno claro (u) para que el muñequito se lea sobre fotos oscuras. */
const CONTORNO = 5;
const RADIO_MANO = 12;
const VIEWBOX = `0 0 ${ANCHO_U} ${ALTO_U}`;
/** Tras soltar, lo que tarda en tener las manos libres para el siguiente (ms). */
const MANOS_LIBRES = 160;

/** Un «agregar» del cliente (coordenadas del overlay). */
export type Pedido = {
  id: number;
  desde: Punto;
  tarjeta: Rectangulo | null;
  foto?: string;
  cantidad: number;
};

type Tiro = {
  id: number;
  plan: Plan;
  muestras: Muestras;
  fotos: (string | undefined)[];
  reloj: Animated.Value;
  /** Cuándo arrancó su reloj (Date.now()). */
  inicio: number;
  /** Ya entró al carrito todo lo que lanzó. */
  aterrizo: boolean;
};

type Props = {
  /** Pedidos de esta sesión, en orden; los nuevos se agregan al final. */
  pedidos: Pedido[];
  /** Centro del botón Carrito (px del overlay). */
  hasta: Punto;
  ancho: number;
  alto: number;
  /** Un producto cayó en el carrito (para que rebote). */
  onAterriza: () => void;
  /** Empieza a cargar un tiro: el carrito abre sus tapas. */
  onAbreCarrito?: () => void;
  /** Entró lo lanzado (o se cortó): el carrito las cierra. */
  onCierraCarrito?: () => void;
  /** Se fue. `ultimo` es el último pedido que lanzó. */
  onFin: (ultimo: number) => void;
};

export default function LanzamientoMascota({
  pedidos,
  hasta,
  ancho,
  alto,
  onAterriza,
  onAbreCarrito,
  onCierraCarrito,
  onFin,
}: Props) {
  const [tiros, setTiros] = useState<Tiro[]>([]);
  // Copia síncrona de `tiros` (el último es el que mueve el cuerpo).
  const tirosRef = useRef<Tiro[]>([]);
  const pedidosRef = useRef(pedidos);
  pedidosRef.current = pedidos;
  const lanzado = useRef(0);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idTiro = useRef(0);
  const avisos = useRef({ onAterriza, onAbreCarrito, onCierraCarrito, onFin });
  avisos.current = { onAterriza, onAbreCarrito, onCierraCarrito, onFin };

  const poner = useCallback((lista: Tiro[]) => {
    tirosRef.current = lista;
    setTiros(lista);
  }, []);
  const pendientes = useCallback(() => pedidosRef.current.filter(p => p.id > lanzado.current), []);

  /** Lanza de una vez todo lo que está esperando. */
  const lanzarPendientes = useCallback(() => {
    if (espera.current) clearTimeout(espera.current);
    espera.current = null;
    const nuevos = pendientes();
    if (!nuevos.length) return;
    lanzado.current = nuevos[nuevos.length - 1].id;
    const previo = tirosRef.current[tirosRef.current.length - 1];

    // El montón: una pieza por unidad, repartidas entre los pedidos.
    const piezas: { inicio?: Punto; foto?: string }[] = [];
    for (let ronda = 0; piezas.length < MAX_PIEZAS; ronda++) {
      const antes = piezas.length;
      for (const p of nuevos) {
        if (ronda >= p.cantidad || piezas.length >= MAX_PIEZAS) continue;
        // Si ya está en pantalla, lo nuevo vuela hasta él desde su tarjeta
        // (o desde el toque); si recién aparece, lo toma de la tarjeta.
        const inicio = p.tarjeta ? centroFoto(p.tarjeta) : previo ? p.desde : undefined;
        piezas.push({ inicio, foto: p.foto });
      }
      if (piezas.length === antes) break;
    }

    const primero = nuevos[0];
    const plan = planearLanzamiento({
      desde: primero.desde,
      tarjeta: primero.tarjeta,
      hasta,
      ancho,
      alto,
      piezas: piezas.map(p => p.inicio),
      sigue: previo
        ? {
            origen: previo.plan.origen,
            dir: previo.plan.dir,
            pose: poseEn(previo.plan, Math.min(Date.now() - previo.inicio, previo.plan.t.fin)),
          }
        : undefined,
    });
    const tiro: Tiro = {
      id: ++idTiro.current,
      plan,
      muestras: muestrear(plan),
      fotos: piezas.map(p => p.foto),
      reloj: new Animated.Value(0),
      inicio: Date.now(),
      aterrizo: false,
    };
    // Lo que ya entró al carrito sale de la escena.
    poner([...tirosRef.current.filter(t => !t.aterrizo), tiro]);
  }, [hasta, ancho, alto, poner, pendientes]);

  // Cada pedido nuevo: si no hay muñequito lo lanza ya; si lo hay, en cuanto
  // tenga las manos libres.
  useEffect(() => {
    if (!pendientes().length || espera.current) return;
    const actual = tirosRef.current[tirosRef.current.length - 1];
    const falta = actual ? actual.inicio + actual.plan.t.suelta + MANOS_LIBRES - Date.now() : 0;
    if (falta <= 0) lanzarPendientes();
    else espera.current = setTimeout(lanzarPendientes, falta);
  }, [pedidos, lanzarPendientes, pendientes]);

  useEffect(
    () => () => {
      if (espera.current) clearTimeout(espera.current);
    },
    [],
  );

  const alAterrizar = useCallback((id: number) => {
    const lista = tirosRef.current;
    const actual = lista[lista.length - 1];
    if (actual?.id === id) {
      actual.aterrizo = true;
      return;
    }
    poner(lista.filter(t => t.id !== id));
  }, [poner]);

  const alTerminar = useCallback(
    (id: number) => {
      const lista = tirosRef.current;
      if (lista[lista.length - 1]?.id !== id) return;
      if (pendientes().length) lanzarPendientes();
      else avisos.current.onFin(lanzado.current);
    },
    [lanzarPendientes, pendientes],
  );

  const actual = tiros[tiros.length - 1];
  return (
    <>
      {actual ? <Cuerpo key={actual.id} tiro={actual} /> : null}
      {tiros.map(t => (
        <TiroVivo
          key={t.id}
          tiro={t}
          avisos={avisos}
          alAterrizar={alAterrizar}
          alTerminar={alTerminar}
        />
      ))}
    </>
  );
}

/** Reloj de un lanzamiento y los productos que lleva. */
function TiroVivo({
  tiro,
  avisos,
  alAterrizar,
  alTerminar,
}: {
  tiro: Tiro;
  avisos: React.MutableRefObject<Pick<Props, 'onAterriza' | 'onAbreCarrito' | 'onCierraCarrito'>>;
  alAterrizar: (id: number) => void;
  alTerminar: (id: number) => void;
}) {
  useEffect(() => {
    const { plan, reloj } = tiro;
    tiro.inicio = Date.now();
    const reloj0 = Animated.timing(reloj, {
      toValue: plan.t.fin,
      duration: plan.t.fin,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    // Las tapas del carrito se abren cuando empieza a cargar el tiro y se
    // cierran cuando entra lo último; cada producto que cae lo hace rebotar.
    let abierto = false;
    const cerrar = () => {
      if (!abierto) return;
      abierto = false;
      avisos.current.onCierraCarrito?.();
    };
    const relojes = [
      setTimeout(() => {
        abierto = true;
        avisos.current.onAbreCarrito?.();
      }, plan.t.carga),
      ...plan.piezas.map(pz => setTimeout(() => avisos.current.onAterriza(), pz.llega)),
      setTimeout(() => {
        cerrar();
        alAterrizar(tiro.id);
      }, plan.t.aterriza + 20),
    ];
    reloj0.start(({ finished }) => {
      if (finished) alTerminar(tiro.id);
    });
    return () => {
      relojes.forEach(clearTimeout);
      cerrar();
      reloj0.stop();
    };
    // Una vez por lanzamiento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      {tiro.muestras.producto.map((muestras, i) => (
        <Pieza
          key={i}
          reloj={tiro.reloj}
          tiempos={tiro.muestras.tiempos}
          muestras={muestras}
          foto={tiro.fotos[i]}
          lado={tiro.plan.ladoProducto}
        />
      ))}
    </>
  );
}

/** Un producto: en las manos y luego volando al carrito. */
function Pieza({
  reloj,
  tiempos,
  muestras,
  foto,
  lado,
}: {
  reloj: Animated.Value;
  tiempos: number[];
  muestras: PoseProducto[];
  foto?: string;
  lado: number;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const serie = (valores: number[]) => reloj.interpolate({ inputRange: tiempos, outputRange: valores });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.producto,
        {
          width: lado,
          height: lado,
          borderRadius: lado / 2,
          opacity: serie(muestras.map(p => p.opacidad)),
          transform: [
            { translateX: serie(muestras.map(p => p.x - lado / 2)) },
            { translateY: serie(muestras.map(p => p.y - lado / 2)) },
            { scale: serie(muestras.map(p => p.escala)) },
            {
              rotate: reloj.interpolate({
                inputRange: tiempos,
                outputRange: muestras.map(p => `${p.giro.toFixed(2)}deg`),
              }),
            },
          ],
        },
      ]}>
      {foto ? (
        <Image source={{ uri: foto }} resizeMethod="resize" resizeMode="cover" style={styles.foto} />
      ) : (
        <Icon name="caja" size={lado * 0.55} color={c.onAccent} strokeWidth={2} />
      )}
    </Animated.View>
  );
}

/** Lo que necesita el muñequito para moverse: dónde está, sus poses y el reloj que las recorre. */
export type Movimiento = {
  plan: Pick<Plan, 'k' | 'dir' | 'origen'>;
  muestras: Pick<Muestras, 'tiempos' | 'pose'>;
  reloj: Animated.Value;
};

/** El muñequito, movido por el reloj del lanzamiento vigente (o de su celebración: MascotaFeliz). */
export function Cuerpo({ tiro }: { tiro: Movimiento }) {
  const { c } = useTheme();
  const styles = useStyles();
  const modo = useModoVitrina();
  const col = coloresModo(modo);
  const trazo = col.trazoV;
  const cara = modo === 'noche' ? c.surface : marca.arena;
  // De día el cuerpo es tinta: lo bordea crema. De noche es arena: lo bordea índigo.
  const borde = modo === 'noche' ? marca.indigo : c.surface;

  const { plan, reloj } = tiro;
  const { tiempos, pose } = tiro.muestras;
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

  return (
    // Volteado (estático) si el carrito queda a la izquierda.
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
            {/* Gota de sudor (en los tiros largos o pesados). */}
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
