/**
 * El mapa del conductor (ConductorScreen, pestaña «Solicitudes»): dónde está
 * él y un pin por solicitud con lo que ofrece el pasajero. La elegida muestra
 * el recorrido por las calles: en azul hasta donde está el pasajero y en verde
 * de ahí a su destino, con lo que mide cada tramo. Fuera de línea queda atenuado, con «Conectarme» encima.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleProp, Text, View, ViewStyle } from 'react-native';
import { calcularRuta, Coordenadas, Ruta, Viaje } from '../api';
import { useAuth } from '../AuthContext';
import { puntosDe, rutaDeViaje } from '../rutaViaje';
import { font, makeStyles, radius, useTheme } from '../theme';
import { distanciaMetros, useMiPosicion } from '../ubicacion';
import { distanciaTexto, duracionTexto, primerNombre } from '../viajes';
import { PressableScale } from './anim';
import { IconName } from './Icon';
import { MAICAO, MapaRef, MapaVitrina, PinDomiciliario, PinEntrega, PinSolicitud, vistaDe, ZOOM } from './Mapa';
import { LineaViaje, PinViaje } from './PiezasViaje';

/** Aire alrededor de los pines al encuadrar (arriba, lo que mide la píldora). */
const MARGEN = { top: 56, right: 48, bottom: 32, left: 48 };

/** Los dos tramos suelen compartir calle, de ida y de vuelta: cada uno por su lado. */
const CARRIL = 3.5;
const LARGO_M = 15000;
/** Si el conductor se aleja esto de donde se calculó, se vuelve a pedir su tramo. */
const RECALCULAR_M = 200;

type Tramo = { id: number; ruta: Ruta };

