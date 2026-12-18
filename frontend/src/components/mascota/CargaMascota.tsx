import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { Circle, Ellipse, G, Path, Rect, Svg } from 'react-native-svg';
import { font, makeStyles, useTheme } from '../../theme';
import { useCargaDemorada } from './useCargaDemorada';
import Icon, { IconName } from '../Icon';
import { coloresModo, marca, ToldoGlifo, useModoVitrina } from '../Logo';

type Accion = 'buscar' | 'leer' | 'empacar' | 'ruta' | 'agenda' | 'foto' | 'pintar';
type Props = {
  texto: string;
  accion: Accion;
  icono?: IconName;
  compacto?: boolean;
};

const objetos: Record<Accion, IconName> = {
  buscar: 'lupa', leer: 'lista', empacar: 'caja', ruta: 'ubicacion',
  agenda: 'calendario', foto: 'imagen', pintar: 'editar',
};

/** La misma escena en una pantalla de espera o en una sección que sigue cargando. */
export default function CargaMascota(props: Props) {
  const visible = useCargaDemorada(true);
  return visible ? <EscenaCarga {...props} /> : null;
}

/** Para contenedores que ya retrasan la carga completa, incluido el fondo. */
export function EscenaCarga({ texto, accion, icono, compacto }: Props) {
  const styles = useStyles();
  const { c } = useTheme();
  const modo = useModoVitrina();
  const { trazoV, crema, punto } = coloresModo(modo);
  const cara = modo === 'noche' ? c.surface : marca.arena;
  // Si los datos llegan justo después del umbral, evitamos un destello
  // a plena intensidad. El contenido nunca espera a que termine el fundido.
  const opacidad = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const entrada = Animated.timing(opacidad, {
      toValue: 1, duration: 320, easing: Easing.inOut(Easing.cubic), useNativeDriver: true, isInteraction: false,
    });
    entrada.start();
    return () => entrada.stop();
  }, [opacidad]);

  const reloj = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const ciclo = Animated.loop(Animated.timing(reloj, {
      toValue: 1, duration: 1800, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }));
    ciclo.start();
    return () => ciclo.stop();
  }, [reloj]);

  const mover = (...valores: number[]) => reloj.interpolate({
    inputRange: valores.map((_, i) => i / (valores.length - 1)), outputRange: valores,
  });
  const barrido = mover(-7, -3, 7, 3, -7);
  const buscar = accion === 'buscar';
  const ruta = accion === 'ruta';
  const caja = accion === 'empacar';
  const pintar = accion === 'pintar';
  const x = buscar || pintar || ruta ? barrido : caja ? mover(-5, -5, 5, 5, -5) : 0;
  const y = caja ? mover(3, -8, -8, 3, 3) : ruta ? mover(0, -5, 0, -5, 0)
    : buscar ? mover(0, -5, 0, 4, 0) : mover(0, -2, 0, -2, 0);

  return (
    <Animated.View accessible accessibilityRole="progressbar" accessibilityLabel={texto}
      style={[compacto ? styles.seccion : styles.pantalla, { opacity: opacidad }]}>
      <View style={compacto ? styles.mini : styles.marco}>
        <View style={compacto ? styles.reducida : styles.escena}>
          <Svg width={112} height={92}>
            <Ellipse cx={56} cy={86} rx={49} ry={3} fill={c.border} />
            <Path d="M25 55 L44 80 L63 55" stroke={trazoV} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Circle cx={44} cy={57} r={4} fill={punto} />
            <Path d="M25 55 Q11 66 28 74 M63 55 L75 69" stroke={trazoV} strokeWidth={6} fill="none" strokeLinecap="round" />
            {ruta && <Path d="M68 78 Q82 66 97 78" stroke={c.muted} strokeDasharray="3 3" fill="none" strokeWidth={2} />}
          </Svg>
          <Animated.View style={[styles.cabeza, { transform: [
            { translateY: mover(0, 2, 0, 2, 0) },
            { rotate: reloj.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['-3deg', '5deg', '-3deg'] }) },
          ] }]}>
            <Svg width={88} height={49} viewBox="0 0 200 111">
              <Rect x={40} y={5} width={120} height={100} rx={30} fill={cara} stroke={c.borderStrong} strokeWidth={3} />
              <G transform="translate(100,11) scale(0.86) translate(-100,-30)">
                <ToldoGlifo crema={crema} />
              </G>
              {[88, 124].map(cx => (
                <G key={cx}>
                  <Ellipse cx={cx} cy={77} rx={8} ry={11} fill={trazoV} />
                  <Circle cx={cx + 3} cy={73} r={3} fill={cara} />
                </G>
              ))}
            </Svg>
          </Animated.View>
          <Animated.View style={[styles.objeto, { transform: [{ translateX: x }, { translateY: y }] }]}>
            <Icon name={icono ?? objetos[accion]} size={32} color={marca.terracota} strokeWidth={2.1} />
            {accion === 'foto' && <Animated.View style={[styles.destello, { opacity: mover(0, 0, 1, 0, 0), transform: [{ scale: mover(0.5, 1.4, 0.5) }] }]} />}
          </Animated.View>
          <Animated.View style={[styles.mano, { backgroundColor: trazoV, transform: [
            { translateX: accion === 'agenda' ? barrido : x },
            { translateY: accion === 'leer' ? mover(-12, -7, -2, -2, -12) : y },
          ] }]} />
        </View>
      </View>
      <Text style={compacto ? styles.etiqueta : styles.titulo}>{texto}</Text>
    </Animated.View>
  );
}

const useStyles = makeStyles(c => ({
  pantalla: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 28, backgroundColor: c.bg },
  seccion: { alignItems: 'center', justifyContent: 'center', paddingVertical: 10 },
  marco: { width: 112, height: 92 },
  mini: { width: 74, height: 61, alignItems: 'center', justifyContent: 'center' },
  escena: { width: 112, height: 92 },
  reducida: { width: 112, height: 92, transform: [{ scale: 0.65 }] },
  cabeza: { position: 'absolute', left: 0, top: 0 },
  objeto: { position: 'absolute', left: 65, top: 44 },
  mano: { position: 'absolute', left: 63, top: 66, width: 10, height: 10, borderRadius: 5 },
  destello: { position: 'absolute', top: -4, right: -2, width: 6, height: 6, borderRadius: 3, backgroundColor: marca.sol },
  titulo: { marginTop: 12, fontFamily: font.semibold, fontSize: 16, textAlign: 'center', color: c.textStrong },
  etiqueta: { marginTop: 5, fontFamily: font.medium, fontSize: 13, textAlign: 'center', color: c.text },
}));
