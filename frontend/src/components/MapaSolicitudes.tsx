/**
 * El mapa del conductor (ConductorScreen, pestaña «Solicitudes»): dónde está
 * él y un pin por solicitud con lo que ofrece el pasajero. La elegida muestra
 * además a dónde va. Fuera de línea queda atenuado, con «Conectarme» encima.
 */
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, StyleProp, Text, View, ViewStyle } from 'react-native';
import { Coordenadas, Viaje } from '../api';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useMiPosicion } from '../ubicacion';
import { primerNombre } from '../viajes';
import { PressableScale } from './anim';
import { IconName } from './Icon';
import { MAICAO, MapaRef, MapaVitrina, PinDomiciliario, PinEntrega, PinSolicitud, vistaDe, ZOOM } from './Mapa';

/** Aire alrededor de los pines al encuadrar (arriba, lo que mide la píldora). */
const MARGEN = { top: 56, right: 48, bottom: 32, left: 48 };

type Props = {
  solicitudes: Viaje[];
  elegida: Viaje | null;
  onElegir: (id: number) => void;
  icono: IconName;
  enLinea: boolean;
  cambiando: boolean;
  onConectar: () => void;
  style?: StyleProp<ViewStyle>;
};

export default function MapaSolicitudes({ solicitudes, elegida, onElegir, icono, enLinea, cambiando, onConectar, style }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const mapa = useRef<MapaRef>(null);
  const yo = useMiPosicion();

  const puntos: Coordenadas[] = elegida ? [elegida.origen, elegida.destino] : solicitudes.map(s => s.origen);
  if (yo) puntos.push(yo);
  const ver = useRef(puntos);
  ver.current = puntos;
  // Se reencuadra al cambiar lo que hay que ver, no con cada lectura del GPS:
  // si no, el mapa se le movería al conductor mientras lo está mirando.
  const clave = `${elegida?.id ?? solicitudes.map(s => s.id).join()}|${!!yo}`;
  useEffect(() => {
    const p = ver.current;
    if (p.length > 1) mapa.current?.encuadrar(p, MARGEN);
    else if (p.length === 1) mapa.current?.irA(p[0], ZOOM.zona);
  }, [clave]);

  return (
    <View style={[styles.marco, style]}>
      <MapaVitrina
        ref={mapa}
        style={styles.mapa}
        recortado
        quieto={!enLinea}
        // Al volver de la otra pestaña el mapa abre ya encuadrado.
        encuadreInicial={puntos.length > 1 ? { puntos, margen: MARGEN } : undefined}
        vistaInicial={puntos.length ? vistaDe(puntos[0], ZOOM.zona) : MAICAO}>
        {solicitudes.map(s => (
          <PinSolicitud
            key={s.id}
            punto={s.origen}
            precio={s.precio_ofrecido}
            nombre={s.pasajero ? primerNombre(s.pasajero.nombre) : 'Pasajero'}
            seleccionado={elegida?.id === s.id}
            onPress={() => onElegir(s.id)}
          />
        ))}
        {!!elegida && <PinEntrega punto={elegida.destino} nombre={`Va a ${elegida.destino.texto}`} icono="bandera" />}
        {!!yo && <PinDomiciliario punto={yo} nombre="Tú" icono={icono} apagado={!enLinea} />}
      </MapaVitrina>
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

const lleno = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

const useStyles = makeStyles(c => ({
  marco: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: c.border, backgroundColor: c.surface2 },
  mapa: { flex: 1 },
  velo: { ...lleno, alignItems: 'center', justifyContent: 'center', padding: 20, gap: 14 },
  veloFondo: { ...lleno, backgroundColor: c.bg, opacity: 0.78 },
  veloTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  conectar: { minWidth: 190, alignItems: 'center', paddingVertical: 14, paddingHorizontal: 28, borderRadius: radius.md, backgroundColor: c.accent },
  conectarTxt: { color: c.onAccent, fontFamily: font.bold, fontSize: 17 },
}));