/** Los dos tramos de la solicitud elegida; mientras llegan (o si fallan), null. */
function useTramos(elegida: Viaje | null, yo: Coordenadas | null) {
  const token = useAuth().auth!.token;
  const [hasta, setHasta] = useState<Tramo | null>(null);
  const [viaje, setViaje] = useState<Tramo | null>(null);
  // Desde dónde sale el tramo azul: no cambia con cada lectura del GPS.
  const [desde, setDesde] = useState<Coordenadas | null>(yo);
  useEffect(() => {
    if (yo && (!desde || distanciaMetros(desde, yo) > RECALCULAR_M)) setDesde(yo);
  }, [yo, desde]);

  // Al comparar se tocan varias, ida y vuelta: cada recorrido se pide una vez
  // (el servidor deja 20 por minuto).
  const calculadas = useRef(new Map<string, Promise<Ruta>>());
  const pedir = useCallback(
    (clave: string, calcular: () => Promise<Ruta>) => {
      const ya = calculadas.current.get(clave);
      if (ya) return ya;
      const nueva = calcular();
      calculadas.current.set(clave, nueva);
      nueva.catch(() => calculadas.current.delete(clave));
      return nueva;
    },
    [],
  );

  const ref = useRef(elegida);
  ref.current = elegida;
  const id = elegida?.id ?? null;
  useEffect(() => {
    const s = ref.current;
    if (!s) return;
    let vigente = true;
    pedir(`viaje-${s.id}`, () => rutaDeViaje(token, s))
      .then(ruta => vigente && setViaje({ id: s.id, ruta }))
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, [id, pedir, token]);
  useEffect(() => {
    const s = ref.current;
    if (!s || !desde) return;
    let vigente = true;
    pedir(`hasta-${s.id}-${desde.lat}-${desde.lng}`, () => calcularRuta(token, desde, s.origen, 'moto'))
      .then(ruta => vigente && setHasta({ id: s.id, ruta }))
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, [id, desde, pedir, token]);

  // Lo de la anterior no se pinta en la que acaba de tocar.
  return { hasta: hasta?.id === id ? hasta.ruta : null, viaje: viaje?.id === id ? viaje.ruta : null };
}

type Props = {
  solicitudes: Viaje[];
  elegida: Viaje | null;
  onElegir: (id: number) => void;
  icono: IconName;
  enLinea: boolean;
  cambiando: boolean;
  onConectar: () => void;
  /** Alto del mapa; la leyenda del recorrido se suma debajo. */
  alto: number;
  style?: StyleProp<ViewStyle>;
};

export default function MapaSolicitudes({ solicitudes, elegida, onElegir, icono, enLinea, cambiando, onConectar, alto, style }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const mapa = useRef<MapaRef>(null);
  const yo = useMiPosicion();

  const tramos = useTramos(elegida, yo);
  // A otra ciudad el mapa se aleja y los demás precios caen encima del elegido.
  const viajeLargo = (elegida?.distancia_m ?? 0) > LARGO_M;

  const puntos: Coordenadas[] = elegida ? puntosDe(elegida) : solicitudes.map(s => s.origen);
  if (yo) puntos.push(yo);
  // Una calle puede dar la vuelta por fuera de los tres puntos.
  if (elegida) [tramos.hasta, tramos.viaje].forEach(r => r?.linea.forEach(([lng, lat]) => puntos.push({ lat, lng })));
  const ver = useRef(puntos);
  ver.current = puntos;
  // Se reencuadra al cambiar lo que hay que ver, no con cada lectura del GPS:
  // si no, el mapa se le movería al conductor mientras lo está mirando.
  const clave = `${elegida?.id ?? solicitudes.map(s => s.id).join()}|${!!yo}|${!!tramos.hasta}|${!!tramos.viaje}`;
  useEffect(() => {
    const p = ver.current;
    if (p.length > 1) mapa.current?.encuadrar(p, MARGEN);
    else if (p.length === 1) mapa.current?.irA(p[0], ZOOM.zona);
  }, [clave]);

  return (
    <View style={[styles.marco, style]}>
      <MapaVitrina
        ref={mapa}
        style={{ height: alto }}
        recortado
        quieto={!enLinea}
        // Al volver de la otra pestaña el mapa abre ya encuadrado.
        encuadreInicial={puntos.length > 1 ? { puntos, margen: MARGEN } : undefined}
        vistaInicial={puntos.length ? vistaDe(puntos[0], ZOOM.zona) : MAICAO}>
        {/* Las líneas primero: los pines van encima. */}
        {!!elegida && <LineaViaje id="viaje" color={c.success} carril={CARRIL} linea={tramos.viaje?.linea} desde={elegida.origen} por={elegida.parada} hasta={elegida.destino} />}
        {!!elegida && !!yo && <LineaViaje id="hasta" color={c.info} carril={CARRIL} linea={tramos.hasta?.linea} desde={yo} hasta={elegida.origen} />}
        {solicitudes.map(s => (
          <PinSolicitud
            key={s.id}
            punto={s.origen}
            precio={s.precio_ofrecido}
            nombre={s.pasajero ? primerNombre(s.pasajero.nombre) : 'Pasajero'}
            seleccionado={elegida?.id === s.id}
            tenue={!!elegida && elegida.id !== s.id}
            oculto={viajeLargo && elegida?.id !== s.id}
            onPress={viajeLargo && elegida?.id !== s.id ? undefined : () => onElegir(s.id)}
          />
        ))}
        {!!elegida?.parada && <PinViaje punto={elegida.parada} tipo="parada" />}
        {!!elegida && <PinEntrega punto={elegida.destino} nombre={`Va a ${elegida.destino.texto}`} icono="bandera" color={c.success} />}
        {!!yo && <PinDomiciliario punto={yo} nombre="Tú" icono={icono} apagado={!enLinea} />}
      </MapaVitrina>
      {!!elegida && enLinea && (
        <View style={styles.leyenda}>
          <Leyenda color={c.info} titulo="Hasta el pasajero" metros={tramos.hasta?.distancia_m ?? (elegida.km_hasta_recogida ?? 0) * 1000} segundos={tramos.hasta?.duracion_s} />
          <Leyenda color={c.success} titulo="Hasta su destino" metros={elegida.distancia_m} segundos={elegida.duracion_s} />
        </View>
      )}
      {!enLinea && (
        <View style={styles.velo}>
          <View style={styles.veloFondo} />
          <Text style={styles.veloTxt}>Conéctate para ver quién necesita viaje cerca de ti</Text>
          <PressableScale style={styles.conectar} onPress={onConectar} disabled={cambiando} accessibilityRole="button">
            {cambiando ? <ActivityIndicator color={c.onAccent} /> : <Text style={styles.conectarTxt}>Conectarme</Text>}
          </PressableScale>
        </View>
      )}
    </View>
  );
}

/** Qué es cada color y cuánto mide ese tramo. */
function Leyenda({ color, titulo, metros, segundos }: { color: string; titulo: string; metros: number; segundos?: number }) {
  const styles = useStyles();
  return (
    <View style={styles.tramo}>
      <View style={[styles.tramoColor, { backgroundColor: color }]} />
      <View style={styles.tramoTextos}>
        <Text style={styles.tramoTitulo} numberOfLines={1}>{titulo}</Text>
        <Text style={styles.tramoMide} numberOfLines={1}>{`${distanciaTexto(metros)}${segundos ? ` · ${duracionTexto(segundos)}` : ''}`}</Text>
      </View>
    </View>
  );
}

const lleno = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

const useStyles = makeStyles(c => ({
  marco: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: c.border, backgroundColor: c.surface2 },
  leyenda: { flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: c.surface },
  tramo: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  tramoColor: { width: 6, height: 30, borderRadius: 3 },
  tramoTextos: { flex: 1 },
  tramoTitulo: { color: c.text, fontFamily: font.medium, fontSize: 12.5 },
  tramoMide: { color: c.textStrong, fontFamily: font.bold, fontSize: 14 },
  velo: { ...lleno, alignItems: 'center', justifyContent: 'center', padding: 20, gap: 14 },
  veloFondo: { ...lleno, backgroundColor: c.bg, opacity: 0.78 },
  veloTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  conectar: { minWidth: 190, alignItems: 'center', paddingVertical: 14, paddingHorizontal: 28, borderRadius: radius.md, backgroundColor: c.accent },
  conectarTxt: { color: c.onAccent, fontFamily: font.bold, fontSize: 17 },
}));
